import React from 'react';
import { ArrowLeft, ArrowRight, Stethoscope, UserRound } from 'lucide-react';
import { Language } from '../types';
import { t } from '../i18n/translations';

interface LoginChoiceScreenProps {
  language: Language;
  onBackHome: () => void;
  onSelectDoctorPortal: () => void;
  onSelectPatientPortal: () => void;
}

export const LoginChoiceScreen: React.FC<LoginChoiceScreenProps> = ({
  language,
  onBackHome,
  onSelectDoctorPortal,
  onSelectPatientPortal,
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
        </div>
      </section>
    </main>
  );
};
