import { Language } from '../types';
import {
  AddonStoreState,
  AlertChannel,
  AlertLogEntry,
  AlertTemplateId,
  DoctorRuleId,
  PatientRuleId,
  UserMessagingProfile,
} from '../types/addons';
import { renderAlertTemplate, TemplateVariables } from '../data/messageTemplates';

export interface SendAlertInput {
  to: UserMessagingProfile;
  channel?: AlertChannel;
  language?: Language;
  templateId: AlertTemplateId;
  variables?: TemplateVariables;
  customMessage?: string;
  isCritical?: boolean;
  actionUrl?: string;
  ruleId?: DoctorRuleId | PatientRuleId;
  senderId?: string;
  senderName?: string;
  bypassQuietHours?: boolean;
  nowDate?: Date;
  isOnline?: boolean;
}

export interface SendAlertResult {
  sentOrLogged: boolean;
  blockedReason?: 'no_consent' | 'rule_disabled' | 'quiet_hours';
  logs: AlertLogEntry[];
  deepLinks: {
    whatsappUrl?: string;
    smsUrl?: string;
  };
  nextAddonState: AddonStoreState;
}

export function formatPhoneWithCode(countryCode: string, phoneNumber: string): string {
  const code = (countryCode || '+91').trim();
  const digits = phoneNumber.replace(/[^0-9]/g, '');
  const cleanCode = code.startsWith('+') ? code : `+${code}`;
  return `${cleanCode}${digits}`;
}

export function isWithinQuietHours(
  date: Date,
  quietStartHour: number,
  quietEndHour: number
): boolean {
  const hour = date.getHours();
  if (quietStartHour > quietEndHour) {
    // Crosses midnight e.g. 22:00 -> 07:00
    return hour >= quietStartHour || hour < quietEndHour;
  }
  return hour >= quietStartHour && hour < quietEndHour;
}

export function buildPhoneDeepLinks(
  fullPhone: string,
  messageBody: string
): { whatsappUrl: string; smsUrl: string } {
  const digitsOnly = fullPhone.replace(/[^0-9]/g, '');
  const encoded = encodeURIComponent(messageBody);
  return {
    whatsappUrl: `https://wa.me/${digitsOnly}?text=${encoded}`,
    smsUrl: `sms:${fullPhone}?body=${encoded}`,
  };
}

export async function dispatchViaProviderBackend(payload: {
  to: string;
  channel: 'whatsapp' | 'sms';
  message: string;
  language: Language;
  templateId: AlertTemplateId;
}): Promise<{ ok: boolean; status: 'Sent' | 'Delivered' | 'Failed'; error?: string }> {
  try {
    const res = await fetch('/api/send-alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        status: 'Failed',
        error: data.error || 'Provider endpoint returned an error.',
      };
    }
    return { ok: true, status: 'Sent' };
  } catch (err) {
    return {
      ok: false,
      status: 'Failed',
      error: err instanceof Error ? err.message : 'Network error calling /api/send-alert.',
    };
  }
}

/**
 * Central messaging service layer. Every outgoing WhatsApp/SMS alert goes through sendAlert().
 */
export function sendAlert(
  addonState: AddonStoreState,
  input: SendAlertInput
): SendAlertResult {
  const now = input.nowDate ?? new Date();
  const nowIso = now.toISOString();
  const { settings } = addonState;

  // 1. Enforce explicit consent before anything is sent or queued
  if (!input.to.consentGiven) {
    return {
      sentOrLogged: false,
      blockedReason: 'no_consent',
      logs: [],
      deepLinks: {},
      nextAddonState: addonState,
    };
  }

  // 2. Enforce automatic rule toggle if ruleId is specified
  if (input.ruleId && settings.rules[input.ruleId] === false) {
    return {
      sentOrLogged: false,
      blockedReason: 'rule_disabled',
      logs: [],
      deepLinks: {},
      nextAddonState: addonState,
    };
  }

  // 3. Enforce quiet hours (default 10 PM - 7 AM) for non-critical automated alerts
  const isCritical = Boolean(input.isCritical);
  if (
    !isCritical &&
    !input.bypassQuietHours &&
    settings.quietHoursEnabled &&
    isWithinQuietHours(now, settings.quietStartHour, settings.quietEndHour)
  ) {
    return {
      sentOrLogged: false,
      blockedReason: 'quiet_hours',
      logs: [],
      deepLinks: {},
      nextAddonState: addonState,
    };
  }

  const language: Language = input.language ?? input.to.preferredLanguage ?? 'en';
  const requestedChannel: AlertChannel = input.channel ?? input.to.preferredChannel ?? 'whatsapp';
  const fullPhone = formatPhoneWithCode(input.to.countryCode, input.to.phoneNumber);
  const messageBody =
    input.customMessage?.trim() ||
    renderAlertTemplate(input.templateId, language, input.variables ?? {});

  const online =
    typeof input.isOnline === 'boolean'
      ? input.isOnline
      : typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true;

  const effectiveChannels: Array<'whatsapp' | 'sms'> =
    requestedChannel === 'both' ? ['whatsapp', 'sms'] : [requestedChannel];

  const createdLogs: AlertLogEntry[] = effectiveChannels.map((effCh, idx) => {
    let status: AlertLogEntry['status'] = 'Preview only';
    let errorReason: string | undefined;

    if (!online) {
      status = 'Queued';
    } else if (settings.mode === 'phone') {
      status = 'Sent';
    } else if (settings.mode === 'provider') {
      status = settings.providerEndpointFlag ? 'Queued' : 'Failed';
      if (!settings.providerEndpointFlag) {
        errorReason = 'Provider mode flag disabled or backend keys unconfigured.';
      }
    }

    return {
      id: `alog-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      recipientId: input.to.userId,
      recipientName: input.to.name,
      recipientPhone: fullPhone,
      recipientRole: input.to.role,
      channel: requestedChannel,
      effectiveChannel: effCh,
      language,
      templateId: input.templateId,
      messageBody,
      status,
      mode: settings.mode,
      isCritical,
      actionUrl: input.actionUrl,
      errorReason,
      senderId: input.senderId,
      senderName: input.senderName,
    };
  });

  // Fallback to SMS when primary WhatsApp fails and fallbackToSms is enabled
  const fallbackLogs: AlertLogEntry[] = [];
  for (const log of createdLogs) {
    if (
      log.status === 'Failed' &&
      log.effectiveChannel === 'whatsapp' &&
      settings.fallbackToSms &&
      !effectiveChannels.includes('sms')
    ) {
      fallbackLogs.push({
        ...log,
        id: `alog-fb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        effectiveChannel: 'sms',
        status: online ? (settings.mode === 'demo' ? 'Preview only' : 'Sent') : 'Queued',
        errorReason: 'Auto-fallback to SMS after WhatsApp failure.',
        parentLogId: log.id,
      });
    }
  }

  const allNewLogs = [...fallbackLogs, ...createdLogs];
  const deepLinks = buildPhoneDeepLinks(fullPhone, messageBody);

  return {
    sentOrLogged: true,
    logs: allNewLogs,
    deepLinks: {
      whatsappUrl:
        requestedChannel === 'whatsapp' || requestedChannel === 'both'
          ? deepLinks.whatsappUrl
          : undefined,
      smsUrl:
        requestedChannel === 'sms' || requestedChannel === 'both'
          ? deepLinks.smsUrl
          : undefined,
    },
    nextAddonState: {
      ...addonState,
      alertLogs: [...allNewLogs, ...addonState.alertLogs].slice(0, 100),
    },
  };
}

