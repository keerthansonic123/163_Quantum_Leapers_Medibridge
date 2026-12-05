import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Language, VillageHealthWorker } from '../types';
import { t } from '../i18n/translations';

interface LandingPageProps {
  language: Language;
  chw: VillageHealthWorker;
  onGoToLogin: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  language,
  chw,
  onGoToLogin,
}) => {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-16">
      <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <p className="text-xs font-medium tracking-wide text-teal-700">
            {t(language, 'heroKicker')}
          </p>
          <h1 className="mt-3 max-w-xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[42px] lg:leading-[1.15] [text-wrap:balance]">
            {t(language, 'heroTitle')}
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600">
            {t(language, 'heroSubtitle')}
          </p>

          <ul className="mt-6 space-y-2 text-sm text-slate-700">
            <li>· {t(language, 'reachPoint1Title')}</li>
            <li>· {t(language, 'reachPoint2Title')}</li>
            <li>· {t(language, 'reachPoint3Title')}</li>
          </ul>

          <div className="mt-8">
            <button
              type="button"
              onClick={onGoToLogin}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <span>{t(language, 'loginBtn')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 lg:col-span-6 min-h-[300px] lg:h-[420px]">
          <img
            src="/src/assets/images/medibridge_telehealth_hero_1796461964097.jpg"
            alt="Village health worker connecting an elderly rural patient with a hospital doctor via tablet video consultation"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent p-5 text-white">
            <p className="text-xs font-medium text-teal-200">
              {chw.villageCluster}
            </p>
            <p className="mt-1 text-sm font-semibold">
              {chw.name} · {t(language, 'villageWorkerLabel')}
            </p>
          </div>
        </div>
      </section>
    </main>
  );
};
