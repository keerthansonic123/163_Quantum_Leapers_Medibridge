import { Language, MediBridgeState } from '../types';
import { AddonStoreState, UserMessagingProfile } from '../types/addons';
import { renderAlertTemplate } from './messageTemplates';

function minutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60 * 1000).toISOString();
}

export function buildDefaultProfiles(state: MediBridgeState): Record<string, UserMessagingProfile> {
  const profiles: Record<string, UserMessagingProfile> = {};

  for (const doc of state.doctors) {
    const cleanDigits = doc.phone.replace(/^\+91\s*/, '').replace(/[^0-9]/g, '');
    profiles[doc.id] = {
      userId: doc.id,
      role: 'doctor',
      name: doc.name,
      countryCode: '+91',
      phoneNumber: cleanDigits || '9845011223',
      preferredLanguage: doc.preferredLanguage ?? 'en',
      preferredChannel: doc.alertChannel ?? 'both',
      consentGiven: doc.alertConsent ?? true,
    };
  }

  for (const pat of state.patients) {
    const cleanDigits = pat.phone.replace(/^\+91\s*/, '').replace(/[^0-9]/g, '');
    const channel =
      pat.preferredChannel === 'sms'
        ? 'sms'
        : pat.preferredChannel === 'whatsapp'
        ? 'whatsapp'
        : 'both';
    profiles[pat.id] = {
      userId: pat.id,
      role: 'patient',
      name: pat.name,
      countryCode: '+91',
      phoneNumber: cleanDigits || '9900122334',
      preferredLanguage: pat.preferredLanguage ?? 'en',
      preferredChannel: pat.alertChannel ?? channel,
      consentGiven: pat.alertConsent ?? true,
    };
  }

  return profiles;
}

export function createInitialAddonState(baseState: MediBridgeState): AddonStoreState {
  const profiles = buildDefaultProfiles(baseState);

  const sampleAlerts: Array<{
    id: string;
    minsAgo: number;
    recipientId: string;
    recipientName: string;
    recipientPhone: string;
    recipientRole: 'doctor' | 'patient';
    channel: 'whatsapp' | 'sms' | 'both';
    effectiveChannel: 'whatsapp' | 'sms';
    language: Language;
    templateId: AddonStoreState['alertLogs'][number]['templateId'];
    vars: Record<string, string>;
    status: AddonStoreState['alertLogs'][number]['status'];
    isCritical: boolean;
    actionUrl?: string;
  }> = [
    {
      id: 'alog-en',
      minsAgo: 25,
      recipientId: 'doc-1',
      recipientName: 'Dr. Priya Nair',
      recipientPhone: '+919845011223',
      recipientRole: 'doctor',
      channel: 'whatsapp',
      effectiveChannel: 'whatsapp',
      language: 'en',
      templateId: 'doc_threshold_crossed',
      vars: {
        patient_name: 'Ramesh Gowda',
        severity: 'CRITICAL',
        value: 'BP 184/112 mmHg, Sugar 302 mg/dL',
        time: '08:15 AM',
        link: '/doctor?patient=pat-1',
      },
      status: 'Delivered',
      isCritical: true,
      actionUrl: '/doctor?patient=pat-1',
    },
    {
      id: 'alog-kn',
      minsAgo: 55,
      recipientId: 'pat-1',
      recipientName: 'Ramesh Gowda',
      recipientPhone: '+919900122334',
      recipientRole: 'patient',
      channel: 'whatsapp',
      effectiveChannel: 'whatsapp',
      language: 'kn',
      templateId: 'pat_missed_dose',
      vars: {
        patient_name: 'Ramesh Gowda',
        time: '8:00 AM',
        medicine: 'Amlodipine 5 mg',
      },
      status: 'Preview only',
      isCritical: false,
    },
    {
      id: 'alog-hi',
      minsAgo: 90,
      recipientId: 'pat-7',
      recipientName: 'Kavitha Bai',
      recipientPhone: '+919844890901',
      recipientRole: 'patient',
      channel: 'whatsapp',
      effectiveChannel: 'whatsapp',
      language: 'hi',
      templateId: 'pat_appt_reminder',
      vars: {
        patient_name: 'Kavitha Bai',
        doctor_name: 'Dr. Priya Nair',
        time: '11:00 AM',
      },
      status: 'Sent',
      isCritical: false,
    },
    {
      id: 'alog-ta',
      minsAgo: 130,
      recipientId: 'pat-4',
      recipientName: 'Meena Kumari',
      recipientPhone: '+919739011882',
      recipientRole: 'patient',
      channel: 'sms',
      effectiveChannel: 'sms',
      language: 'ta',
      templateId: 'pat_doctor_update',
      vars: {
        patient_name: 'Meena Kumari',
        doctor_name: 'Dr. Priya Nair',
        value: 'Updated inhaler instructions',
        link: '/patient',
      },
      status: 'Delivered',
      isCritical: false,
      actionUrl: '/patient',
    },
    {
      id: 'alog-te',
      minsAgo: 175,
      recipientId: 'pat-6',
      recipientName: 'Basavaraju N',
      recipientPhone: '+919611255443',
      recipientRole: 'patient',
      channel: 'sms',
      effectiveChannel: 'sms',
      language: 'te',
      templateId: 'pat_missed_checkin',
      vars: {
        patient_name: 'Basavaraju N',
      },
      status: 'Preview only',
      isCritical: false,
    },
  ];

  return {
    profiles,
    settings: {
      mode: 'demo',
      providerEndpointFlag: false,
      fallbackToSms: true,
      quietHoursEnabled: true,
      quietStartHour: 22,
      quietEndHour: 7,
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
    alertLogs: sampleAlerts.map((item) => ({
      id: item.id,
      timestamp: minutesAgo(item.minsAgo),
      recipientId: item.recipientId,
      recipientName: item.recipientName,
      recipientPhone: item.recipientPhone,
      recipientRole: item.recipientRole,
      channel: item.channel,
      effectiveChannel: item.effectiveChannel,
      language: item.language,
      templateId: item.templateId,
      messageBody: renderAlertTemplate(item.templateId, item.language, item.vars),
      status: item.status,
      mode: 'demo',
      isCritical: item.isCritical,
      actionUrl: item.actionUrl,
    })),
    customRanges: {},
    largerText: false,
    patientViewModes: {},
  };
}
