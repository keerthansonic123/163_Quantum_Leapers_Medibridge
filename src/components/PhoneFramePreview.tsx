import React from 'react';
import { ExternalLink, MessageCircle, MessageSquare, Smartphone } from 'lucide-react';
import { Language } from '../types';
import { LANGUAGE_LABELS, t } from '../i18n/translations';
import { buildPhoneDeepLinks } from '../services/messagingService';

interface PhoneFramePreviewProps {
  uiLanguage: Language;
  messageLanguage: Language;
  recipientName: string;
  recipientPhone: string;
  channel: 'whatsapp' | 'sms' | 'both';
  messageBody: string;
  statusLabel?: string;
  isCritical?: boolean;
  showPhoneDeepLinks?: boolean;
  onOneTapRebook?: () => void;
  showRebookButton?: boolean;
}

export const PhoneFramePreview: React.FC<PhoneFramePreviewProps> = ({
  uiLanguage,
  messageLanguage,
  recipientName,
  recipientPhone,
  channel,
  messageBody,
  statusLabel,
  isCritical,
  showPhoneDeepLinks,
  onOneTapRebook,
  showRebookButton,
}) => {
  const effectiveChannel = channel === 'both' ? 'whatsapp' : channel;
  const links = buildPhoneDeepLinks(recipientPhone, messageBody);

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-100 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Smartphone className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <span>{t(uiLanguage, 'messagePreviewTitle')}</span>
        </div>
        <span className="rounded-md border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700">
          {LANGUAGE_LABELS[messageLanguage]}
        </span>
      </div>

      {/* Flat Phone Mockup Shell */}
      <div className="mx-auto max-w-sm overflow-hidden rounded-2xl border-2 border-slate-800 bg-white">
        {/* Top Phone Header */}
        <div
          className={`flex items-center justify-between px-4 py-3 text-white ${
            isCritical
              ? 'bg-red-700'
              : effectiveChannel === 'whatsapp'
              ? 'bg-teal-800'
              : 'bg-slate-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {effectiveChannel === 'whatsapp' ? (
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{recipientName}</p>
              <p className="truncate text-xs font-mono-tabular text-slate-100">
                {recipientPhone} · {channel.toUpperCase()}
              </p>
            </div>
          </div>
          {statusLabel && (
            <span className="rounded bg-white/15 px-2 py-0.5 text-xs font-semibold whitespace-nowrap">
              {statusLabel}
            </span>
          )}
        </div>

        {/* Message Bubble Area */}
        <div className="bg-slate-50 p-4">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-base leading-relaxed text-slate-900">
            <p className="whitespace-pre-wrap break-words">
              {messageBody || 'Message preview will appear here...'}
            </p>
            {showRebookButton && onOneTapRebook && (
              <button
                type="button"
                onClick={onOneTapRebook}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <span>{t(uiLanguage, 'rebookOneTapBtn')}</span>
              </button>
            )}
          </div>
          <p className="mt-2 text-right text-xs font-mono-tabular text-slate-500">
            MediBridge Alert
          </p>
        </div>
      </div>

      {/* One-tap phone links when in Send from my phone mode */}
      {showPhoneDeepLinks && messageBody.trim() && (
        <div className="mt-3 flex flex-wrap gap-2">
          {(channel === 'whatsapp' || channel === 'both') && (
            <a
              href={links.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>{t(uiLanguage, 'openWhatsappDraft')}</span>
            </a>
          )}
          {(channel === 'sms' || channel === 'both') && (
            <a
              href={links.smsUrl}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>{t(uiLanguage, 'openSmsDraft')}</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};
