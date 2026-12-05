import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileText,
  Maximize2,
  MessageSquare,
  Package,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  Appointment,
  Doctor,
  Language,
  MediBridgeState,
  OrderItemType,
  Patient,
} from '../types';
import { AddonStoreState } from '../types/addons';
import { t } from '../i18n/translations';
import { getTodayDateStr } from '../data/seedData';
import {
  acknowledgeEscalation,
  advanceSupplyOrderStatus,
  evaluateVitalThresholds,
  formatRelativeTime,
  getLatestVitals,
  getPatientMissedDoseCount,
} from '../utils/clinicalLogic';
import { PatientSummaryResponse } from '../utils/aiClient';
import { isCardExpanded, toggleUserCardExpanded } from '../utils/addonStorage';
import { CollapsibleCard } from './CollapsibleCard';
import { DashboardSkeleton } from './DashboardSkeleton';
import { FullChartModal } from './FullChartModal';
import { SparklineChart } from './SparklineChart';

export type DoctorFocusHomeTab =
  | 'overview'
  | 'needs_attention'
  | 'appointments'
  | 'chronic'
  | 'trends'
  | 'orders'
  | 'records';

export type DoctorDetailTab =
  | 'overview'
  | 'vitals'
  | 'medications'
  | 'checkins'
  | 'records'
  | 'orders';

interface DoctorFocusViewProps {
  language: Language;
  doctor: Doctor;
  state: MediBridgeState;
  addonState?: AddonStoreState;
  selectedPatient: Patient | undefined;
  onSelectPatient: (patientId: string | null) => void;
  onUpdateState: (updater: (prev: MediBridgeState) => MediBridgeState) => void;
  onUpdateAddonState?: (updater: (prev: AddonStoreState) => AddonStoreState) => void;
  onOpenMessageLog?: () => void;
  onOpenSendAlert: (patient: Patient) => void;
  onOpenPatientPreview: (patient: Patient) => void;
  onStartVideoCall: (appt: Appointment) => void;
  onSummarisePatient: (patient: Patient) => void;
  summaryLoading: boolean;
  summaryError: string;
  summaryDetails: Record<string, PatientSummaryResponse>;
  itemType: OrderItemType;
  setItemType: (val: OrderItemType) => void;
  itemName: string;
  setItemName: (val: string) => void;
  itemInstructions: string;
  setItemInstructions: (val: string) => void;
  orderNotice: string;
  onCreateOrder: (e: React.FormEvent, patientId: string) => void;
}

