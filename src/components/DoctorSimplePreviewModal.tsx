import React, { useState } from 'react';
import { Sliders, X } from 'lucide-react';
import { Language, Patient } from '../types';
import { HealthParamKey, PatientRangeOverride } from '../types/addons';
import { t } from '../i18n/translations';
import { REFERENCE_RANGES } from '../utils/referenceRanges';
import { SimpleHealthView } from './SimpleHealthView';

interface DoctorSimplePreviewModalProps {
  patient: Patient;
  language: Language;
  customRanges?: Partial<Record<HealthParamKey, PatientRangeOverride>>;
  onSaveRanges: (
    patientId: string,
    ranges: Partial<Record<HealthParamKey, PatientRangeOverride>>
  ) => void;
  onClose: () => void;
}

const EDITABLE_KEYS: HealthParamKey[] = [
  'systolicBP',
  'fastingSugar',
  'hba1c',
  'spo2',
  'temperatureF',
  'heartRate',
  'creatinine',
  'hemoglobin',
];

export const DoctorSimplePreviewModal: React.FC<DoctorSimplePreviewModalProps> = ({
  patient,
  language,
  customRanges,
  onSaveRanges,
  onClose,
}) => {
  const [tab, setTab] = useState<'preview' | 'ranges'>('preview');
  const [draftRanges, setDraftRanges] = useState<
    Partial<Record<HealthParamKey, PatientRangeOverride>>
  >(() => customRanges ?? {});
  const [savedNotice, setSavedNotice] = useState(false);

  const handleFieldChange = (
    key: HealthParamKey,
    field: keyof PatientRangeOverride,
    rawVal: string
  ) => {
    const num = parseFloat(rawVal);
    if (Number.isNaN(num)) return;
    const base = REFERENCE_RANGES[key];
    const current = draftRanges[key] ?? {
      normalMin: base.normalMin,
      normalMax: base.normalMax,
      amberLowMin: base.amberLowMin,
      amberHighMax: base.amberHighMax,
    };
    setDraftRanges((prev) => ({
      ...prev,
      [key]: {
        ...current,
        [field]: num,
      },
    }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(language, 'patientPreviewTitle')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t(language, 'patientPreviewTitle')} · {patient.name}
            </h2>
            <p className="text-sm text-slate-600">
              Previewing Simple View in {language.toUpperCase()} or customize reference thresholds for this patient.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 p-1 text-sm">
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`rounded-md px-3 py-1.5 font-semibold ${
                  tab === 'preview' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {t(language, 'patientSeesThisBtn')}
              </button>
              <button
                type="button"
                onClick={() => setTab('ranges')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold ${
                  tab === 'ranges' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t(language, 'editRangesBtn')}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t(language, 'closeLabel')}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'preview' ? (
            <SimpleHealthView
              patient={patient}
              language={language}
              customRanges={draftRanges}
            />
          ) : (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-base text-slate-700">
                  Adjust green (normal) and amber (borderline) cutoffs for {patient.name}. Values outside amber trigger red status automatically.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDraftRanges({});
                    onSaveRanges(patient.id, {});
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t(language, 'resetRangesBtn')}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-2 pr-3 font-semibold">Parameter</th>
                      <th className="py-2 pr-3 font-semibold">Normal Min</th>
                      <th className="py-2 pr-3 font-semibold">Normal Max</th>
                      <th className="py-2 pr-3 font-semibold">Amber Low Min</th>
                      <th className="py-2 font-semibold">Amber High Max</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {EDITABLE_KEYS.map((key) => {
                      const base = REFERENCE_RANGES[key];
                      const cur = draftRanges[key] ?? {
                        normalMin: base.normalMin,
                        normalMax: base.normalMax,
                        amberLowMin: base.amberLowMin ?? base.normalMin,
                        amberHighMax: base.amberHighMax,
                      };
                      return (
                        <tr key={key}>
                          <td className="py-3 pr-3 font-medium text-slate-900">
                            {base.medicalName} ({base.unit})
                          </td>
                          <td className="py-3 pr-3">
                            <input
                              type="number"
                              step="0.1"
                              aria-label={`${base.medicalName} Normal Min`}
                              value={cur.normalMin}
                              onChange={(e) => handleFieldChange(key, 'normalMin', e.target.value)}
                              className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular"
                            />
                          </td>
                          <td className="py-3 pr-3">
                            <input
                              type="number"
                              step="0.1"
                              aria-label={`${base.medicalName} Normal Max`}
                              value={cur.normalMax}
                              onChange={(e) => handleFieldChange(key, 'normalMax', e.target.value)}
                              className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular"
                            />
                          </td>
                          <td className="py-3 pr-3">
                            <input
                              type="number"
                              step="0.1"
                              aria-label={`${base.medicalName} Amber Low Min`}
                              value={cur.amberLowMin ?? cur.normalMin}
                              onChange={(e) => handleFieldChange(key, 'amberLowMin', e.target.value)}
                              className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular"
                            />
                          </td>
                          <td className="py-3">
                            <input
                              type="number"
                              step="0.1"
                              aria-label={`${base.medicalName} Amber High Max`}
                              value={cur.amberHighMax}
                              onChange={(e) => handleFieldChange(key, 'amberHighMax', e.target.value)}
                              className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onSaveRanges(patient.id, draftRanges);
                    setSavedNotice(true);
                    setTimeout(() => setSavedNotice(false), 3000);
                  }}
                  className="rounded-xl bg-teal-700 px-5 py-2.5 text-base font-semibold text-white hover:bg-teal-800"
                >
                  {t(language, 'saveRangesBtn')}
                </button>
                {savedNotice && (
                  <span role="status" className="text-base font-medium text-teal-800">
                    {t(language, 'preferencesSavedMsg')}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
