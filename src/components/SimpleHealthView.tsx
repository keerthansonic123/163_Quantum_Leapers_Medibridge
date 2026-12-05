import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Language, Patient } from '../types';
import {
  EvaluatedHealthParam,
  HealthParamKey,
  PatientRangeOverride,
  SimpleExplanationContent,
} from '../types/addons';
import { t } from '../i18n/translations';
import {
  extractPatientParameters,
  getOfflineFallbackExplanation,
} from '../utils/referenceRanges';
import { fetchSimpleExplanation } from '../utils/addonAiClient';
import { buildExplanationCacheKey, loadSimpleExplanationCache } from '../utils/addonStorage';
import { speakText, stopSpeaking } from '../utils/voiceSupport';

interface SimpleHealthViewProps {
  patient: Patient;
  language: Language;
  customRanges?: Partial<Record<HealthParamKey, PatientRangeOverride>>;
  filterCategory?: 'all' | 'vitals' | 'labs';
}

export const SimpleHealthView: React.FC<SimpleHealthViewProps> = ({
  patient,
  language,
  customRanges,
  filterCategory = 'all',
}) => {
  const evaluatedParams = useMemo(() => {
    const all = extractPatientParameters(patient, customRanges);
    if (filterCategory === 'all') return all;
    return all.filter((p) => p.range.category === filterCategory);
  }, [patient, customRanges, filterCategory]);

  const [explanations, setExplanations] = useState<Record<string, SimpleExplanationContent>>({});
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [aiRefreshingKey, setAiRefreshingKey] = useState<string | null>(null);

  // Hydrate cached or offline explanations without triggering unnecessary AI calls
  useEffect(() => {
    const cache = loadSimpleExplanationCache();
    const initial: Record<string, SimpleExplanationContent> = {};
    for (const param of evaluatedParams) {
      const ck = buildExplanationCacheKey(
        patient.id,
        param.key,
        param.displayValue,
        param.status,
        language
      );
      initial[ck] = cache[ck] ?? getOfflineFallbackExplanation(param, language);
    }
    setExplanations(initial);
  }, [evaluatedParams, patient.id, language]);

  // Fetch and cache Gemini plain-language explanations once per unseen key when online
  useEffect(() => {
    let cancelled = false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const cache = loadSimpleExplanationCache();
    const unseen = evaluatedParams.filter((p) => {
      const ck = buildExplanationCacheKey(
        patient.id,
        p.key,
        p.displayValue,
        p.status,
        language
      );
      return !cache[ck];
    });

    if (unseen.length === 0) return;

    (async () => {
      for (const param of unseen.slice(0, 6)) {
        if (cancelled) break;
        const ck = buildExplanationCacheKey(
          patient.id,
          param.key,
          param.displayValue,
          param.status,
          language
        );
        const content = await fetchSimpleExplanation(patient.id, param, language);
        if (!cancelled) {
          setExplanations((prev) => ({ ...prev, [ck]: content }));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [evaluatedParams, patient.id, language]);

  const counts = useMemo(() => {
    let green = 0;
    let amber = 0;
    let red = 0;
    for (const p of evaluatedParams) {
      if (p.status === 'green') green++;
      else if (p.status === 'amber') amber++;
      else red++;
    }
    return { green, amber, red };
  }, [evaluatedParams]);

  const handleToggleSpeak = (param: EvaluatedHealthParam, exp: SimpleExplanationContent) => {
    setVoiceNotice('');
    if (speakingKey === param.key) {
      stopSpeaking();
      setSpeakingKey(null);
      return;
    }

    const statusWord =
      param.status === 'green'
        ? t(language, 'statusNormalChip')
        : param.status === 'amber'
        ? t(language, 'statusAmberChip')
        : t(language, 'statusRedChip');

    const fullText = `${param.medicalName}: ${param.displayValue}. ${statusWord}. ${exp.oneLiner} ${exp.whatItMeans}`;
    const res = speakText(fullText, language);
    if (!res.ok) {
      setSpeakingKey(null);
      setVoiceNotice(res.friendlyMessage || 'Voice unavailable on this device.');
    } else {
      setSpeakingKey(param.key);
    }
  };

  const handleRefreshSingleAi = async (param: EvaluatedHealthParam) => {
    const ck = buildExplanationCacheKey(
      patient.id,
      param.key,
      param.displayValue,
      param.status,
      language
    );
    setAiRefreshingKey(param.key);
    const updated = await fetchSimpleExplanation(patient.id, param, language);
    setExplanations((prev) => ({ ...prev, [ck]: updated }));
    setAiRefreshingKey(null);
  };

  return (
    <div className="space-y-6 text-base leading-relaxed">
      {/* Top Summary Card: Today at a glance */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t(language, 'todayAtAGlance')}</h2>
            <p className="mt-1 text-base text-slate-700">
              {counts.amber === 0 && counts.red === 0
                ? t(language, 'glanceAllGood')
                : t(language, 'glanceNeedsAttention')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-base font-semibold text-emerald-900">
              <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" aria-hidden="true" />
              <span className="font-mono-tabular">{counts.green}</span>
              <span>{t(language, 'glanceCountNormal')}</span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-base font-semibold text-amber-950">
              <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0" aria-hidden="true" />
              <span className="font-mono-tabular">{counts.amber}</span>
              <span>{t(language, 'glanceCountWatch')}</span>
            </div>
            <div
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-base font-semibold ${
                counts.red > 0
                  ? 'border-red-300 bg-red-50 text-red-950'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <AlertOctagon
                className={`h-5 w-5 shrink-0 ${counts.red > 0 ? 'text-red-700' : 'text-slate-500'}`}
                aria-hidden="true"
              />
              <span className="font-mono-tabular">{counts.red}</span>
              <span>{t(language, 'glanceCountUrgent')}</span>
            </div>
          </div>
        </div>

        <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base font-medium text-slate-700">
          {t(language, 'simpleViewDisclaimer')}
        </p>
      </section>

      {voiceNotice && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-base font-medium text-amber-950"
        >
          {voiceNotice}
        </div>
      )}

      {evaluatedParams.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-base text-slate-600">
          No readings recorded yet in this section.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {evaluatedParams.map((param) => {
            const ck = buildExplanationCacheKey(
              patient.id,
              param.key,
              param.displayValue,
              param.status,
              language
            );
            const exp = explanations[ck] ?? getOfflineFallbackExplanation(param, language);
            const isExpanded = Boolean(expandedCards[param.key]);
            const isSpeaking = speakingKey === param.key;

            const cardBorder =
              param.status === 'red'
                ? 'border-red-300 bg-red-50/40'
                : param.status === 'amber'
                ? 'border-amber-200 bg-white'
                : 'border-slate-200 bg-white';

            const chipClass =
              param.status === 'red'
                ? 'border-red-300 bg-red-600 text-white'
                : param.status === 'amber'
                ? 'border-amber-300 bg-amber-100 text-amber-950'
                : 'border-emerald-300 bg-emerald-100 text-emerald-950';

            const StatusIcon =
              param.status === 'red'
                ? AlertOctagon
                : param.status === 'amber'
                ? AlertTriangle
                : CheckCircle2;

            const statusLabel =
              param.status === 'red'
                ? t(language, 'statusRedChip')
                : param.status === 'amber'
                ? t(language, 'statusAmberChip')
                : t(language, 'statusNormalChip');

            const normalStartPct = Math.max(
              10,
              Math.min(
                70,
                Math.round(
                  ((param.effectiveNormalMin - param.range.minScale) /
                    (param.range.maxScale - param.range.minScale)) *
                    100
                )
              )
            );
            const normalEndPct = Math.max(
              normalStartPct + 15,
              Math.min(
                90,
                Math.round(
                  ((param.effectiveNormalMax - param.range.minScale) /
                    (param.range.maxScale - param.range.minScale)) *
                    100
                )
              )
            );

            return (
              <article
                key={param.key}
                className={`rounded-2xl border p-5 sm:p-6 ${cardBorder}`}
              >
                {/* Header: Exact medical name & value + accessible status chip */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{param.medicalName}</h3>
                    <p className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
                      {param.displayValue}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-base font-bold ${chipClass}`}
                  >
                    <StatusIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{statusLabel}</span>
                  </span>
                </div>

                {/* Red-state call-to-action */}
                {param.status === 'red' && (
                  <p className="mt-3 rounded-xl border border-red-300 bg-red-100 px-4 py-2.5 text-base font-bold text-red-950">
                    {t(language, 'redCallDoctorBanner')}
                  </p>
                )}

                {/* One-line Class-6 plain explanation */}
                <p className="mt-4 text-base font-medium leading-relaxed text-slate-900">
                  {exp.oneLiner}
                </p>

                {/* Simple Low / Normal / High Range Bar */}
                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
                    <span>{t(language, 'rangeLow')}</span>
                    <span className="text-emerald-800">{t(language, 'rangeNormal')}</span>
                    <span>{t(language, 'rangeHigh')}</span>
                  </div>

                  <div className="relative mt-2.5 h-3.5 w-full overflow-visible rounded-full bg-amber-200">
                    {/* Low zone */}
                    <div
                      className="absolute inset-y-0 left-0 rounded-l-full bg-amber-300"
                      style={{ width: `${normalStartPct}%` }}
                    />
                    {/* Normal green zone */}
                    <div
                      className="absolute inset-y-0 bg-emerald-500"
                      style={{
                        left: `${normalStartPct}%`,
                        width: `${normalEndPct - normalStartPct}%`,
                      }}
                    />
                    {/* High red zone */}
                    <div
                      className="absolute inset-y-0 right-0 rounded-r-full bg-red-500"
                      style={{ left: `${normalEndPct}%` }}
                    />
                    {/* Marker dot */}
                    <div
                      aria-label={`Your reading position: ${param.displayValue}`}
                      className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-slate-900 shadow-md"
                      style={{ left: `${param.markerPercent}%` }}
                    />
                  </div>

                  <p className="mt-3 text-base text-slate-700">
                    <strong>{t(language, 'normalRangePlainPrefix')}</strong>{' '}
                    {param.range.plainNormalRange}
                  </p>
                </div>

                {/* Actions row: Read Aloud + Expand What does this mean */}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleSpeak(param, exp)}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2 text-base font-semibold transition-colors ${
                      isSpeaking
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-teal-700 bg-teal-50 text-teal-900 hover:bg-teal-100'
                    }`}
                  >
                    {isSpeaking ? (
                      <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {isSpeaking ? t(language, 'stopReadingBtn') : t(language, 'readAloudBtn')}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedCards((prev) => ({
                        ...prev,
                        [param.key]: !prev[param.key],
                      }))
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                  >
                    <span>{t(language, 'whatDoesThisMean')}</span>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={aiRefreshingKey === param.key}
                    onClick={() => handleRefreshSingleAi(param)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4 text-teal-700" aria-hidden="true" />
                    <span>{t(language, 'refreshAiSimpleBtn')}</span>
                  </button>
                </div>

                {/* Expandable: What does this mean? + What can I do? */}
                {isExpanded && (
                  <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-white p-4">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">
                        {t(language, 'whatDoesThisMean')}
                      </h4>
                      <p className="mt-1 text-base leading-relaxed text-slate-700">
                        {exp.whatItMeans}
                      </p>
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-slate-900">
                        {t(language, 'whatCanIDo')}
                      </h4>
                      <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-base text-slate-700">
                        {exp.whatToDo.map((act, idx) => (
                          <li key={idx}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
