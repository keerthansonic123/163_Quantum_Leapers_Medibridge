import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Eye,
  MessageSquare,
  Package,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  Appointment,
  Language,
  MediBridgeState,
  OrderItemType,
  Patient,
} from '../types';
import { t } from '../i18n/translations';
import { getTodayDateStr } from '../data/seedData';
import {
  acknowledgeEscalation,
  advanceSupplyOrderStatus,
  createSupplyOrder,
  evaluateVitalThresholds,
  formatRelativeTime,
  getLatestVitals,
  getPatientMissedDoseCount,
} from '../utils/clinicalLogic';
import { fetchPatientSummary, PatientSummaryResponse } from '../utils/aiClient';
import { SparklineChart } from './SparklineChart';
import { AddonStoreState } from '../types/addons';
import { SendAlertModal } from './SendAlertModal';
import { DoctorSimplePreviewModal } from './DoctorSimplePreviewModal';
import { dispatchOrderUpdateAlert } from '../services/alertEventHelpers';
import { getUserLayoutMode } from '../utils/addonStorage';
import { DoctorFocusView } from './DoctorFocusView';

interface DoctorDashboardProps {
  language: Language;
  doctorId: string;
  state: MediBridgeState;
  onUpdateState: (updater: (prev: MediBridgeState) => MediBridgeState) => void;
  addonState?: AddonStoreState;
  onUpdateAddonState?: (updater: (prev: AddonStoreState) => AddonStoreState) => void;
  onOpenMessageLog?: () => void;
}