export const DoctorFocusView: React.FC<DoctorFocusViewProps> = ({
  language,
  doctor,
  state,
  addonState,
  selectedPatient,
  onSelectPatient,
  onUpdateState,
  onUpdateAddonState,
  onOpenMessageLog,
  onOpenSendAlert,
  onOpenPatientPreview,
  onStartVideoCall,
  onSummarisePatient,
  summaryLoading,
  summaryError,
  summaryDetails,
  itemType,
  setItemType,
  itemName,
  setItemName,
  itemInstructions,
  setItemInstructions,
  orderNotice,
  onCreateOrder,
}) => {
  const [homeTab, setHomeTab] = useState<DoctorFocusHomeTab>('overview');
  const [detailTab, setDetailTab] = useState<DoctorDetailTab>('overview');
  const [apptScope, setApptScope] = useState<'today' | 'week'>('today');
  const [isSwitching, setIsSwitching] = useState(false);
  const [chartModalPatient, setChartModalPatient] = useState<Patient | null>(null);

  const todayStr = getTodayDateStr();

  const triggerTabSwitch = (cb: () => void) => {
    setIsSwitching(true);
    cb();
    setTimeout(() => setIsSwitching(false), 140);
  };

  const cardOpen = (cardId: string, defaultOpen: boolean = true) =>
    isCardExpanded(addonState, doctor.id, cardId, defaultOpen);

  const handleToggleCard = (cardId: string, defaultOpen: boolean = true) => {
    onUpdateAddonState?.((prev) => toggleUserCardExpanded(prev, doctor.id, cardId, defaultOpen));
  };

  const todaysAppointments = useMemo(
    () =>
      state.appointments.filter((a) => a.date === todayStr && a.status !== 'cancelled'),
    [state.appointments, todayStr]
  );

  const weekAppointments = useMemo(
    () => state.appointments.filter((a) => a.status !== 'cancelled'),
    [state.appointments]
  );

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

  const missedDosesTodayCount = useMemo(
    () =>
      state.patients.reduce(
        (sum, p) => sum + p.medications.filter((m) => m.missedToday).length,
        0
      ),
    [state.patients]
  );

  const unacknowledgedEscalations = useMemo(
    () => state.escalations.filter((e) => !e.acknowledged),
    [state.escalations]
  );

  const unreadMsgCount = useMemo(
    () =>
      addonState?.alertLogs.filter(
        (l) => !l.acknowledged && (l.recipientId === doctor.id || l.status === 'Queued')
      ).length ?? 0,
    [addonState, doctor.id]
  );

  const prioritizedAttentionList = useMemo(() => {
    type AttentionRow = {
      key: string;
      patient: Patient;
      reason: string;
      timestamp: string;
      severity: 'critical' | 'warning' | 'stable';
      escalationId?: string;
    };

    const rows: AttentionRow[] = [];
    const addedPatientIds = new Set<string>();

    // 1. Unacknowledged escalations first (Critical)
    for (const esc of unacknowledgedEscalations) {
      const pat = state.patients.find((p) => p.id === esc.patientId);
      if (!pat) continue;
      rows.push({
        key: `esc-${esc.id}`,
        patient: pat,
        reason: esc.reason,
        timestamp: esc.timestamp,
        severity: 'critical',
        escalationId: esc.id,
      });
      addedPatientIds.add(pat.id);
    }

    // 2. Remaining critical patients
    for (const pat of criticalPatients) {
      if (addedPatientIds.has(pat.id)) continue;
      const latest = getLatestVitals(pat);
      const check = latest ? evaluateVitalThresholds(latest) : { crossed: false, reasons: [] };
      rows.push({
        key: `crit-${pat.id}`,
        patient: pat,
        reason: check.reasons[0] || pat.diagnosis,
        timestamp: pat.lastUpdatedAt,
        severity: 'critical',
      });
      addedPatientIds.add(pat.id);
    }

    // 3. Moderate / missed doses patients
    for (const pat of state.patients) {
      if (addedPatientIds.has(pat.id)) continue;
      const missed = getPatientMissedDoseCount(pat);
      if (pat.riskLevel === 'moderate' || missed > 0) {
        rows.push({
          key: `warn-${pat.id}`,
          patient: pat,
          reason: missed > 0 ? `${missed} ${t(language, 'missedMeds')}` : pat.diagnosis,
          timestamp: pat.lastUpdatedAt,
          severity: 'warning',
        });
        addedPatientIds.add(pat.id);
      }
    }

    return rows;
  }, [unacknowledgedEscalations, criticalPatients, state.patients, language]);

  const handleTabKeyDown = <T extends string>(
    e: React.KeyboardEvent,
    tabs: T[],
    current: T,
    onSelect: (tab: T) => void
  ) => {
    const idx = tabs.indexOf(current);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = tabs[(idx + 1) % tabs.length];
      onSelect(next);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
      onSelect(prev);
    }
  };

  // =========================================================================
  // PATIENT DETAIL VIEW (FOCUS MODE)
  // =========================================================================
  if (selectedPatient) {
    const patientOrders = state.orders.filter((o) => o.patientId === selectedPatient.id);
    const latest = getLatestVitals(selectedPatient);
    const aiDetail = summaryDetails[selectedPatient.id];
    const flagValue = aiDetail?.trendFlag ?? selectedPatient.aiClinicalFlag;
    const summaryText = aiDetail?.summary ?? selectedPatient.aiClinicalSummary;

    const detailTabs: Array<{ id: DoctorDetailTab; label: string }> = [
      { id: 'overview', label: t(language, 'tabOverview') },
      { id: 'vitals', label: t(language, 'tabVitalsTrends') },
      { id: 'medications', label: t(language, 'tabMedications') },
      { id: 'checkins', label: t(language, 'tabCheckIns') },
      { id: 'records', label: t(language, 'tabRecords') },
      { id: 'orders', label: t(language, 'tabOrders') },
    ];

    return (
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-6 text-base">
        <button
          type="button"
          onClick={() => {
            onSelectPatient(null);
            setDetailTab('overview');
          }}
          className="inline-flex min-h-[40px] items-center gap-2 text-base font-semibold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t(language, 'backToOverview')}</span>
        </button>

        {/* Summary Header */}
        <section
          className={`rounded-2xl border p-5 sm:p-6 ${
            selectedPatient.isCritical
              ? 'border-red-200 bg-red-50'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900">{selectedPatient.name}</h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-semibold ${
                    selectedPatient.isCritical
                      ? 'bg-red-600 text-white'
                      : selectedPatient.riskLevel === 'moderate'
                      ? 'bg-amber-100 text-amber-950 border border-amber-300'
                      : 'bg-emerald-100 text-emerald-950 border border-emerald-300'
                  }`}
                >
                  {selectedPatient.isCritical
                    ? t(language, 'riskCritical')
                    : selectedPatient.riskLevel === 'moderate'
                    ? t(language, 'riskModerate')
                    : t(language, 'riskStable')}
                </span>
              </div>
              <p className="mt-1 text-base text-slate-700">
                {selectedPatient.age} yrs · {selectedPatient.villageOrCity} · {selectedPatient.diagnosis}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {addonState && onUpdateAddonState && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenPatientPreview(selectedPatient)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Eye className="h-4 w-4 text-teal-700" aria-hidden="true" />
                    <span>{t(language, 'patientSeesThisBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSendAlert(selectedPatient)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-teal-700 bg-teal-50 px-3.5 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100"
                  >
                    <Bell className="h-4 w-4" aria-hidden="true" />
                    <span>{t(language, 'sendAlertBtn')}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={summaryLoading}
                onClick={() => onSummarisePatient(selectedPatient)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>
                  {summaryLoading ? t(language, 'summarising') : t(language, 'summariseHistoryBtn')}
                </span>
              </button>
            </div>
          </div>

          {summaryError && (
            <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-red-700">
              {summaryError}
            </div>
          )}

          {summaryText && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">{t(language, 'aiSummaryTitle')}</h2>
                {flagValue && (
                  <span
                    className={`text-sm font-semibold ${
                      flagValue === 'worsening'
                        ? 'text-red-700'
                        : flagValue === 'improving'
                        ? 'text-emerald-700'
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
              <p className="mt-2 text-base leading-relaxed text-slate-700">{summaryText}</p>
            </div>
          )}
        </section>

        {/* Latest Values Strip (Single-number clinical readouts, click to open Full Chart) */}
        {latest && (
          <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: 'Blood Pressure', val: `${latest.systolicBP}/${latest.diastolicBP} mmHg`, warn: latest.systolicBP >= 160 },
              { label: 'Blood Sugar', val: `${latest.bloodSugar} mg/dL`, warn: latest.bloodSugar >= 220 },
              { label: 'SpO2', val: `${latest.spo2}%`, warn: latest.spo2 < 93 },
              { label: 'Temperature', val: `${latest.temperatureF}°F`, warn: latest.temperatureF >= 100.4 },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setChartModalPatient(selectedPatient)}
                className={`rounded-2xl border p-4 text-left transition-colors hover:border-teal-700 ${
                  item.warn ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-white'
                }`}
              >
                <p className="text-sm font-medium text-slate-600">{item.label}</p>
                <p className={`mt-1 text-xl font-bold font-mono-tabular ${item.warn ? 'text-red-800' : 'text-slate-900'}`}>
                  {item.val}
                </p>
              </button>
            ))}
          </section>
        )}

        {/* Patient Detail Tabs (Keyboard navigable) */}
        <div
          role="tablist"
          aria-label="Patient detail sections"
          className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5"
        >
          {detailTabs.map((tab) => {
            const active = detailTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => triggerTabSwitch(() => setDetailTab(tab.id))}
                onKeyDown={(e) =>
                  handleTabKeyDown(
                    e,
                    detailTabs.map((x) => x.id),
                    detailTab,
                    (next) => triggerTabSwitch(() => setDetailTab(next))
                  )
                }
                className={`min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold transition-colors ${
                  active ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active Tab Content (Only the active tab renders its content & charts) */}
        {isSwitching ? (
          <DashboardSkeleton blocks={2} />
        ) : (
          <>
            {detailTab === 'overview' && (
              <div className="space-y-5">
                <CollapsibleCard
                  title={t(language, 'tabVitalsTrends')}
                  subtitle={t(language, 'openFullChartHint')}
                  isOpen={cardOpen(`doc_pat_overview_chart_${selectedPatient.id}`)}
                  onToggle={() => handleToggleCard(`doc_pat_overview_chart_${selectedPatient.id}`)}
                >
                  <button
                    type="button"
                    onClick={() => setChartModalPatient(selectedPatient)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-teal-700 transition-colors"
                  >
                    <SparklineChart vitals={selectedPatient.vitalsHistory} height={72} />
                  </button>
                </CollapsibleCard>

                <CollapsibleCard
                  title={t(language, 'dailyCheckIns')}
                  isOpen={cardOpen(`doc_pat_overview_ci_${selectedPatient.id}`)}
                  onToggle={() => handleToggleCard(`doc_pat_overview_ci_${selectedPatient.id}`)}
                >
                  {selectedPatient.checkIns.slice(0, 2).map((ci) => (
                    <div key={ci.id} className="border-b border-slate-100 py-3 last:border-b-0">
                      <div className="flex justify-between text-sm text-slate-600">
                        <span className="uppercase font-semibold">{ci.channel}</span>
                        <span className="font-mono-tabular">{formatRelativeTime(ci.timestamp)}</span>
                      </div>
                      <p className="mt-1 text-base text-slate-900">{ci.symptoms}</p>
                    </div>
                  ))}
                </CollapsibleCard>
              </div>
            )}

            {detailTab === 'vitals' && (
              <div className="space-y-5">
                <CollapsibleCard
                  title={t(language, 'vitalsHistory')}
                  subtitle={t(language, 'openFullChartHint')}
                  headerActions={
                    <button
                      type="button"
                      onClick={() => setChartModalPatient(selectedPatient)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <Maximize2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
                      <span>{t(language, 'fullTrendChartTitle')}</span>
                    </button>
                  }
                  isOpen={cardOpen(`doc_pat_vitals_chart_${selectedPatient.id}`)}
                  onToggle={() => handleToggleCard(`doc_pat_vitals_chart_${selectedPatient.id}`)}
                >
                  <button
                    type="button"
                    onClick={() => setChartModalPatient(selectedPatient)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-teal-700"
                  >
                    <SparklineChart vitals={selectedPatient.vitalsHistory} height={84} />
                  </button>

                  <div className="mt-5 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-600">
                          <th className="py-2 pr-3 font-semibold">Time</th>
                          <th className="py-2 pr-3 font-semibold">BP</th>
                          <th className="py-2 pr-3 font-semibold">Sugar</th>
                          <th className="py-2 pr-3 font-semibold">SpO2</th>
                          <th className="py-2 pr-3 font-semibold">Temp</th>
                          <th className="py-2 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono-tabular">
                        {[...selectedPatient.vitalsHistory].reverse().map((v) => {
                          const check = evaluateVitalThresholds(v);
                          return (
                            <tr key={v.id} className={check.crossed ? 'bg-red-50 text-red-900' : 'text-slate-800'}>
                              <td className="py-2.5 pr-3 whitespace-nowrap">{formatRelativeTime(v.timestamp)}</td>
                              <td className="py-2.5 pr-3">{v.systolicBP}/{v.diastolicBP}</td>
                              <td className="py-2.5 pr-3">{v.bloodSugar}</td>
                              <td className="py-2.5 pr-3">{v.spo2}%</td>
                              <td className="py-2.5 pr-3">{v.temperatureF}°F</td>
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
                </CollapsibleCard>
              </div>
            )}

            {detailTab === 'medications' && (
              <CollapsibleCard
                title={t(language, 'medAdherence')}
                isOpen={cardOpen(`doc_pat_meds_${selectedPatient.id}`)}
                onToggle={() => handleToggleCard(`doc_pat_meds_${selectedPatient.id}`)}
              >
                <div className="divide-y divide-slate-100">
                  {selectedPatient.medications.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-base font-semibold text-slate-900">
                          {m.name} <span className="text-sm font-normal text-slate-600">{m.dose}</span>
                        </p>
                        <p className="text-sm text-slate-600">{m.timingDetail}</p>
                      </div>
                      <div className="text-right text-sm font-mono-tabular font-semibold">
                        {m.missedConsecutive >= 2 ? (
                          <span className="text-red-700">{m.missedConsecutive} missed</span>
                        ) : m.takenToday ? (
                          <span className="text-emerald-700">Taken ({m.streakDays}d)</span>
                        ) : (
                          <span className="text-amber-700">Pending</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CollapsibleCard>
            )}

            {detailTab === 'checkins' && (
              <CollapsibleCard
                title={t(language, 'dailyCheckIns')}
                isOpen={cardOpen(`doc_pat_ci_${selectedPatient.id}`)}
                onToggle={() => handleToggleCard(`doc_pat_ci_${selectedPatient.id}`)}
              >
                <div className="divide-y divide-slate-100">
                  {selectedPatient.checkIns.map((ci) => (
                    <div key={ci.id} className="py-3">
                      <div className="flex items-center justify-between gap-2 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                          <MessageSquare className="h-4 w-4 text-teal-700" aria-hidden="true" />
                          <span className="uppercase">{ci.channel}</span> · Mood: {ci.mood}
                        </span>
                        <span className="font-mono-tabular">{formatRelativeTime(ci.timestamp)}</span>
                      </div>
                      <p className="mt-1 text-base text-slate-900">{ci.symptoms}</p>
                      <p className="mt-1 text-sm font-mono-tabular text-slate-600">
                        BP {ci.systolicBP}/{ci.diastolicBP} · Sugar {ci.bloodSugar} mg/dL · Temp {ci.temperatureF}°F
                        {ci.flagged && <span className="ml-2 font-sans font-semibold text-red-700">Threshold Alert</span>}
                      </p>
                    </div>
                  ))}
                </div>
              </CollapsibleCard>
            )}

            {detailTab === 'records' && (
              <CollapsibleCard
                title={t(language, 'sharedRecords')}
                isOpen={cardOpen(`doc_pat_records_${selectedPatient.id}`)}
                onToggle={() => handleToggleCard(`doc_pat_records_${selectedPatient.id}`)}
              >
                <div className="space-y-3">
                  {selectedPatient.records.filter((r) => r.sharedWithDoctor).length === 0 ? (
                    <p className="text-base text-slate-500">No shared records available yet.</p>
                  ) : (
                    selectedPatient.records
                      .filter((r) => r.sharedWithDoctor)
                      .map((rec) => (
                        <div key={rec.id} className="rounded-xl border border-slate-200 p-4">
                          <div className="flex items-center justify-between text-sm text-slate-500">
                            <span className="capitalize">{rec.category}</span>
                            <span className="font-mono-tabular">{rec.date}</span>
                          </div>
                          <p className="mt-1 text-base font-semibold text-slate-900">{rec.title}</p>
                          <p className="mt-0.5 text-sm text-slate-700">{rec.summary}</p>
                        </div>
                      ))
                  )}
                </div>
              </CollapsibleCard>
            )}

            {detailTab === 'orders' && (
              <CollapsibleCard
                title={t(language, 'provideItemsTitle')}
                isOpen={cardOpen(`doc_pat_orders_${selectedPatient.id}`)}
                onToggle={() => handleToggleCard(`doc_pat_orders_${selectedPatient.id}`)}
              >
                <form onSubmit={(e) => onCreateOrder(e, selectedPatient.id)} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="focus-order-type" className="block text-sm font-semibold text-slate-700">
                        {t(language, 'itemType')}
                      </label>
                      <select
                        id="focus-order-type"
                        value={itemType}
                        onChange={(e) => setItemType(e.target.value as OrderItemType)}
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900"
                      >
                        <option value="medicine">{t(language, 'typeMedicine')}</option>
                        <option value="lab_test">{t(language, 'typeLabTest')}</option>
                        <option value="equipment">{t(language, 'typeEquipment')}</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="focus-order-name" className="block text-sm font-semibold text-slate-700">
                        Item / Test / Medicine Name
                      </label>
                      <input
                        id="focus-order-name"
                        type="text"
                        required
                        value={itemName}
                        onChange={(e) => setItemName(e.target.value)}
                        placeholder={t(language, 'itemNamePlaceholder')}
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="focus-order-inst" className="block text-sm font-semibold text-slate-700">
                      Instructions
                    </label>
                    <textarea
                      id="focus-order-inst"
                      rows={2}
                      value={itemInstructions}
                      onChange={(e) => setItemInstructions(e.target.value)}
                      placeholder={t(language, 'itemInstructionsPlaceholder')}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-xl bg-teal-700 px-5 py-2.5 text-base font-semibold text-white hover:bg-teal-800"
                  >
                    {t(language, 'submitOrder')}
                  </button>
                  {orderNotice && (
                    <p role="status" className="text-sm font-semibold text-teal-700">
                      {orderNotice}
                    </p>
                  )}
                </form>

                {patientOrders.length > 0 && (
                  <div className="mt-5 space-y-2.5 border-t border-slate-200 pt-4">
                    {patientOrders.map((ord) => (
                      <div key={ord.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5">
                        <div>
                          <p className="text-base font-semibold text-slate-900">{ord.itemName}</p>
                          <p className="text-sm text-slate-600">
                            {ord.status} · {formatRelativeTime(ord.createdAt)}
                          </p>
                        </div>
                        {ord.status !== 'Delivered' && (
                          <button
                            type="button"
                            onClick={() => onUpdateState((prev) => advanceSupplyOrderStatus(prev, ord.id))}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {t(language, 'advanceStatus')}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CollapsibleCard>
            )}
          </>
        )}

        {chartModalPatient && (
          <FullChartModal
            patientName={chartModalPatient.name}
            vitals={chartModalPatient.vitalsHistory}
            language={language}
            onClose={() => setChartModalPatient(null)}
          />
        )}
      </main>
    );
  }

  // =========================================================================
  // DOCTOR HOME OVERVIEW & SUB-TABS (FOCUS MODE)
  // =========================================================================
  const homeTabs: Array<{ id: DoctorFocusHomeTab; label: string }> = [
    { id: 'overview', label: t(language, 'tabOverview') },
    { id: 'needs_attention', label: t(language, 'tabNeedsAttention') },
    { id: 'appointments', label: t(language, 'tabAppointments') },
    { id: 'chronic', label: t(language, 'tabChronicPatients') },
    { id: 'trends', label: t(language, 'tabTrendsCharts') },
    { id: 'orders', label: t(language, 'tabOrdersSupplies') },
    { id: 'records', label: t(language, 'tabRecords') },
  ];

  const displayedAppts = apptScope === 'today' ? todaysAppointments : weekAppointments;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-6 text-base">
      {/* Block 1: Calm Compact Doctor Header */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <img
            src={doctor.photoUrl}
            alt={doctor.name}
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-xl border border-slate-200 object-cover"
          />
          <div>
            <p className="text-sm font-medium text-teal-700">{t(language, 'doctorWelcome')}</p>
            <h1 className="text-xl font-bold text-slate-900">
              {doctor.name} · <span className="font-normal text-slate-600">{doctor.specialty}</span>
            </h1>
          </div>
        </div>
        {homeTab !== 'overview' && (
          <button
            type="button"
            onClick={() => triggerTabSwitch(() => setHomeTab('overview'))}
            className="inline-flex min-h-[40px] items-center gap-1.5 self-start rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t(language, 'backToHomeBtn')}</span>
          </button>
        )}
      </section>

      {/* Top Section Navigation Bar (Keyboard navigable) */}
      <nav
        role="tablist"
        aria-label="Doctor sections"
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2"
      >
        {homeTabs.map((tab) => {
          const active = homeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => triggerTabSwitch(() => setHomeTab(tab.id))}
              onKeyDown={(e) =>
                handleTabKeyDown(
                  e,
                  homeTabs.map((x) => x.id),
                  homeTab,
                  (next) => triggerTabSwitch(() => setHomeTab(next))
                )
              }
              className={`min-h-[42px] rounded-xl px-4 py-2 text-base font-semibold transition-colors ${
                active ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
        {onOpenMessageLog && (
          <button
            type="button"
            onClick={onOpenMessageLog}
            className="min-h-[42px] rounded-xl px-4 py-2 text-base font-semibold text-slate-700 hover:bg-slate-100"
          >
            {t(language, 'tabMessageLog')}
          </button>
        )}
      </nav>

      {isSwitching ? (
        <DashboardSkeleton blocks={2} />
      ) : (
        <>
          {homeTab === 'overview' && (
            <>
              {/* Block 2: 4 Clickable Summary Cards Only */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={() => triggerTabSwitch(() => { setApptScope('today'); setHomeTab('appointments'); })}
                  className="rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-teal-700 transition-colors"
                >
                  <p className="text-base font-medium text-slate-600">{t(language, 'appointmentsToday')}</p>
                  <p className="mt-1.5 text-3xl font-bold font-mono-tabular text-slate-900">
                    {todaysAppointments.length}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => triggerTabSwitch(() => setHomeTab('needs_attention'))}
                  className={`rounded-2xl border p-5 text-left transition-colors hover:border-red-400 ${
                    criticalPatients.length > 0
                      ? 'border-red-200 bg-red-50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <p className={`text-base font-medium ${criticalPatients.length > 0 ? 'text-red-900' : 'text-slate-600'}`}>
                    {t(language, 'criticalCareCount')}
                  </p>
                  <p className={`mt-1.5 text-3xl font-bold font-mono-tabular ${criticalPatients.length > 0 ? 'text-red-700' : 'text-slate-900'}`}>
                    {criticalPatients.length}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => triggerTabSwitch(() => setHomeTab('needs_attention'))}
                  className={`rounded-2xl border p-5 text-left transition-colors hover:border-amber-400 ${
                    missedDosesTodayCount > 0
                      ? 'border-amber-200 bg-amber-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <p className="text-base font-medium text-slate-700">{t(language, 'missedDosesToday')}</p>
                  <p className={`mt-1.5 text-3xl font-bold font-mono-tabular ${missedDosesTodayCount > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
                    {missedDosesTodayCount}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => triggerTabSwitch(() => setHomeTab('needs_attention'))}
                  className="rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-teal-700 transition-colors"
                >
                  <p className="text-base font-medium text-slate-600">{t(language, 'unacknowledgedAlerts')}</p>
                  <p className="mt-1.5 text-3xl font-bold font-mono-tabular text-slate-900">
                    {unacknowledgedEscalations.length + unreadMsgCount}
                  </p>
                </button>
              </section>

              {/* Block 3: Needs Attention Now (max 5 rows, critical first) */}
              <CollapsibleCard
                title={t(language, 'needsAttentionNow')}
                headerActions={
                  <button
                    type="button"
                    onClick={() => triggerTabSwitch(() => setHomeTab('needs_attention'))}
                    className="text-sm font-semibold text-teal-800 hover:underline px-2 py-1"
                  >
                    {t(language, 'viewAll')}
                  </button>
                }
                isOpen={cardOpen('doc_home_attention', true)}
                onToggle={() => handleToggleCard('doc_home_attention', true)}
              >
                {prioritizedAttentionList.length === 0 ? (
                  <p className="text-base text-slate-600">{t(language, 'noCriticalPatients')}</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {prioritizedAttentionList.slice(0, 5).map((row) => {
                      const chipClass =
                        row.severity === 'critical'
                          ? 'bg-red-600 text-white'
                          : row.severity === 'warning'
                          ? 'bg-amber-100 text-amber-950 border border-amber-300'
                          : 'bg-emerald-100 text-emerald-950 border border-emerald-300';
                      const chipLabel =
                        row.severity === 'critical'
                          ? t(language, 'riskCritical')
                          : row.severity === 'warning'
                          ? t(language, 'riskModerate')
                          : t(language, 'riskStable');
                      return (
                        <div
                          key={row.key}
                          className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="text-base font-bold text-slate-900">
                                {row.patient.name}
                              </span>
                              <span className={`inline-flex rounded-md px-2.5 py-0.5 text-xs font-bold ${chipClass}`}>
                                {chipLabel}
                              </span>
                              <span className="text-sm font-mono-tabular text-slate-500">
                                {formatRelativeTime(row.timestamp)}
                              </span>
                            </div>
                            <p className="mt-1 text-base text-slate-700">{row.reason}</p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onSelectPatient(row.patient.id)}
                            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            {t(language, 'viewBtn')}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CollapsibleCard>

              {/* Block 4: Today's Appointments (next 3 visible + Show all) */}
              <CollapsibleCard
                title={t(language, 'todaysTimeline')}
                headerActions={
                  <button
                    type="button"
                    onClick={() => triggerTabSwitch(() => { setApptScope('today'); setHomeTab('appointments'); })}
                    className="text-sm font-semibold text-teal-800 hover:underline px-2 py-1"
                  >
                    {t(language, 'showAll')}
                  </button>
                }
                isOpen={cardOpen('doc_home_appts', true)}
                onToggle={() => handleToggleCard('doc_home_appts', true)}
              >
                <div className="divide-y divide-slate-100">
                  {todaysAppointments.slice(0, 3).map((appt) => {
                    const pat = state.patients.find((p) => p.id === appt.patientId);
                    return (
                      <div
                        key={appt.id}
                        className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="text-sm font-mono-tabular text-slate-500">
                            {appt.slot} · <span className="capitalize">{appt.status}</span>
                          </p>
                          <button
                            type="button"
                            onClick={() => pat && onSelectPatient(pat.id)}
                            className="mt-0.5 text-base font-bold text-slate-900 hover:text-teal-700 text-left"
                          >
                            {pat?.name ?? 'Patient'}
                          </button>
                          <p className="text-base text-slate-700">{appt.reason}</p>
                        </div>

                        {appt.status === 'scheduled' && (
                          <button
                            type="button"
                            onClick={() => onStartVideoCall(appt)}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-teal-700 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 whitespace-nowrap shrink-0"
                          >
                            <Video className="h-4 w-4" aria-hidden="true" />
                            <span>{t(language, 'joinVideoCall')}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CollapsibleCard>
            </>
          )}

          {/* FULL NEEDS ATTENTION LIST */}
          {homeTab === 'needs_attention' && (
            <CollapsibleCard
              title={t(language, 'needsAttentionNow')}
              subtitle={`${prioritizedAttentionList.length} patients / alerts`}
              isOpen={cardOpen('doc_tab_attention', true)}
              onToggle={() => handleToggleCard('doc_tab_attention', true)}
            >
              <div className="divide-y divide-slate-100">
                {prioritizedAttentionList.map((row) => (
                  <div
                    key={row.key}
                    className={`flex flex-col gap-3 py-4 px-3 rounded-xl sm:flex-row sm:items-center sm:justify-between ${
                      row.severity === 'critical' ? 'bg-red-50/70' : ''
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-base font-bold text-slate-900">{row.patient.name}</span>
                        <span
                          className={`inline-flex rounded-md px-2.5 py-0.5 text-xs font-bold ${
                            row.severity === 'critical'
                              ? 'bg-red-600 text-white'
                              : 'bg-amber-100 text-amber-950 border border-amber-300'
                          }`}
                        >
                          {row.severity === 'critical' ? t(language, 'riskCritical') : t(language, 'riskModerate')}
                        </span>
                        <span className="text-sm font-mono-tabular text-slate-500">
                          {formatRelativeTime(row.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1 text-base text-slate-700">{row.reason}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {row.escalationId && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateState((prev) => acknowledgeEscalation(prev, row.escalationId!))
                          }
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          {t(language, 'acknowledge')}
                        </button>
                      )}
                      {addonState && onUpdateAddonState && (
                        <button
                          type="button"
                          onClick={() => onOpenSendAlert(row.patient)}
                          className="rounded-xl border border-teal-700 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100"
                        >
                          {t(language, 'sendAlertBtn')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectPatient(row.patient.id)}
                        className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                      >
                        {t(language, 'viewBtn')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleCard>
          )}

          {/* APPOINTMENTS TAB */}
          {homeTab === 'appointments' && (
            <CollapsibleCard
              title={t(language, 'todaysTimeline')}
              headerActions={
                <div className="inline-flex rounded-lg bg-slate-100 p-1 text-sm">
                  <button
                    type="button"
                    onClick={() => setApptScope('today')}
                    className={`rounded-md px-3 py-1 font-semibold ${
                      apptScope === 'today' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {t(language, 'todayLabel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setApptScope('week')}
                    className={`rounded-md px-3 py-1 font-semibold ${
                      apptScope === 'week' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {t(language, 'weekLabel')}
                  </button>
                </div>
              }
              isOpen={cardOpen('doc_tab_appts', true)}
              onToggle={() => handleToggleCard('doc_tab_appts', true)}
            >
              <div className="divide-y divide-slate-100">
                {displayedAppts.map((appt) => {
                  const pat = state.patients.find((p) => p.id === appt.patientId);
                  return (
                    <div key={appt.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-mono-tabular text-slate-500">
                          {appt.date} · {appt.slot} · <span className="capitalize">{appt.status}</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => pat && onSelectPatient(pat.id)}
                          className="mt-0.5 text-base font-bold text-slate-900 hover:text-teal-700 text-left"
                        >
                          {pat?.name ?? 'Patient'}
                        </button>
                        <p className="text-base text-slate-700">{appt.reason}</p>
                      </div>
                      {appt.status === 'scheduled' && (
                        <button
                          type="button"
                          onClick={() => onStartVideoCall(appt)}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-teal-700 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 whitespace-nowrap shrink-0"
                        >
                          <Video className="h-4 w-4" aria-hidden="true" />
                          <span>{t(language, 'joinVideoCall')}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </CollapsibleCard>
          )}

          {/* CHRONIC PATIENTS TAB */}
          {homeTab === 'chronic' && (
            <CollapsibleCard
              title={t(language, 'chronicDiseasePanel')}
              subtitle={t(language, 'chronicSubtitle')}
              isOpen={cardOpen('doc_tab_chronic', true)}
              onToggle={() => handleToggleCard('doc_tab_chronic', true)}
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {chronicPatients.map((p) => {
                  const latest = getLatestVitals(p);
                  const missedCount = getPatientMissedDoseCount(p);
                  return (
                    <div key={p.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-base font-bold text-slate-900">{p.name}</p>
                          <p className="text-sm text-slate-600">{p.chronicConditions.join(' · ')}</p>
                        </div>
                        <span className={`text-sm font-mono-tabular font-semibold ${missedCount > 0 ? 'text-amber-700' : 'text-slate-700'}`}>
                          {t(language, 'missedMeds')}: {missedCount}
                        </span>
                      </div>
                      {latest && (
                        <p className="text-base font-mono-tabular text-slate-800">
                          BP {latest.systolicBP}/{latest.diastolicBP} mmHg · Sugar {latest.bloodSugar} mg/dL
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setChartModalPatient(p)}
                          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100"
                        >
                          {t(language, 'tabTrendsCharts')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectPatient(p.id)}
                          className="rounded-lg bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-teal-800"
                        >
                          {t(language, 'viewBtn')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CollapsibleCard>
          )}

          {/* TRENDS & CHARTS TAB (Only 1 chart visible by default; rest collapsed + click for modal) */}
          {homeTab === 'trends' && (
            <div className="space-y-4">
              {chronicPatients.map((p, idx) => {
                const defaultOpen = idx === 0;
                const open = cardOpen(`doc_trend_${p.id}`, defaultOpen);
                const latest = getLatestVitals(p);
                return (
                  <CollapsibleCard
                    key={p.id}
                    title={p.name}
                    subtitle={
                      latest
                        ? `BP ${latest.systolicBP}/${latest.diastolicBP} · Sugar ${latest.bloodSugar} mg/dL`
                        : p.diagnosis
                    }
                    headerActions={
                      <button
                        type="button"
                        onClick={() => setChartModalPatient(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-slate-50"
                      >
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t(language, 'openFullChartHint')}</span>
                      </button>
                    }
                    isOpen={open}
                    onToggle={() => handleToggleCard(`doc_trend_${p.id}`, defaultOpen)}
                  >
                    <button
                      type="button"
                      onClick={() => setChartModalPatient(p)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-teal-700"
                    >
                      <SparklineChart vitals={p.vitalsHistory} height={72} />
                    </button>
                  </CollapsibleCard>
                );
              })}
            </div>
          )}

          {/* ORDERS & SUPPLIES TAB */}
          {homeTab === 'orders' && (
            <CollapsibleCard
              title={t(language, 'tabOrdersSupplies')}
              isOpen={cardOpen('doc_tab_orders', true)}
              onToggle={() => handleToggleCard('doc_tab_orders', true)}
            >
              <div className="space-y-3">
                {state.orders.map((ord) => {
                  const pat = state.patients.find((p) => p.id === ord.patientId);
                  return (
                    <div key={ord.id} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-base font-bold text-slate-900">{ord.itemName}</p>
                        <p className="text-sm text-slate-600">
                          {pat?.name} · {ord.status} · {ord.instructions}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {ord.status !== 'Delivered' && (
                          <button
                            type="button"
                            onClick={() => onUpdateState((prev) => advanceSupplyOrderStatus(prev, ord.id))}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                          >
                            {t(language, 'advanceStatus')}
                          </button>
                        )}
                        {pat && (
                          <button
                            type="button"
                            onClick={() => onSelectPatient(pat.id)}
                            className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
                          >
                            {t(language, 'viewBtn')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CollapsibleCard>
          )}

          {/* RECORDS TAB */}
          {homeTab === 'records' && (
            <CollapsibleCard
              title={t(language, 'sharedRecords')}
              isOpen={cardOpen('doc_tab_records', true)}
              onToggle={() => handleToggleCard('doc_tab_records', true)}
            >
              <div className="space-y-3">
                {state.patients.flatMap((pat) =>
                  pat.records
                    .filter((r) => r.sharedWithDoctor)
                    .map((rec) => (
                      <div key={rec.id} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-mono-tabular text-slate-500">
                            {pat.name} · {rec.date} · <span className="capitalize">{rec.category}</span>
                          </p>
                          <p className="text-base font-bold text-slate-900">{rec.title}</p>
                          <p className="text-sm text-slate-700">{rec.summary}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectPatient(pat.id)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 shrink-0"
                        >
                          {t(language, 'viewBtn')}
                        </button>
                      </div>
                    ))
                )}
              </div>
            </CollapsibleCard>
          )}
        </>
      )}

      {chartModalPatient && (
        <FullChartModal
          patientName={chartModalPatient.name}
          vitals={chartModalPatient.vitalsHistory}
          language={language}
          onClose={() => setChartModalPatient(null)}
        />
      )}
    </main>
  );
};
