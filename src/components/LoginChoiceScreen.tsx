import React from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Phone, Stethoscope, UserRound } from 'lucide-react';
import { Language } from '../types';
import { t } from '../i18n/translations';

interface LoginChoiceScreenProps {
  language: Language;
  onBackHome: () => void;
  onSelectDoctorPortal: () => void;
  onSelectPatientPortal: () => void;
  onOpenEmergencyDonors?: () => void;
}

export const LoginChoiceScreen: React.FC<LoginChoiceScreenProps> = ({
  language,
  onBackHome,
  onSelectDoctorPortal,
  onSelectPatientPortal,
  onOpenEmergencyDonors,
}) => {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t(language, 'backToHome')}</span>
      </button>

      <section className="mt-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {t(language, 'choosePortalTitle')}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {t(language, 'choosePortalSubtitle')}
        </p>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <button
            type="button"
            onClick={onSelectDoctorPortal}
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-left transition-colors hover:border-teal-700 hover:bg-teal-50/30 focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Stethoscope className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">
                {t(language, 'navDoctorPortal')}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {t(language, 'iAmDoctorDesc')}
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 group-hover:translate-x-0.5 transition-transform">
              <span>{t(language, 'enterDoctorLogin')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={onSelectPatientPortal}
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-left transition-colors hover:border-teal-700 hover:bg-teal-50/30 focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                <UserRound className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">
                {t(language, 'navPatientPortal')}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {t(language, 'iAmPatientDesc')}
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 group-hover:translate-x-0.5 transition-transform">
              <span>{t(language, 'enterPatientLogin')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </button>

          {onOpenEmergencyDonors && (
            <div className="sm:col-span-2 rounded-2xl border border-red-200 bg-white p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-700">
                    <AlertCircle className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {t(language, 'edHubTitle')}
                    </h2>
                    <p className="mt-1.5 text-base leading-relaxed text-slate-600">
                      {t(language, 'edHubSubtitle')}
                    </p>
                    <p className="mt-1 text-base font-medium text-red-800">
                      {t(language, 'emergencyNoLoginHint')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={onOpenEmergencyDonors}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-base font-bold text-white hover:bg-red-800 transition-colors whitespace-nowrap"
                >
                  <span>{t(language, 'emergencyDonorBtn')}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                  <a
                    href="tel:108"
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-base font-semibold text-red-800 hover:bg-red-100 whitespace-nowrap"
                  >
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t(language, 'emergencyCall108Short')}</span>
                  </a>
                  <a
                    href="tel:112"
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-base font-semibold text-slate-900 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t(language, 'emergencyCall112Short')}</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
};