export const DoctorDashboard: React.FC<DoctorDashboardProps> = ({
  language,
  doctorId,
  state,
  onUpdateState,
  addonState,
  onUpdateAddonState,
  onOpenMessageLog,
}) => {
  const doctor = state.doctors.find((d) => d.id === doctorId) ?? state.doctors[0];
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const pid = new URLSearchParams(window.location.search).get('patient');
      if (pid && state.patients.some((p) => p.id === pid)) return pid;
    }
    return null;
  });
  const [activeCallAppt, setActiveCallAppt] = useState<Appointment | null>(null);
  const [timelineScope, setTimelineScope] = useState<'today' | 'week'>('today');
  const [alertTargetPatient, setAlertTargetPatient] = useState<Patient | null>(null);
  const [previewPatient, setPreviewPatient] = useState<Patient | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const pid = new URLSearchParams(window.location.search).get('patient');
      if (pid && state.patients.some((p) => p.id === pid)) {
        setSelectedPatientId(pid);
      }
    }
  }, [state.patients]);

  // AI summary state
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const [summaryDetails, setSummaryDetails] = useState<Record<string, PatientSummaryResponse>>({});

  // Provide Necessary Items form
  const [itemType, setItemType] = useState<OrderItemType>('medicine');
  const [itemName, setItemName] = useState('');
  const [itemInstructions, setItemInstructions] = useState('');
  const [orderNotice, setOrderNotice] = useState('');

  const todayStr = getTodayDateStr();

  const todaysAppointments = useMemo(
    () =>
      state.appointments.filter(
        (a) => a.date === todayStr && a.status !== 'cancelled'
      ),
    [state.appointments, todayStr]
  );

  const weekAppointments = useMemo(
    () => state.appointments.filter((a) => a.status !== 'cancelled'),
    [state.appointments]
  );

  const displayedAppointments = timelineScope === 'today' ? todaysAppointments : weekAppointments;

  const criticalPatients = useMemo(
    () =>
      state.patients
        .filter((p) => p.isCritical)
        .sort(
          (a, b) =>
            new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime()
        ),
    [state.patients]
  );

  const chronicPatients = useMemo(
    () => state.patients.filter((p) => p.chronicConditions.length > 0),
    [state.patients]
  );

  const unacknowledgedEscalations = useMemo(
    () => state.escalations.filter((e) => !e.acknowledged),
    [state.escalations]
  );

  const selectedPatient: Patient | undefined = useMemo(
    () => state.patients.find((p) => p.id === selectedPatientId),
    [state.patients, selectedPatientId]
  );

  const handleSummarise = async (patient: Patient) => {
    setSummaryLoading(true);
    setSummaryError('');
    try {
      const result = await fetchPatientSummary(patient, language);
      setSummaryDetails((prev) => ({ ...prev, [patient.id]: result }));
      onUpdateState((prev) => ({
        ...prev,
        patients: prev.patients.map((p) =>
          p.id === patient.id
            ? { ...p, aiClinicalSummary: result.summary, aiClinicalFlag: result.trendFlag }
            : p
        ),
      }));
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Unable to reach AI service.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleCreateOrder = (e: React.FormEvent, patientId: string) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    const targetPat = state.patients.find((p) => p.id === patientId);
    const createdName = itemName;
    onUpdateState((prev) =>
      createSupplyOrder(prev, {
        patientId,
        doctorId: doctor.id,
        itemType,
        itemName: createdName,
        instructions: itemInstructions || 'Follow physician guidance.',
      })
    );
    if (onUpdateAddonState && targetPat) {
      onUpdateAddonState((prevAddon) =>
        dispatchOrderUpdateAlert(prevAddon, targetPat, doctor, createdName, 'Requested')
      );
    }
    setItemName('');
    setItemInstructions('');
    setOrderNotice(t(language, 'orderCreatedMsg'));
    setTimeout(() => setOrderNotice(''), 4000);
  };

  const layoutMode = getUserLayoutMode(addonState, doctor.id);

  if (layoutMode === 'focus') {
    return (
      <>
        <DoctorFocusView
          language={language}
          doctor={doctor}
          state={state}
          addonState={addonState}
          selectedPatient={selectedPatient}
          onSelectPatient={(pid) => {
            setSelectedPatientId(pid);
            setSummaryError('');
            setOrderNotice('');
          }}
          onUpdateState={onUpdateState}
          onUpdateAddonState={onUpdateAddonState}
          onOpenMessageLog={onOpenMessageLog}
          onOpenSendAlert={(p) => setAlertTargetPatient(p)}
          onOpenPatientPreview={(p) => setPreviewPatient(p)}
          onStartVideoCall={(appt) => setActiveCallAppt(appt)}
          onSummarisePatient={handleSummarise}
          summaryLoading={summaryLoading}
          summaryError={summaryError}
          summaryDetails={summaryDetails}
          itemType={itemType}
          setItemType={setItemType}
          itemName={itemName}
          setItemName={setItemName}
          itemInstructions={itemInstructions}
          setItemInstructions={setItemInstructions}
          orderNotice={orderNotice}
          onCreateOrder={handleCreateOrder}
        />

        {activeCallAppt && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          >
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center gap-2.5 text-teal-700">
                <Video className="h-5 w-5" aria-hidden="true" />
                <h3 className="text-lg font-bold text-slate-900">{t(language, 'videoCallTitle')}</h3>
              </div>
              <p className="mt-2 text-sm text-slate-700">
                {state.patients.find((p) => p.id === activeCallAppt.patientId)?.name} ·{' '}
                <span className="font-mono-tabular">{activeCallAppt.slot}</span>
              </p>
              <div className="mt-4 rounded-xl bg-slate-900 p-6 text-center text-white">
                <CheckCircle2 className="mx-auto h-8 w-8 text-teal-400" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium">{activeCallAppt.reason}</p>
                <p className="mt-1 text-xs text-slate-300">{t(language, 'videoCallNote')}</p>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveCallAppt(null)}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {t(language, 'endCall')}
                </button>
              </div>
            </div>
          </div>
        )}

        {alertTargetPatient && addonState && onUpdateAddonState && (
          <SendAlertModal
            patient={alertTargetPatient}
            doctor={doctor}
            uiLanguage={language}
            addonState={addonState}
            onUpdateAddonState={onUpdateAddonState}
            onClose={() => setAlertTargetPatient(null)}
          />
        )}

        {previewPatient && addonState && onUpdateAddonState && (
          <DoctorSimplePreviewModal
            patient={previewPatient}
            language={language}
            customRanges={addonState.customRanges[previewPatient.id]}
            onSaveRanges={(pid, ranges) =>
              onUpdateAddonState((prev) => ({
                ...prev,
                customRanges: { ...prev.customRanges, [pid]: ranges },
              }))
            }
            onClose={() => setPreviewPatient(null)}
          />
        )}
      </>
    );
  }

  // Remote Patient Detail View
  if (selectedPatient) {
    const patientOrders = state.orders.filter((o) => o.patientId === selectedPatient.id);
    const aiDetail = summaryDetails[selectedPatient.id];
    const flagValue = aiDetail?.trendFlag ?? selectedPatient.aiClinicalFlag;
    const summaryText = aiDetail?.summary ?? selectedPatient.aiClinicalSummary;

    return (
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => {
            setSelectedPatientId(null);
            setSummaryError('');
            setOrderNotice('');
          }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t(language, 'backToOverview')}</span>
        </button>

        {/* Patient Header */}
        <section
          className={`mt-4 rounded-xl border p-5 sm:p-6 ${
            selectedPatient.isCritical
              ? 'border-red-200 bg-red-50'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900">{selectedPatient.name}</h1>
                {selectedPatient.isCritical ? (
                  <span className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    {t(language, 'riskCritical')}
                  </span>
                ) : (
                  <span className="text-xs font-medium text-slate-600">
                    {selectedPatient.riskLevel === 'moderate'
                      ? t(language, 'riskModerate')
                      : t(language, 'riskStable')}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-700">
                {selectedPatient.age} yrs · {selectedPatient.gender} · {selectedPatient.villageOrCity} ·{' '}
                <span className="uppercase">{selectedPatient.preferredChannel}</span>
                {selectedPatient.assignedChwId && ` · ASHA: ${state.villageHealthWorker.name}`}
              </p>
              <p className="mt-2 text-sm font-medium text-slate-900">{selectedPatient.diagnosis}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {addonState && onUpdateAddonState && (
                <>
                  <button
                    type="button"
                    onClick={() => setPreviewPatient(selectedPatient)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Eye className="h-4 w-4 text-teal-700" aria-hidden="true" />
                    <span>{t(language, 'patientSeesThisBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertTargetPatient(selectedPatient)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3.5 py-2.5 text-sm font-semibold text-teal-900 hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Bell className="h-4 w-4" aria-hidden="true" />
                    <span>{t(language, 'sendAlertBtn')}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={summaryLoading}
                onClick={() => handleSummarise(selectedPatient)}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>
                  {summaryLoading ? t(language, 'summarising') : t(language, 'summariseHistoryBtn')}
                </span>
              </button>
            </div>
          </div>

          {summaryError && (
            <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-white px-4 py-2.5 text-xs text-red-700">
              {summaryError}
            </div>
          )}

          {summaryText && (
            <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">{t(language, 'aiSummaryTitle')}</h2>
                {flagValue && (
                  <span
                    className={`text-xs font-semibold ${
                      flagValue === 'worsening'
                        ? 'text-red-700'
                        : flagValue === 'improving'
                        ? 'text-teal-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {flagValue === 'worsening'
                      ? t(language, 'trendWorsening')
                      : flagValue === 'improving'
                      ? t(language, 'trendImproving')
                      : t(language, 'trendStable')}
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{summaryText}</p>
              {aiDetail && (
                <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-700">Key Risks</p>
                    <ul className="mt-1 list-disc pl-4 text-xs text-slate-600 space-y-0.5">
                      {aiDetail.keyRisks.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-700">Suggested Actions</p>
                    <ul className="mt-1 list-disc pl-4 text-xs text-slate-600 space-y-0.5">
                      {aiDetail.nextActions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Vitals History + Check-ins + Meds + Records */}
          <div className="space-y-6 lg:col-span-7">
            {/* Vitals History */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">{t(language, 'vitalsHistory')}</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Time</th>
                      <th className="py-2 pr-3 font-medium">BP</th>
                      <th className="py-2 pr-3 font-medium">Sugar</th>
                      <th className="py-2 pr-3 font-medium">SpO2</th>
                      <th className="py-2 pr-3 font-medium">Temp</th>
                      <th className="py-2 font-medium">Alert</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono-tabular">
                    {[...selectedPatient.vitalsHistory].reverse().map((v) => {
                      const check = evaluateVitalThresholds(v);
                      return (
                        <tr key={v.id} className={check.crossed ? 'bg-red-50 text-red-900' : 'text-slate-700'}>
                          <td className="py-2.5 pr-3 whitespace-nowrap">{formatRelativeTime(v.timestamp)}</td>
                          <td className="py-2.5 pr-3">{v.systolicBP}/{v.diastolicBP}</td>
                          <td className="py-2.5 pr-3">{v.bloodSugar}</td>
                          <td className="py-2.5 pr-3">{v.spo2}%</td>
                          <td className="py-2.5 pr-3">{v.temperatureF}°F</td>
                          <td className="py-2.5 font-sans">
                            {check.crossed ? (
                              <span className="font-semibold text-red-700">{check.reasons.join(', ')}</span>
                            ) : (
                              <span className="text-slate-400">Normal</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Daily Check-Ins (App / WhatsApp / SMS) */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">{t(language, 'dailyCheckIns')}</h2>
              <div className="mt-3 divide-y divide-slate-100">
                {selectedPatient.checkIns.map((ci) => (
                  <div key={ci.id} className="py-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                        <MessageSquare className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                        <span className="uppercase">{ci.channel}</span>
                        <span>·</span>
                        <span>Mood: {ci.mood}</span>
                      </span>
                      <span className="font-mono-tabular">{formatRelativeTime(ci.timestamp)}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-800">{ci.symptoms}</p>
                    <p className="mt-1 text-xs font-mono-tabular text-slate-600">
                      BP {ci.systolicBP}/{ci.diastolicBP} · Sugar {ci.bloodSugar} mg/dL · Temp {ci.temperatureF}°F
                      {ci.flagged && <span className="ml-2 font-sans font-semibold text-red-700">Threshold Alert</span>}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Shared Health Records */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">{t(language, 'sharedRecords')}</h2>
              <div className="mt-3 space-y-2.5">
                {selectedPatient.records.filter((r) => r.sharedWithDoctor).length === 0 ? (
                  <p className="text-xs text-slate-500">No shared records available yet.</p>
                ) : (
                  selectedPatient.records
                    .filter((r) => r.sharedWithDoctor)
                    .map((rec) => (
                      <div key={rec.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="capitalize">{rec.category}</span>
                          <span className="font-mono-tabular">{rec.date}</span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-slate-900">{rec.title}</p>
                        <p className="mt-0.5 text-xs text-slate-600">{rec.summary}</p>
                      </div>
                    ))
                )}
              </div>
            </section>
          </div>

          {/* Right 5 cols: Medication Adherence + Provide Necessary Items */}
          <div className="space-y-6 lg:col-span-5">
            {/* Medication Adherence */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">{t(language, 'medAdherence')}</h2>
              <div className="mt-3 divide-y divide-slate-100">
                {selectedPatient.medications.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {m.name} <span className="text-xs text-slate-500">{m.dose}</span>
                      </p>
                      <p className="text-xs text-slate-500">{m.timingDetail}</p>
                    </div>
                    <div className="text-right text-xs font-mono-tabular">
                      {m.missedConsecutive >= 2 ? (
                        <span className="font-semibold text-red-700">
                          {m.missedConsecutive} missed
                        </span>
                      ) : m.takenToday ? (
                        <span className="font-medium text-teal-700">Taken ({m.streakDays}d)</span>
                      ) : (
                        <span className="text-slate-600">Pending</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Provide Necessary Items */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900">{t(language, 'provideItemsTitle')}</h2>
              <form onSubmit={(e) => handleCreateOrder(e, selectedPatient.id)} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="order-type" className="block text-xs font-medium text-slate-700">
                    {t(language, 'itemType')}
                  </label>
                  <select
                    id="order-type"
                    value={itemType}
                    onChange={(e) => setItemType(e.target.value as OrderItemType)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="medicine">{t(language, 'typeMedicine')}</option>
                    <option value="lab_test">{t(language, 'typeLabTest')}</option>
                    <option value="equipment">{t(language, 'typeEquipment')}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="order-name" className="block text-xs font-medium text-slate-700">
                    Item / Test / Medicine Name
                  </label>
                  <input
                    id="order-name"
                    type="text"
                    required
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder={t(language, 'itemNamePlaceholder')}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="order-instructions" className="block text-xs font-medium text-slate-700">
                    Instructions
                  </label>
                  <textarea
                    id="order-instructions"
                    rows={2}
                    value={itemInstructions}
                    onChange={(e) => setItemInstructions(e.target.value)}
                    placeholder={t(language, 'itemInstructionsPlaceholder')}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
                >
                  {t(language, 'submitOrder')}
                </button>

                {orderNotice && (
                  <p role="status" className="text-xs font-medium text-teal-700">
                    {orderNotice}
                  </p>
                )}
              </form>

              {patientOrders.length > 0 && (
                <div className="mt-5 border-t border-slate-200 pt-4 space-y-2.5">
                  {patientOrders.map((ord) => (
                    <div key={ord.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">{ord.itemName}</p>
                        <p className="text-[11px] text-slate-500">
                          {ord.status} · {formatRelativeTime(ord.createdAt)}
                        </p>
                      </div>
                      {ord.status !== 'Delivered' && (
                        <button
                          type="button"
                          onClick={() => onUpdateState((prev) => advanceSupplyOrderStatus(prev, ord.id))}
                          className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          {t(language, 'advanceStatus')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        {alertTargetPatient && addonState && onUpdateAddonState && (
          <SendAlertModal
            patient={alertTargetPatient}
            doctor={doctor}
            uiLanguage={language}
            addonState={addonState}
            onUpdateAddonState={onUpdateAddonState}
            onClose={() => setAlertTargetPatient(null)}
          />
        )}

        {previewPatient && addonState && onUpdateAddonState && (
          <DoctorSimplePreviewModal
            patient={previewPatient}
            language={language}
            customRanges={addonState.customRanges[previewPatient.id]}
            onSaveRanges={(pid, ranges) =>
              onUpdateAddonState((prev) => ({
                ...prev,
                customRanges: { ...prev.customRanges, [pid]: ranges },
              }))
            }
            onClose={() => setPreviewPatient(null)}
          />
        )}
      </main>
    );
  }

  // Main Doctor Overview
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Doctor Header & Today's KPI Overview */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <img
            src={doctor.photoUrl}
            alt={doctor.name}
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-xl object-cover border border-slate-200 bg-slate-100"
          />
          <div>
            <p className="text-xs font-medium text-teal-700">{t(language, 'doctorWelcome')}</p>
            <h1 className="text-xl font-bold text-slate-900">
              {doctor.name} · <span className="font-normal text-slate-600">{doctor.specialty}</span>
            </h1>
          </div>
        </div>
        <div className="text-xs text-slate-500">
          {doctor.hospital} · ASHA Link: <strong className="text-slate-700">{state.villageHealthWorker.name}</strong>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">{t(language, 'appointmentsToday')}</p>
          <p className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {todaysAppointments.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">{t(language, 'appointmentsThisWeek')}</p>
          <p className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {weekAppointments.length}
          </p>
        </div>
        <div
          className={`rounded-xl border p-4 ${
            criticalPatients.length > 0
              ? 'border-red-200 bg-red-50'
              : 'border-slate-200 bg-white'
          }`}
        >
          <p className={`text-xs ${criticalPatients.length > 0 ? 'text-red-800' : 'text-slate-500'}`}>
            {t(language, 'criticalCareCount')}
          </p>
          <p
            className={`mt-1 text-2xl font-bold font-mono-tabular ${
              criticalPatients.length > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {criticalPatients.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">{t(language, 'unacknowledgedAlerts')}</p>
          <p className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {unacknowledgedEscalations.length}
          </p>
        </div>
      </section>

      {/* Automatic Escalation Notifications */}
      {unacknowledgedEscalations.length > 0 && (
        <section
          aria-label="Automatic escalation alerts"
          className="rounded-xl border border-red-200 bg-red-50 p-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-red-900">
            <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden="true" />
            <span>{t(language, 'escalationBannerTitle')}</span>
          </div>
          <div className="mt-3 space-y-2">
            {unacknowledgedEscalations.map((esc) => (
              <div
                key={esc.id}
                className="flex flex-col gap-2 rounded-lg border border-red-200 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-xs">
                  <span className="font-semibold text-red-800">{esc.patientName}</span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="text-slate-800">{esc.reason}</span>
                  <span className="ml-2 font-mono-tabular text-slate-500">
                    ({formatRelativeTime(esc.timestamp)})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedPatientId(esc.patientId)}
                    className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-800 hover:bg-red-100"
                  >
                    {t(language, 'openPatientFile')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateState((prev) => acknowledgeEscalation(prev, esc.id))}
                    className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {t(language, 'acknowledge')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Critical Care Panel (Pinned at Top, emergency red strictly for critical rows) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">{t(language, 'criticalCarePanel')}</h2>
            <p className="text-xs text-slate-500">{t(language, 'criticalCareHint')}</p>
          </div>
        </div>

        {criticalPatients.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">{t(language, 'noCriticalPatients')}</p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {criticalPatients.map((p) => {
              const latest = getLatestVitals(p);
              return (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-red-950">{p.name}</span>
                      <span className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                        {t(language, 'riskCritical')}
                      </span>
                      <span className="text-xs font-mono-tabular text-red-800">
                        {t(language, 'lastUpdated')} {formatRelativeTime(p.lastUpdatedAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-red-900">
                      {p.age}y · {p.villageOrCity} · {p.diagnosis}
                    </p>
                    {latest && (
                      <p className="mt-1.5 text-xs font-mono-tabular font-medium text-red-950">
                        BP {latest.systolicBP}/{latest.diastolicBP} mmHg · Sugar {latest.bloodSugar} mg/dL · SpO2 {latest.spo2}% · Temp {latest.temperatureF}°F
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {addonState && onUpdateAddonState && (
                      <button
                        type="button"
                        onClick={() => setAlertTargetPatient(p)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-900 hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t(language, 'sendAlertBtn')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedPatientId(p.id)}
                      className="inline-flex items-center justify-center rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      {t(language, 'openPatientFile')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Main Split: Today's Timeline + Orders | Chronic Disease Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Appointments Timeline */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                {t(language, 'todaysTimeline')}
              </h2>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTimelineScope('today')}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  timelineScope === 'today' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {t(language, 'todayLabel')}
              </button>
              <button
                type="button"
                onClick={() => setTimelineScope('week')}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  timelineScope === 'week' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {t(language, 'weekLabel')}
              </button>
            </div>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {displayedAppointments.map((appt) => {
              const pat = state.patients.find((p) => p.id === appt.patientId);
              const doc = state.doctors.find((d) => d.id === appt.doctorId);
              return (
                <div key={appt.id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono-tabular text-slate-500">
                        {appt.date} · {appt.slot} · <span className="capitalize">{appt.status}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => pat && setSelectedPatientId(pat.id)}
                        className="mt-0.5 text-sm font-semibold text-slate-900 hover:text-teal-700 text-left"
                      >
                        {pat?.name ?? 'Patient'}
                      </button>
                      <p className="text-xs text-slate-600">{appt.reason}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{doc?.name}</p>
                    </div>
                    {appt.status === 'scheduled' && (
                      <button
                        type="button"
                        onClick={() => setActiveCallAppt(appt)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100 whitespace-nowrap shrink-0"
                      >
                        <Video className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t(language, 'joinVideoCall')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Supplies & Orders Summary */}
          <div className="mt-6 border-t border-slate-200 pt-4">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900">Recent Supply &amp; Lab Orders</h3>
            </div>
            <div className="mt-3 space-y-2">
              {state.orders.slice(0, 5).map((ord) => {
                const pat = state.patients.find((p) => p.id === ord.patientId);
                return (
                  <div key={ord.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{ord.itemName}</p>
                      <p className="truncate text-slate-500">
                        {pat?.name} · {ord.status}
                      </p>
                    </div>
                    {ord.status !== 'Delivered' && (
                      <button
                        type="button"
                        onClick={() => onUpdateState((prev) => advanceSupplyOrderStatus(prev, ord.id))}
                        className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        {t(language, 'advanceStatus')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Chronic Disease Panel */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t(language, 'chronicDiseasePanel')}
              </h2>
              <p className="text-xs text-slate-500">{t(language, 'chronicSubtitle')}</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {chronicPatients.map((p) => {
              const missedCount = getPatientMissedDoseCount(p);
              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-300 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">
                          {p.age}y · {p.villageOrCity}
                        </p>
                      </div>
                      <span className="text-xs font-mono-tabular text-slate-600">
                        {t(language, 'missedMeds')}:{' '}
                        <strong className={missedCount > 0 ? 'text-amber-700' : 'text-slate-900'}>
                          {missedCount}
                        </strong>
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-700">
                      {p.chronicConditions.join(' · ')}
                    </p>
                    <div className="mt-3">
                      <SparklineChart vitals={p.vitalsHistory} />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedPatientId(p.id)}
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors"
                  >
                    <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t(language, 'openPatientFile')}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Video Consultation Placeholder Modal */}
      {activeCallAppt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center gap-2.5 text-teal-700">
              <Video className="h-5 w-5" aria-hidden="true" />
              <h3 className="text-lg font-bold text-slate-900">{t(language, 'videoCallTitle')}</h3>
            </div>
            <p className="mt-2 text-sm text-slate-700">
              {state.patients.find((p) => p.id === activeCallAppt.patientId)?.name} ·{' '}
              <span className="font-mono-tabular">{activeCallAppt.slot}</span>
            </p>
            <div className="mt-4 rounded-xl bg-slate-900 p-6 text-center text-white">
              <CheckCircle2 className="mx-auto h-8 w-8 text-teal-400" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium">{activeCallAppt.reason}</p>
              <p className="mt-1 text-xs text-slate-300">{t(language, 'videoCallNote')}</p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveCallAppt(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {t(language, 'endCall')}
              </button>
            </div>
          </div>
        </div>
      )}

      {alertTargetPatient && addonState && onUpdateAddonState && (
        <SendAlertModal
          patient={alertTargetPatient}
          doctor={doctor}
          uiLanguage={language}
          addonState={addonState}
          onUpdateAddonState={onUpdateAddonState}
          onClose={() => setAlertTargetPatient(null)}
        />
      )}
    </main>
  );
};
