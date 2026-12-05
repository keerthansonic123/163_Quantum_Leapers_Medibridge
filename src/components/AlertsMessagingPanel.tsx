import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  ShieldAlert,
  Sliders,
  Trash2,
} from 'lucide-react';
import { Language, MediBridgeState, UserRole } from '../types';
import {
  AddonStoreState,
  AlertChannel,
  DoctorRuleId,
  MessagingMode,
  PatientRuleId,
} from '../types/addons';
import { LANGUAGE_LABELS, t } from '../i18n/translations';
import {
  acknowledgeAlertLog,
  acknowledgeVisibleAlertLogs,
  clearAlertLog,
  clearVisibleAlertLogs,
  flushQueuedAlerts,
  formatPhoneWithCode,
  resendAlertFromLog,
  sendAlert,
} from '../services/messagingService';
import { formatRelativeTime } from '../utils/clinicalLogic';
import { PhoneFramePreview } from './PhoneFramePreview';

interface AlertsMessagingPanelProps {
  role: UserRole;
  userId: string;
  language: Language;
  state: MediBridgeState;
  addonState: AddonStoreState;
  onUpdateAddonState: (updater: (prev: AddonStoreState) => AddonStoreState) => void;
  onOneTapRebook?: () => void;
}

type SubTab = 'log' | 'settings' | 'rules';

const DOCTOR_RULE_KEYS: Array<{ id: DoctorRuleId; labelKey: Parameters<typeof t>[1] }> = [
  { id: 'doc_critical_moved', labelKey: 'ruleDocCriticalMoved' },
  { id: 'doc_threshold_crossed', labelKey: 'ruleDocThresholdCrossed' },
  { id: 'doc_sos_pressed', labelKey: 'ruleDocSosPressed' },
  { id: 'doc_missed_doses', labelKey: 'ruleDocMissedDoses' },
  { id: 'doc_missed_appointment', labelKey: 'ruleDocMissedAppt' },
];

const PATIENT_RULE_KEYS: Array<{ id: PatientRuleId; labelKey: Parameters<typeof t>[1] }> = [
  { id: 'pat_missed_dose', labelKey: 'rulePatMissedDose' },
  { id: 'pat_missed_checkin', labelKey: 'rulePatMissedCheckin' },
  { id: 'pat_appt_reminder', labelKey: 'rulePatApptReminder' },
  { id: 'pat_missed_appt', labelKey: 'rulePatMissedAppt' },
  { id: 'pat_doctor_update', labelKey: 'rulePatDoctorUpdate' },
  { id: 'pat_reading_attention', labelKey: 'rulePatReadingAttention' },
];

