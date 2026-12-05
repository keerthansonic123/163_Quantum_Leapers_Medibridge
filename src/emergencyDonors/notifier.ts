import { Language } from '../types';
import { AddonStoreState, UserMessagingProfile } from '../types/addons';
import { sendAlert } from '../services/messagingService';
import { DONATION_RULES_CONFIG } from './config';
import {
  canAlertDonorToday,
  getFirstName,
  maskPhoneNumber,
  normalizeMobile,
} from './logic';
import {
  BloodDonor,
  BloodRequest,
  EmergencyAlertRecord,
  RankedDonorMatch,
} from './types';

function urgencyTimeLabel(urgency: BloodRequest['urgency'], lang: Language): string {
  const map: Record<Language, Record<BloodRequest['urgency'], string>> = {
    en: { critical: '2 hours', urgent: '24 hours', planned: '3 days' },
    hi: { critical: '2 घंटे', urgent: '24 घंटे', planned: '3 दिन' },
    kn: { critical: '2 ಗಂಟೆ', urgent: '24 ಗಂಟೆ', planned: '3 ದಿನ' },
    ta: { critical: '2 மணி நேரம்', urgent: '24 மணி நேரம்', planned: '3 நாட்கள்' },
    te: { critical: '2 గంటలు', urgent: '24 గంటలు', planned: '3 రోజులు' },
  };
  return (map[lang] ?? map.en)[urgency];
}

export function formatBloodAlertMessage(
  request: BloodRequest,
  lang: Language
): string {
  const bloodLabel =
    request.bloodGroupNeeded === 'unsure'
      ? 'O- / Blood'
      : request.bloodGroupNeeded;
  const timeWindow = urgencyTimeLabel(request.urgency, lang);
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://medibridge.local';
  const link = `${origin}/emergency-donors?req=${encodeURIComponent(request.id)}`;

  switch (lang) {
    case 'hi':
      return `तत्काल: ${request.hospitalName}, ${request.city} में ${timeWindow} के भीतर ${bloodLabel} रक्त की आवश्यकता है। यदि आप रक्तदान कर सकते हैं, तो उत्तर दें या इस लिंक पर टैप करें: ${link}`;
    case 'kn':
      return `ತುರ್ತು: ${request.hospitalName}, ${request.city} ನಲ್ಲಿ ${timeWindow} ಒಳಗೆ ${bloodLabel} ರಕ್ತದ ಅಗತ್ಯವಿದೆ. ನೀವು ರಕ್ತದಾನ ಮಾಡಲು ಸಾಧ್ಯವಾದರೆ, ಉತ್ತರಿಸಿ ಅಥವಾ ಈ ಲಿಂಕ್ ಒತ್ತಿ: ${link}`;
    case 'ta':
      return `அவசரம்: ${request.hospitalName}, ${request.city} இல் ${timeWindow} நேரத்திற்குள் ${bloodLabel} இரத்தம் தேவை. நீங்கள் இரத்ததானம் செய்ய முடிந்தால், பதில் அளிக்கவும் அல்லது இந்த இணைப்பைத் தட்டவும்: ${link}`;
    case 'te':
      return `అత్యవసరం: ${request.hospitalName}, ${request.city} లో ${timeWindow} లోపు ${bloodLabel} రక్తం అవసరం. మీరు రక్తదానం చేయగలిగితే, సమాధానం ఇవ్వండి లేదా ఈ లింక్ నొక్కండి: ${link}`;
    case 'en':
    default:
      return `Urgent: ${bloodLabel} blood needed at ${request.hospitalName}, ${request.city}, within ${timeWindow}. If you can donate, reply or tap this link: ${link}`;
  }
}

/**
 * Ephemeral AddonStoreState passed to the existing messagingService.sendAlert()
 * so we reuse messagingService WITHOUT modifying it and WITHOUT reading/writing
 * any existing patient or doctor store state.
 */
function createEphemeralMessagingState(): AddonStoreState {
  return {
    profiles: {},
    settings: {
      mode: 'demo',
      providerEndpointFlag: false,
      fallbackToSms: true,
      quietHoursEnabled: true,
      quietStartHour: DONATION_RULES_CONFIG.quietStartHour,
      quietEndHour: DONATION_RULES_CONFIG.quietEndHour,
      rules: {
        doc_critical_moved: true,
        doc_threshold_crossed: true,
        doc_sos_pressed: true,
        doc_missed_doses: true,
        doc_missed_appointment: true,
        pat_missed_dose: true,
        pat_missed_checkin: true,
        pat_appt_reminder: true,
        pat_missed_appt: true,
        pat_doctor_update: true,
        pat_reading_attention: true,
      },
    },
    alertLogs: [],
    customRanges: {},
    largerText: false,
    patientViewModes: {},
  };
}

export interface NotifyDonorsSummary {
  notifiedDonorIds: string[];
  newAlerts: EmergencyAlertRecord[];
  skippedCapCount: number;
  skippedQuietHoursCount: number;
}

