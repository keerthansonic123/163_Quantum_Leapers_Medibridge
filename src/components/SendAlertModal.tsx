import React, { useEffect, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { Doctor, Language, Patient } from '../types';
import { AddonStoreState, AlertChannel, AlertTemplateId } from '../types/addons';
import { LANGUAGE_LABELS, t } from '../i18n/translations';
import { renderAlertTemplate } from '../data/messageTemplates';
import { draftAlertWithGemini } from '../utils/addonAiClient';
import {
  formatPhoneWithCode,
  sendAlert,
} from '../services/messagingService';
import { PhoneFramePreview } from './PhoneFramePreview';

interface SendAlertModalProps {
  patient: Patient;
  doctor: Doctor;
  uiLanguage: Language;
  addonState: AddonStoreState;
  onUpdateAddonState: (updater: (prev: AddonStoreState) => AddonStoreState) => void;
  onClose: () => void;
}

export const SendAlertModal: React.FC<SendAlertModalProps> = ({
  patient,
  doctor,
  uiLanguage,
  addonState,
  onUpdateAddonState,
  onClose,
}) => {
  const profile = addonState.profiles[patient.id] ?? {
    userId: patient.id,
    role: 'patient' as const,
    name: patient.name,
    countryCode: '+91',
    phoneNumber: patient.phone.replace(/^\+91\s*/, '').replace(/[^0-9]/g, ''),
    preferredLanguage: patient.preferredLanguage ?? 'en',
    preferredChannel: 'whatsapp' as AlertChannel,
    consentGiven: true,
  };

  const [channel, setChannel] = useState<AlertChannel>(profile.preferredChannel);
  const [msgLanguage, setMsgLanguage] = useState<Language>(profile.preferredLanguage);
  const [templateId, setTemplateId] = useState<AlertTemplateId>(
    patient.isCritical ? 'pat_reading_attention' : 'pat_doctor_update'
  );
  const [messageText, setMessageText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
    whatsappUrl?: string;
    smsUrl?: string;
  } | null>(null);

  useEffect(() => {
    const latest =
      patient.vitalsHistory.length > 0
        ? patient.vitalsHistory[patient.vitalsHistory.length - 1]
        : null;
    const valStr = latest
      ? `BP ${latest.systolicBP}/${latest.diastolicBP}, Sugar ${latest.bloodSugar}`
      : patient.diagnosis;

    setMessageText(
      renderAlertTemplate(templateId, msgLanguage, {
        patient_name: patient.name,
        doctor_name: doctor.name,
        value: valStr,
        time: 'today',
        medicine: patient.medications[0]?.name || 'tablet',
        link: '/patient',
      })
    );
  }, [templateId, msgLanguage, patient, doctor.name]);

  const handleDraftWithAi = async () => {
    setAiLoading(true);
    setStatusFeedback(null);
    try {
      const latest =
        patient.vitalsHistory.length > 0
          ? patient.vitalsHistory[patient.vitalsHistory.length - 1]
          : null;
      const reason = latest
        ? `${patient.diagnosis}. Latest BP ${latest.systolicBP}/${latest.diastolicBP}, Sugar ${latest.bloodSugar} mg/dL, SpO2 ${latest.spo2}%.`
        : patient.diagnosis;

      const drafted = await draftAlertWithGemini({
        patientName: patient.name,
        doctorName: doctor.name,
        reason,
        channel,
        targetLanguage: msgLanguage,
      });
      setMessageText(drafted);
    } catch (err) {
      setStatusFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'AI draft unavailable offline.',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handleSend = () => {
    setStatusFeedback(null);
    let blockedReason: string | undefined;
    let links: { whatsappUrl?: string; smsUrl?: string } = {};
    let sentStatus = '';

    onUpdateAddonState((prev) => {
      const targetProfile = prev.profiles[patient.id] ?? profile;
      const res = sendAlert(prev, {
        to: targetProfile,
        channel,
        language: msgLanguage,
        templateId,
        customMessage: messageText,
        isCritical: patient.isCritical,
        actionUrl: '/patient',
      });
      blockedReason = res.blockedReason;
      links = res.deepLinks;
      sentStatus = res.logs[0]?.status ?? '';
      return res.nextAddonState;
    });

    if (blockedReason === 'no_consent') {
      setStatusFeedback({
        type: 'err',
        text: t(uiLanguage, 'consentRequiredWarning'),
      });
    } else if (blockedReason === 'quiet_hours') {
      setStatusFeedback({
        type: 'err',
        text: 'Held by quiet hours (10 PM – 7 AM) for non-critical alerts.',
      });
    } else {
      setStatusFeedback({
        type: 'ok',
        text: `Alert logged (${sentStatus || 'Preview only'}) for ${patient.name} in ${LANGUAGE_LABELS[msgLanguage]}.`,
        whatsappUrl: links.whatsappUrl,
        smsUrl: links.smsUrl,
      });
    }
  };

  const fullPhone = formatPhoneWithCode(profile.countryCode, profile.phoneNumber);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(uiLanguage, 'sendAlertModalTitle')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t(uiLanguage, 'sendAlertModalTitle')} · {patient.name}
            </h2>
            <p className="text-sm text-slate-600">
              {fullPhone} · Consent:{' '}
              <strong className={profile.consentGiven ? 'text-teal-800' : 'text-red-700'}>
                {profile.consentGiven ? 'Given' : 'Not given'}
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(uiLanguage, 'closeLabel')}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12">
          {/* Left 7 cols: Controls & Editable Message */}
          <div className="space-y-4 lg:col-span-7">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="send-channel" className="block text-sm font-semibold text-slate-700">
                  {t(uiLanguage, 'preferredChannelLabel')}
                </label>
                <select
                  id="send-channel"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as AlertChannel)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900"
                >
                  <option value="whatsapp">{t(uiLanguage, 'channelWhatsapp')}</option>
                  <option value="sms">{t(uiLanguage, 'channelSms')}</option>
                  <option value="both">{t(uiLanguage, 'channelBoth')}</option>
                </select>
              </div>

              <div>
                <label htmlFor="send-lang" className="block text-sm font-semibold text-slate-700">
                  {t(uiLanguage, 'preferredLangLabel')}
                </label>
                <select
                  id="send-lang"
                  value={msgLanguage}
                  onChange={(e) => setMsgLanguage(e.target.value as Language)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900"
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
              <label htmlFor="send-template" className="block text-sm font-semibold text-slate-700">
                Template
              </label>
              <select
                id="send-template"
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value as AlertTemplateId)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900"
              >
                <option value="pat_reading_attention">{t(uiLanguage, 'rulePatReadingAttention')}</option>
                <option value="pat_doctor_update">{t(uiLanguage, 'rulePatDoctorUpdate')}</option>
                <option value="pat_missed_dose">{t(uiLanguage, 'rulePatMissedDose')}</option>
                <option value="pat_appt_reminder">{t(uiLanguage, 'rulePatApptReminder')}</option>
                <option value="pat_missed_appt">{t(uiLanguage, 'rulePatMissedAppt')}</option>
                <option value="manual_doctor_note">Custom Doctor Message</option>
              </select>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="send-message-box" className="block text-sm font-semibold text-slate-700">
                  Editable Message Preview
                </label>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleDraftWithAi}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>{aiLoading ? t(uiLanguage, 'draftingWithAi') : t(uiLanguage, 'draftWithAiBtn')}</span>
                </button>
              </div>
              <textarea
                id="send-message-box"
                rows={4}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3.5 text-base leading-relaxed text-slate-900"
              />
            </div>

            {!profile.consentGiven && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">
                {t(uiLanguage, 'consentRequiredWarning')}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!profile.consentGiven || !messageText.trim()}
                onClick={handleSend}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-base font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{t(uiLanguage, 'sendNowBtn')}</span>
              </button>
              <span className="text-xs text-slate-500">
                {t(uiLanguage, 'whatsappProductionNote')}
              </span>
            </div>

            {statusFeedback && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                  statusFeedback.type === 'err'
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : 'border-teal-200 bg-teal-50 text-teal-950'
                }`}
              >
                <p>{statusFeedback.text}</p>
              </div>
            )}
          </div>

          {/* Right 5 cols: Phone Frame Preview */}
          <div className="lg:col-span-5">
            <PhoneFramePreview
              uiLanguage={uiLanguage}
              messageLanguage={msgLanguage}
              recipientName={patient.name}
              recipientPhone={fullPhone}
              channel={channel}
              messageBody={messageText}
              isCritical={patient.isCritical}
              showPhoneDeepLinks={addonState.settings.mode === 'phone'}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