export const AlertsMessagingPanel: React.FC<AlertsMessagingPanelProps> = ({
  role,
  userId,
  language,
  state,
  addonState,
  onUpdateAddonState,
  onOneTapRebook,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('log');
  const [selectedProfileId, setSelectedProfileId] = useState<string>(userId);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(
    addonState.alertLogs[0]?.id ?? null
  );
  const [savedNotice, setSavedNotice] = useState('');

  const activeProfile = addonState.profiles[selectedProfileId] ?? addonState.profiles[userId];

  const availableRecipients = useMemo(() => {
    if (role === 'doctor') {
      return state.patients
        .map((p) => addonState.profiles[p.id])
        .filter((p): p is NonNullable<typeof p> => Boolean(p));
    }
    const pat = state.patients.find((p) => p.id === userId);
    const docs = state.doctors
      .map((d) => addonState.profiles[d.id])
      .filter((d): d is NonNullable<typeof d> => Boolean(d));
    if (pat) {
      docs.sort((a, b) =>
        a.userId === pat.assignedDoctorId ? -1 : b.userId === pat.assignedDoctorId ? 1 : 0
      );
    }
    return docs;
  }, [role, state.patients, state.doctors, addonState.profiles, userId]);

  const [customRecipientId, setCustomRecipientId] = useState<string>(
    () => availableRecipients[0]?.userId ?? ''
  );
  const selectedRecipientProfile =
    addonState.profiles[customRecipientId] ?? availableRecipients[0];

  const [customChannel, setCustomChannel] = useState<AlertChannel>(
    () => selectedRecipientProfile?.preferredChannel ?? 'whatsapp'
  );
  const [customLang, setCustomLang] = useState<Language>(
    () => selectedRecipientProfile?.preferredLanguage ?? language
  );
  const [customMessageText, setCustomMessageText] = useState('');
  const [customFeedback, setCustomFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [draftCode, setDraftCode] = useState(activeProfile?.countryCode || '+91');
  const [draftPhone, setDraftPhone] = useState(activeProfile?.phoneNumber || '');
  const [draftLang, setDraftLang] = useState<Language>(activeProfile?.preferredLanguage || 'en');
  const [draftChannel, setDraftChannel] = useState<AlertChannel>(
    activeProfile?.preferredChannel || 'whatsapp'
  );
  const [draftConsent, setDraftConsent] = useState<boolean>(
    activeProfile?.consentGiven ?? true
  );

  const syncDraftFromProfile = (profileId: string) => {
    setSelectedProfileId(profileId);
    const p = addonState.profiles[profileId];
    if (p) {
      setDraftCode(p.countryCode);
      setDraftPhone(p.phoneNumber);
      setDraftLang(p.preferredLanguage);
      setDraftChannel(p.preferredChannel);
      setDraftConsent(p.consentGiven);
    }
  };

  const visibleLogs = useMemo(() => {
    if (role === 'doctor') return addonState.alertLogs;
    return addonState.alertLogs.filter(
      (l) => l.recipientId === userId || l.senderId === userId
    );
  }, [addonState.alertLogs, role, userId]);

  const queuedCount = useMemo(
    () => addonState.alertLogs.filter((l) => l.status === 'Queued').length,
    [addonState.alertLogs]
  );

  const unacknowledgedCount = useMemo(
    () => visibleLogs.filter((l) => !l.acknowledged).length,
    [visibleLogs]
  );

  const previewLog = useMemo(() => {
    return (
      visibleLogs.find((l) => l.id === selectedLogId) ??
      visibleLogs[0] ??
      null
    );
  }, [visibleLogs, selectedLogId]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProfile) return;
    onUpdateAddonState((prev) => ({
      ...prev,
      profiles: {
        ...prev.profiles,
        [activeProfile.userId]: {
          ...activeProfile,
          countryCode: draftCode.trim() || '+91',
          phoneNumber: draftPhone.replace(/[^0-9]/g, ''),
          preferredLanguage: draftLang,
          preferredChannel: draftChannel,
          consentGiven: draftConsent,
        },
      },
    }));
    setSavedNotice(t(language, 'preferencesSavedMsg'));
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handleTriggerSampleRule = (
    templateId: 'pat_appt_reminder' | 'pat_missed_appt' | 'pat_missed_checkin'
  ) => {
    const targetPatient =
      role === 'patient'
        ? state.patients.find((p) => p.id === userId) ?? state.patients[0]
        : state.patients[0];
    const doc =
      state.doctors.find((d) => d.id === targetPatient.assignedDoctorId) ?? state.doctors[0];
    const profile = addonState.profiles[targetPatient.id];
    if (!profile) return;

    onUpdateAddonState((prev) => {
      const res = sendAlert(prev, {
        to: profile,
        ruleId: templateId,
        templateId,
        isCritical: false,
        actionUrl: '/patient',
        variables: {
          patient_name: targetPatient.name,
          doctor_name: doc.name,
          time: '11:00 AM',
          link: '/patient',
        },
      });
      if (res.logs[0]) {
        setSelectedLogId(res.logs[0].id);
      }
      return res.nextAddonState;
    });
    setActiveSubTab('log');
  };

  const handleRecipientChange = (nextId: string) => {
    setCustomRecipientId(nextId);
    const target = addonState.profiles[nextId];
    if (target) {
      setCustomChannel(target.preferredChannel);
      setCustomLang(target.preferredLanguage);
    }
  };

  const handleSendCustomMessage = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomFeedback(null);
    const trimmed = customMessageText.trim();
    if (!trimmed || !selectedRecipientProfile) return;

    const senderProfile = addonState.profiles[userId];
    const senderName =
      senderProfile?.name ??
      (role === 'doctor'
        ? state.doctors.find((d) => d.id === userId)?.name
        : state.patients.find((p) => p.id === userId)?.name) ??
      (role === 'doctor' ? 'Doctor' : 'Patient');

    const res = sendAlert(addonState, {
      to: selectedRecipientProfile,
      senderId: userId,
      senderName,
      channel: customChannel,
      language: customLang,
      templateId: role === 'doctor' ? 'manual_doctor_note' : 'manual_patient_note',
      customMessage: trimmed,
      isCritical: false,
      bypassQuietHours: true,
      actionUrl: selectedRecipientProfile.role === 'doctor' ? '/doctor/alerts' : '/patient/alerts',
    });

    if (res.blockedReason === 'no_consent') {
      setCustomFeedback({
        type: 'err',
        text: t(language, 'consentRequiredWarning'),
      });
      return;
    }

    onUpdateAddonState(() => res.nextAddonState);
    if (res.logs[0]) {
      setSelectedLogId(res.logs[0].id);
    }
    setCustomMessageText('');
    setCustomFeedback({
      type: 'ok',
      text: t(language, 'customMessageSentNotice'),
    });
    setTimeout(() => setCustomFeedback(null), 3500);
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-20 sm:px-6 lg:px-8 text-base">
      {/* Header Banner */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t(language, 'alertsModuleTitle')}</h1>
          <p className="mt-1 text-base text-slate-600">{t(language, 'alertsModuleSubtitle')}</p>
        </div>

        {queuedCount > 0 && (
          <button
            type="button"
            onClick={() => onUpdateAddonState((prev) => flushQueuedAlerts(prev))}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-base font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>
              {t(language, 'syncQueuedBtn')} ({queuedCount})
            </span>
          </button>
        )}
      </section>

      {/* Required Production Template Disclaimer */}
      <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm font-medium text-slate-700">
        {t(language, 'whatsappProductionNote')}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1.5">
        {(
          [
            { id: 'log', label: t(language, 'messageLogTab'), icon: BellRing },
            { id: 'settings', label: t(language, 'messagingSettingsTab'), icon: Settings },
            { id: 'rules', label: t(language, 'alertRulesTab'), icon: Sliders },
          ] as Array<{
            id: SubTab;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
          }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-base font-semibold transition-colors ${
                active ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: MESSAGE LOG + PHONE-FRAME PREVIEW */}
      {activeSubTab === 'log' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            {/* Send Custom Message Section */}
            <section
              aria-label={t(language, 'customMessageTitle')}
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <h2 className="text-lg font-bold text-slate-900">
                {t(language, 'customMessageTitle')}
              </h2>

              <form onSubmit={handleSendCustomMessage} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="custom-msg-recipient"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      {t(language, 'customMessageRecipientLabel')}
                    </label>
                    <select
                      id="custom-msg-recipient"
                      value={selectedRecipientProfile?.userId ?? ''}
                      onChange={(e) => handleRecipientChange(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {availableRecipients.map((prof) => (
                        <option key={prof.userId} value={prof.userId}>
                          {prof.name} ({formatPhoneWithCode(prof.countryCode, prof.phoneNumber)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="custom-msg-channel"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      {t(language, 'customMessageChannelLabel')}
                    </label>
                    <select
                      id="custom-msg-channel"
                      value={customChannel}
                      onChange={(e) => setCustomChannel(e.target.value as AlertChannel)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      <option value="whatsapp">{t(language, 'channelWhatsapp')}</option>
                      <option value="sms">{t(language, 'channelSms')}</option>
                      <option value="both">{t(language, 'channelBoth')}</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="custom-msg-lang"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      {t(language, 'logColLanguage')}
                    </label>
                    <select
                      id="custom-msg-lang"
                      value={customLang}
                      onChange={(e) => setCustomLang(e.target.value as Language)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {(['en', 'hi', 'kn', 'ta', 'te'] as Language[]).map((code) => (
                        <option key={code} value={code}>
                          {LANGUAGE_LABELS[code]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="custom-msg-body"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    {t(language, 'customMessageBodyLabel')}
                  </label>
                  <textarea
                    id="custom-msg-body"
                    rows={3}
                    required
                    value={customMessageText}
                    onChange={(e) => setCustomMessageText(e.target.value)}
                    placeholder={t(language, 'customMessagePlaceholder')}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={!customMessageText.trim() || !selectedRecipientProfile}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 py-2 text-base font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>{t(language, 'customMessageSendBtn')}</span>
                  </button>

                  {customFeedback && (
                    <span
                      role="status"
                      className={`text-sm font-semibold ${
                        customFeedback.type === 'err' ? 'text-red-700' : 'text-teal-800'
                      }`}
                    >
                      {customFeedback.text}
                    </span>
                  )}
                </div>
              </form>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">
                  {t(language, 'messageLogTab')} ({visibleLogs.length})
                </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleTriggerSampleRule('pat_appt_reminder')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100"
                >
                  {t(language, 'triggerDemoApptReminder')}
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerSampleRule('pat_missed_appt')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100"
                >
                  {t(language, 'triggerDemoMissedAppt')}
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerSampleRule('pat_missed_checkin')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100"
                >
                  {t(language, 'triggerDemoMissedCheckin')}
                </button>
                {visibleLogs.length > 0 && unacknowledgedCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAddonState((prev) =>
                        acknowledgeVisibleAlertLogs(
                          prev,
                          visibleLogs.map((l) => l.id)
                        )
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t(language, 'acknowledgeAllBtn')}</span>
                  </button>
                )}
                {visibleLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const ids = visibleLogs.map((l) => l.id);
                      setSelectedLogId(null);
                      onUpdateAddonState((prev) => clearVisibleAlertLogs(prev, ids));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t(language, 'clearAllLogsBtn')}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-2 font-semibold">{t(language, 'logColTime')}</th>
                    <th className="py-2 pr-2 font-semibold">{t(language, 'logColRecipient')}</th>
                    <th className="py-2 pr-2 font-semibold">{t(language, 'logColChannel')}</th>
                    <th className="py-2 pr-2 font-semibold">{t(language, 'logColLanguage')}</th>
                    <th className="py-2 pr-2 font-semibold">{t(language, 'logColTemplate')}</th>
                    <th className="py-2 pr-2 font-semibold">{t(language, 'logColStatus')}</th>
                    <th className="py-2 font-semibold">{t(language, 'logColAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                        {t(language, 'noLogsMessage')}
                      </td>
                    </tr>
                  ) : (
                    visibleLogs.map((log) => {
                      const isSelected = previewLog?.id === log.id;
                      const badgeStyle =
                        log.status === 'Delivered' || log.status === 'Sent'
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          : log.status === 'Failed'
                          ? 'bg-red-50 text-red-900 border-red-200'
                          : log.status === 'Queued'
                          ? 'bg-amber-50 text-amber-950 border-amber-200'
                          : 'bg-slate-100 text-slate-800 border-slate-200';
                      return (
                        <tr
                          key={log.id}
                          className={`${
                            isSelected ? 'bg-teal-50/40' : 'hover:bg-slate-50'
                          } cursor-pointer`}
                          onClick={() => setSelectedLogId(log.id)}
                        >
                          <td className="py-2.5 pr-2 font-mono-tabular text-slate-600 whitespace-nowrap">
                            {formatRelativeTime(log.timestamp)}
                          </td>
                          <td className="py-2.5 pr-2 font-medium text-slate-900">
                            <div>{log.recipientName}</div>
                            {log.senderName && (
                              <div className="text-[11px] font-medium text-teal-700">
                                From: {log.senderName}
                              </div>
                            )}
                            <div className="text-[11px] font-mono-tabular text-slate-500">
                              {log.recipientPhone}
                            </div>
                          </td>
                          <td className="py-2.5 pr-2 uppercase font-semibold text-slate-700 whitespace-nowrap">
                            {log.effectiveChannel}
                          </td>
                          <td className="py-2.5 pr-2 text-slate-700 whitespace-nowrap">
                            {LANGUAGE_LABELS[log.language]}
                          </td>
                          <td className="py-2.5 pr-2 font-mono-tabular text-slate-600">
                            {log.templateId}
                          </td>
                          <td className="py-2.5 pr-2">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${badgeStyle}`}
                              >
                                {log.status}
                              </span>
                              {log.acknowledged && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800 whitespace-nowrap">
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  <span>{t(language, 'acknowledgedLabel')}</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5">
                            <div
                              className="flex flex-wrap gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {!log.acknowledged && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateAddonState((prev) => acknowledgeAlertLog(prev, log.id))
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-teal-700 bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 whitespace-nowrap"
                                >
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  <span>{t(language, 'acknowledgeBtn')}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateAddonState((prev) => {
                                    const res = resendAlertFromLog(prev, log.id, false);
                                    if (res.nextAddonState.alertLogs[0]) {
                                      setSelectedLogId(res.nextAddonState.alertLogs[0].id);
                                    }
                                    return res.nextAddonState;
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>{t(language, 'resendBtn')}</span>
                              </button>
                              {log.effectiveChannel === 'whatsapp' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateAddonState((prev) => {
                                      const res = resendAlertFromLog(prev, log.id, true);
                                      if (res.nextAddonState.alertLogs[0]) {
                                        setSelectedLogId(res.nextAddonState.alertLogs[0].id);
                                      }
                                      return res.nextAddonState;
                                    })
                                  }
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                                >
                                  {t(language, 'simulateFailFallbackBtn')}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  if (selectedLogId === log.id) setSelectedLogId(null);
                                  onUpdateAddonState((prev) => clearAlertLog(prev, log.id));
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                <span>{t(language, 'clearLogBtn')}</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            </section>
          </div>

          <section className="lg:col-span-4">
            {previewLog ? (
              <PhoneFramePreview
                uiLanguage={language}
                messageLanguage={previewLog.language}
                recipientName={previewLog.recipientName}
                recipientPhone={previewLog.recipientPhone}
                channel={previewLog.effectiveChannel}
                messageBody={previewLog.messageBody}
                statusLabel={previewLog.status}
                isCritical={previewLog.isCritical}
                showPhoneDeepLinks={addonState.settings.mode === 'phone'}
                showRebookButton={previewLog.templateId === 'pat_missed_appt'}
                onOneTapRebook={onOneTapRebook}
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-base text-slate-500">
                Select any alert from the log to preview it here.
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 2: MESSAGING SETTINGS & PROFILE PREFERENCES */}
      {activeSubTab === 'settings' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Profile Preferences */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6">
            <h2 className="text-lg font-bold text-slate-900">
              {t(language, 'profileChannelSection')}
            </h2>

            {role === 'doctor' && (
              <div className="mt-4">
                <label htmlFor="profile-selector" className="block text-sm font-semibold text-slate-700">
                  Editing Profile
                </label>
                <select
                  id="profile-selector"
                  value={selectedProfileId}
                  onChange={(e) => syncDraftFromProfile(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900"
                >
                  {Object.values(addonState.profiles).map((prof) => (
                    <option key={prof.userId} value={prof.userId}>
                      {prof.name} ({prof.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="pref-cc" className="block text-sm font-semibold text-slate-700">
                    {t(language, 'countryCodeLabel')}
                  </label>
                  <input
                    id="pref-cc"
                    type="text"
                    value={draftCode}
                    onChange={(e) => setDraftCode(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-mono-tabular"
                  />
                </div>
                <div className="col-span-2">
                  <label htmlFor="pref-phone" className="block text-sm font-semibold text-slate-700">
                    {t(language, 'mobileNumberLabel')}
                  </label>
                  <input
                    id="pref-phone"
                    type="tel"
                    value={draftPhone}
                    onChange={(e) => setDraftPhone(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pref-lang" className="block text-sm font-semibold text-slate-700">
                    {t(language, 'preferredLangLabel')}
                  </label>
                  <select
                    id="pref-lang"
                    value={draftLang}
                    onChange={(e) => setDraftLang(e.target.value as Language)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900"
                  >
                    {(['en', 'hi', 'kn', 'ta', 'te'] as Language[]).map((code) => (
                      <option key={code} value={code}>
                        {LANGUAGE_LABELS[code]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="pref-channel" className="block text-sm font-semibold text-slate-700">
                    {t(language, 'preferredChannelLabel')}
                  </label>
                  <select
                    id="pref-channel"
                    value={draftChannel}
                    onChange={(e) => setDraftChannel(e.target.value as AlertChannel)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900"
                  >
                    <option value="whatsapp">{t(language, 'channelWhatsapp')}</option>
                    <option value="sms">{t(language, 'channelSms')}</option>
                    <option value="both">{t(language, 'channelBoth')}</option>
                  </select>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <input
                  type="checkbox"
                  checked={draftConsent}
                  onChange={(e) => setDraftConsent(e.target.checked)}
                  className="mt-1 h-5 w-5 rounded border-slate-300 text-teal-700"
                />
                <span className="text-base font-medium text-slate-900">
                  {t(language, 'alertConsentLabel')}
                </span>
              </label>

              {!draftConsent && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">
                  {t(language, 'consentRequiredWarning')}
                </div>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-base font-semibold text-white hover:bg-teal-800"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t(language, 'savePreferencesBtn')}</span>
                </button>
                {savedNotice && (
                  <span role="status" className="text-base font-semibold text-teal-800">
                    {savedNotice}
                  </span>
                )}
              </div>
            </form>
          </section>

          {/* Sending Mechanism & Reliability Options */}
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6">
            <h2 className="text-lg font-bold text-slate-900">
              {t(language, 'sendingMechanismTitle')}
            </h2>

            <div className="space-y-3">
              {(
                [
                  {
                    id: 'demo' as MessagingMode,
                    title: t(language, 'modeDemoTitle'),
                    desc: t(language, 'modeDemoDesc'),
                  },
                  {
                    id: 'phone' as MessagingMode,
                    title: t(language, 'modePhoneTitle'),
                    desc: t(language, 'modePhoneDesc'),
                  },
                  {
                    id: 'provider' as MessagingMode,
                    title: t(language, 'modeProviderTitle'),
                    desc: t(language, 'modeProviderDesc'),
                  },
                ]
              ).map((m) => {
                const selected = addonState.settings.mode === m.id;
                return (
                  <label
                    key={m.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                      selected
                        ? 'border-teal-700 bg-teal-50/40'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="sending-mode"
                      checked={selected}
                      onChange={() =>
                        onUpdateAddonState((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, mode: m.id },
                        }))
                      }
                      className="mt-1 h-4 w-4 text-teal-700"
                    />
                    <div>
                      <p className="text-base font-bold text-slate-900">{m.title}</p>
                      <p className="mt-0.5 text-sm text-slate-600">{m.desc}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            {addonState.settings.mode === 'provider' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={addonState.settings.providerEndpointFlag}
                    onChange={(e) =>
                      onUpdateAddonState((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          providerEndpointFlag: e.target.checked,
                        },
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span className="text-sm font-semibold text-slate-900">
                    {t(language, 'enableProviderFlagLabel')}
                  </span>
                </label>
                <p className="text-xs text-slate-600">
                  Server reads <code>WHATSAPP_PHONE_NUMBER_ID</code>, <code>WHATSAPP_ACCESS_TOKEN</code>,{' '}
                  <code>TWILIO_ACCOUNT_SID</code> / <code>MSG91_AUTH_KEY</code> from environment variables only.
                </p>
              </div>
            )}

            <div className="space-y-3 border-t border-slate-200 pt-4">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={addonState.settings.fallbackToSms}
                  onChange={(e) =>
                    onUpdateAddonState((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, fallbackToSms: e.target.checked },
                    }))
                  }
                  className="mt-1 h-5 w-5 rounded border-slate-300"
                />
                <span className="text-base font-medium text-slate-900">
                  {t(language, 'fallbackSmsLabel')}
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={addonState.settings.quietHoursEnabled}
                  onChange={(e) =>
                    onUpdateAddonState((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, quietHoursEnabled: e.target.checked },
                    }))
                  }
                  className="mt-1 h-5 w-5 rounded border-slate-300"
                />
                <div>
                  <span className="text-base font-medium text-slate-900">
                    {t(language, 'quietHoursLabel')}
                  </span>
                  <p className="text-sm text-slate-600">{t(language, 'quietHoursHint')}</p>
                </div>
              </label>
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 3: AUTOMATIC ALERT RULES */}
      {activeSubTab === 'rules' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Doctor Alert Rules */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-teal-700" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900">
                {t(language, 'doctorRulesTitle')}
              </h2>
            </div>
            <div className="mt-4 space-y-3">
              {DOCTOR_RULE_KEYS.map((rule) => {
                const enabled = addonState.settings.rules[rule.id];
                return (
                  <label
                    key={rule.id}
                    className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 hover:bg-slate-50"
                  >
                    <span className="text-base font-medium text-slate-900">
                      {t(language, rule.labelKey)}
                    </span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) =>
                        onUpdateAddonState((prev) => ({
                          ...prev,
                          settings: {
                            ...prev.settings,
                            rules: {
                              ...prev.settings.rules,
                              [rule.id]: e.target.checked,
                            },
                          },
                        }))
                      }
                      className="h-5 w-5 rounded border-slate-300 text-teal-700 shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </section>

          {/* Patient Alert Rules */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <BellRing className="h-5 w-5 text-teal-700" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900">
                {t(language, 'patientRulesTitle')}
              </h2>
            </div>
            <div className="mt-4 space-y-3">
              {PATIENT_RULE_KEYS.map((rule) => {
                const enabled = addonState.settings.rules[rule.id];
                return (
                  <label
                    key={rule.id}
                    className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 hover:bg-slate-50"
                  >
                    <span className="text-base font-medium text-slate-900">
                      {t(language, rule.labelKey)}
                    </span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) =>
                        onUpdateAddonState((prev) => ({
                          ...prev,
                          settings: {
                            ...prev.settings,
                            rules: {
                              ...prev.settings.rules,
                              [rule.id]: e.target.checked,
                            },
                          },
                        }))
                      }
                      className="h-5 w-5 rounded border-slate-300 text-teal-700 shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </main>
  );
};