export function resendAlertFromLog(
  addonState: AddonStoreState,
  logId: string,
  simulateFailure?: boolean
): { nextAddonState: AddonStoreState; deepLinks: { whatsappUrl?: string; smsUrl?: string } } {
  const existing = addonState.alertLogs.find((l) => l.id === logId);
  if (!existing) {
    return { nextAddonState: addonState, deepLinks: {} };
  }

  const online =
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true;
  const nowIso = new Date().toISOString();
  const mode = addonState.settings.mode;

  const status: AlertLogEntry['status'] = simulateFailure
    ? 'Failed'
    : !online
    ? 'Queued'
    : mode === 'demo'
    ? 'Preview only'
    : 'Sent';

  const newEntry: AlertLogEntry = {
    ...existing,
    id: `alog-rs-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowIso,
    status,
    mode,
    errorReason: simulateFailure ? 'Simulated carrier delivery failure.' : undefined,
    parentLogId: existing.id,
  };

  const extraFallback: AlertLogEntry[] = [];
  if (
    simulateFailure &&
    existing.effectiveChannel === 'whatsapp' &&
    addonState.settings.fallbackToSms
  ) {
    extraFallback.push({
      ...newEntry,
      id: `alog-fb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      effectiveChannel: 'sms',
      status: online ? (mode === 'demo' ? 'Preview only' : 'Sent') : 'Queued',
      errorReason: 'Fallback SMS triggered automatically after WhatsApp failure.',
      parentLogId: newEntry.id,
    });
  }

  const deepLinks = buildPhoneDeepLinks(existing.recipientPhone, existing.messageBody);

  return {
    nextAddonState: {
      ...addonState,
      alertLogs: [...extraFallback, newEntry, ...addonState.alertLogs].slice(0, 100),
    },
    deepLinks,
  };
}

export function flushQueuedAlerts(addonState: AddonStoreState): AddonStoreState {
  const hasQueued = addonState.alertLogs.some((l) => l.status === 'Queued');
  if (!hasQueued) return addonState;

  const targetStatus: AlertLogEntry['status'] =
    addonState.settings.mode === 'demo' ? 'Preview only' : 'Sent';

  return {
    ...addonState,
    alertLogs: addonState.alertLogs.map((l) =>
      l.status === 'Queued' ? { ...l, status: targetStatus, errorReason: undefined } : l
    ),
  };
}

export function acknowledgeAlertLog(
  addonState: AddonStoreState,
  logId: string,
  nowIso: string = new Date().toISOString()
): AddonStoreState {
  return {
    ...addonState,
    alertLogs: addonState.alertLogs.map((l) =>
      l.id === logId ? { ...l, acknowledged: true, acknowledgedAt: l.acknowledgedAt ?? nowIso } : l
    ),
  };
}

export function acknowledgeVisibleAlertLogs(
  addonState: AddonStoreState,
  logIds: string[],
  nowIso: string = new Date().toISOString()
): AddonStoreState {
  if (logIds.length === 0) return addonState;
  const idSet = new Set(logIds);
  return {
    ...addonState,
    alertLogs: addonState.alertLogs.map((l) =>
      idSet.has(l.id) ? { ...l, acknowledged: true, acknowledgedAt: l.acknowledgedAt ?? nowIso } : l
    ),
  };
}

export function clearAlertLog(
  addonState: AddonStoreState,
  logId: string
): AddonStoreState {
  return {
    ...addonState,
    alertLogs: addonState.alertLogs.filter((l) => l.id !== logId),
  };
}

export function clearVisibleAlertLogs(
  addonState: AddonStoreState,
  logIds: string[]
): AddonStoreState {
  if (logIds.length === 0) return addonState;
  const idSet = new Set(logIds);
  return {
    ...addonState,
    alertLogs: addonState.alertLogs.filter((l) => !idSet.has(l.id)),
  };
}
