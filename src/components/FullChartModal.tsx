import React, { useEffect } from 'react';
import { Activity, X } from 'lucide-react';
import { Language, VitalReading } from '../types';
import { t } from '../i18n/translations';
import { evaluateVitalThresholds, formatRelativeTime } from '../utils/clinicalLogic';

interface FullChartModalProps {
  patientName: string;
  vitals: VitalReading[];
  language: Language;
  onClose: () => void;
}

export const FullChartModal: React.FC<FullChartModalProps> = ({
  patientName,
  vitals,
  language,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const recent = vitals.slice(-10);
  const width = 680;
  const height = 240;
  const padX = 36;
  const padY = 24;

  const buildPoints = (values: number[], minVal: number, maxVal: number) => {
    const span = Math.max(1, maxVal - minVal);
    return values.map((val, idx) => {
      const x =
        recent.length <= 1
          ? width / 2
          : padX + (idx / (recent.length - 1)) * (width - padX * 2);
      const y = height - padY - ((val - minVal) / span) * (height - padY * 2);
      return { x, y, val };
    });
  };

  const bpPts = buildPoints(
    recent.map((v) => v.systolicBP),
    80,
    210
  );
  const sugarPts = buildPoints(
    recent.map((v) => v.bloodSugar),
    60,
    340
  );

  const toPath = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(language, 'fullTrendChartTitle')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <Activity className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {t(language, 'fullTrendChartTitle')} · {patientName}
              </h2>
              <p className="text-sm text-slate-600">
                BP (mmHg) &amp; Blood Sugar (mg/dL) — last {recent.length} readings
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(language, 'closeLabel')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {recent.length === 0 ? (
          <p className="py-8 text-center text-base text-slate-500">No readings recorded yet.</p>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="h-auto w-full overflow-visible"
                role="img"
                aria-label={`Full trend chart for ${patientName}`}
              >
                {[0.25, 0.5, 0.75, 1].map((frac, idx) => {
                  const y = padY + frac * (height - padY * 2);
                  return (
                    <line
                      key={idx}
                      x1={padX}
                      y1={y}
                      x2={width - padX}
                      y2={y}
                      stroke="#CBD5E1"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                  );
                })}
                <path
                  d={toPath(bpPts)}
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={toPath(sugarPts)}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {bpPts.map((pt, i) => (
                  <circle key={`bp-${i}`} cx={pt.x} cy={pt.y} r="4.5" fill="#0F766E" stroke="#FFFFFF" strokeWidth="1.5" />
                ))}
                {sugarPts.map((pt, i) => (
                  <circle key={`sg-${i}`} cx={pt.x} cy={pt.y} r="4.5" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.5" />
                ))}
              </svg>
              <div className="mt-3 flex flex-wrap items-center gap-6 text-sm font-medium text-slate-700">
                <span>
                  <span className="mr-2 inline-block h-2 w-5 rounded bg-teal-700 align-middle" />
                  Systolic BP (mmHg)
                </span>
                <span>
                  <span className="mr-2 inline-block h-0.5 w-5 border-t-[3px] border-dashed border-amber-600 align-middle" />
                  Blood Sugar (mg/dL)
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-3 font-semibold">Time</th>
                    <th className="py-2 pr-3 font-semibold">BP (mmHg)</th>
                    <th className="py-2 pr-3 font-semibold">Sugar (mg/dL)</th>
                    <th className="py-2 pr-3 font-semibold">SpO2</th>
                    <th className="py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono-tabular">
                  {[...recent].reverse().map((v) => {
                    const check = evaluateVitalThresholds(v);
                    return (
                      <tr key={v.id} className={check.crossed ? 'bg-red-50 text-red-900' : 'text-slate-800'}>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{formatRelativeTime(v.timestamp)}</td>
                        <td className="py-2.5 pr-3">{v.systolicBP}/{v.diastolicBP}</td>
                        <td className="py-2.5 pr-3">{v.bloodSugar}</td>
                        <td className="py-2.5 pr-3">{v.spo2}%</td>
                        <td className="py-2.5 font-sans font-semibold">
                          {check.crossed ? (
                            <span className="text-red-700">{check.reasons.join(', ')}</span>
                          ) : (
                            <span className="text-emerald-700">Normal</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-base font-semibold text-white hover:bg-slate-800"
          >
            {t(language, 'closeLabel')}
          </button>
        </div>
      </div>
    </div>
  );
};