/**
 * Notifies eligible, consenting, available matching donors using the existing
 * messagingService.sendAlert() function without altering it.
 * Enforces max 3 alerts per donor per day; critical requests bypass quiet hours.
 */
export function notifyMatchingDonorsForRequest(
  request: BloodRequest,
  rankedMatches: RankedDonorMatch[],
  existingAlerts: EmergencyAlertRecord[],
  nowDate: Date = new Date()
): NotifyDonorsSummary {
  const isCritical = request.urgency === 'critical';
  const notifiedDonorIds: string[] = [];
  const newAlerts: EmergencyAlertRecord[] = [];
  let skippedCapCount = 0;
  let skippedQuietHoursCount = 0;

  // Pick eligible, consenting, available, non-paused donors
  const candidateDonors: BloodDonor[] = rankedMatches
    .filter(
      (m) =>
        m.donor.consentContact &&
        m.donor.availableNow &&
        !m.donor.alertsPaused &&
        m.eligibility.status === 'eligible'
    )
    .map((m) => m.donor);

  let workingAlerts = [...existingAlerts];
  let ephemeralState = createEphemeralMessagingState();

  for (const donor of candidateDonors) {
    // Rate limit: max 3 alerts per donor per day
    if (!canAlertDonorToday(workingAlerts, donor.id, DONATION_RULES_CONFIG, nowDate)) {
      skippedCapCount += 1;
      newAlerts.push({
        id: `ealert-cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        requestId: request.id,
        donorId: donor.id,
        donorFirstName: getFirstName(donor.fullName),
        donorMaskedPhone: maskPhoneNumber(donor.mobile),
        channel: donor.preferredChannel,
        effectiveChannel: donor.preferredChannel === 'sms' ? 'sms' : 'whatsapp',
        language: donor.preferredLanguage,
        messageBody: formatBloodAlertMessage(request, donor.preferredLanguage),
        status: 'Blocked (Daily Cap)',
        isCritical,
        bypassedQuietHours: isCritical,
        timestamp: nowDate.toISOString(),
      });
      continue;
    }

    const localizedMsg = formatBloodAlertMessage(request, donor.preferredLanguage);
    const recipientProfile: UserMessagingProfile = {
      userId: donor.id,
      role: 'patient',
      name: getFirstName(donor.fullName), // Privacy: never store full name in outgoing alert preview
      countryCode: '+91',
      phoneNumber: normalizeMobile(donor.mobile),
      preferredLanguage: donor.preferredLanguage,
      preferredChannel: donor.preferredChannel,
      consentGiven: donor.consentContact,
    };

    const result = sendAlert(ephemeralState, {
      to: recipientProfile,
      channel: donor.preferredChannel,
      language: donor.preferredLanguage,
      templateId: 'manual_patient_note',
      customMessage: localizedMsg,
      isCritical,
      bypassQuietHours: isCritical,
      nowDate,
    });

    ephemeralState = result.nextAddonState;

    if (!result.sentOrLogged && result.blockedReason === 'quiet_hours') {
      skippedQuietHoursCount += 1;
      newAlerts.push({
        id: `ealert-qh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        requestId: request.id,
        donorId: donor.id,
        donorFirstName: getFirstName(donor.fullName),
        donorMaskedPhone: maskPhoneNumber(donor.mobile),
        channel: donor.preferredChannel,
        effectiveChannel: donor.preferredChannel === 'sms' ? 'sms' : 'whatsapp',
        language: donor.preferredLanguage,
        messageBody: localizedMsg,
        status: 'Blocked (Quiet Hours)',
        isCritical,
        bypassedQuietHours: false,
        timestamp: nowDate.toISOString(),
      });
      continue;
    }

    if (result.sentOrLogged && result.logs.length > 0) {
      notifiedDonorIds.push(donor.id);
      for (const log of result.logs) {
        const mappedStatus: EmergencyAlertRecord['status'] =
          log.status === 'Queued'
            ? 'Queued'
            : log.status === 'Sent' || log.status === 'Delivered'
            ? 'Sent'
            : 'Preview only';
        const rec: EmergencyAlertRecord = {
          id: `ealert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          requestId: request.id,
          donorId: donor.id,
          donorFirstName: getFirstName(donor.fullName),
          donorMaskedPhone: maskPhoneNumber(donor.mobile),
          channel: donor.preferredChannel,
          effectiveChannel: log.effectiveChannel,
          language: donor.preferredLanguage,
          messageBody: log.messageBody,
          status: mappedStatus,
          isCritical,
          bypassedQuietHours: isCritical,
          timestamp: log.timestamp,
        };
        newAlerts.push(rec);
        workingAlerts = [rec, ...workingAlerts];
      }
    }
  }

  return {
    notifiedDonorIds,
    newAlerts,
    skippedCapCount,
    skippedQuietHoursCount,
  };
}
