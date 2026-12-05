import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderHeart,
  Mic,
  Package,
  Pill,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Doctor,
  Language,
  MediBridgeState,
  Patient,
  RecordCategory,
} from '../types';
import { AddonStoreState } from '../types/addons';
import { t } from '../i18n/translations';
import { getTodayDateStr } from '../data/seedData';
import { isCardExpanded, toggleUserCardExpanded } from '../utils/addonStorage';
import {
  addMedicationsFromDecoded,
  calculateRecoveryProgress,
  cancelAppointment,
  formatRelativeTime,
  getLatestVitals,
  rescheduleAppointment,
  toggleRecordShare,
  toggleRoadmapMilestone,
} from '../utils/clinicalLogic';
import { DecodedPrescriptionResponse } from '../utils/aiClient';
import { speakText, startVoiceInput, stopSpeaking } from '../utils/voiceSupport';
import { SimpleHealthView } from './SimpleHealthView';
import { SparklineChart } from './SparklineChart';
import { CollapsibleCard } from './CollapsibleCard';
import { FullChartModal } from './FullChartModal';
import { DashboardSkeleton } from './DashboardSkeleton';

export type PatientFocusPage =
  | 'home'
  | 'roadmap'
  | 'numbers'
  | 'records'
  | 'visits'
  | 'decoder'
  | 'checkin';

interface PatientFocusViewProps {
  language: Language;
  patient: Patient;
  state: MediBridgeState;
  assignedDoctor: Doctor;
  addonState?: AddonStoreState;
  onUpdateState: (updater: (prev: MediBridgeState) => MediBridgeState) => void;
  onUpdateAddonState?: (updater: (prev: AddonStoreState) => AddonStoreState) => void;
  viewMode: 'simple' | 'detailed';
  setViewMode: (mode: 'simple' | 'detailed') => void;
  requestedPage?: PatientFocusPage | null;
  onOpenSos: () => void;
  onMarkMed: (medId: string, medName: string, action: 'taken' | 'missed') => void;
  pillAlert: string;
  onRefreshRoadmap: () => void;
  roadmapLoading: boolean;
  roadmapError: string;
  // Appointments
  bookingDoctorId: string;
  setBookingDoctorId: (id: string) => void;
  bookingDate: string;
  setBookingDate: (d: string) => void;
  bookingSlot: string;
  setBookingSlot: (s: string) => void;
  bookingReason: string;
  setBookingReason: (r: string) => void;
  onBookAppointment: (e: React.FormEvent) => void;
  rescheduleId: string | null;
  setRescheduleId: (id: string | null) => void;
  rescheduleDate: string;
  setRescheduleDate: (d: string) => void;
  rescheduleSlot: string;
  setRescheduleSlot: (s: string) => void;
  // Rx Decoder
  rxText: string;
  setRxText: (v: string) => void;
  sampleRx: string;
  rxImageName: string;
  onRxImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearRxImage: () => void;
  onDecodeRx: (e: React.FormEvent) => void;
  decoding: boolean;
  decodeError: string;
  decodedResult: DecodedPrescriptionResponse | null;
  addedMedsNotice: string;
  setAddedMedsNotice: (v: string) => void;
  // Check-in
  ciSymptoms: string;
  setCiSymptoms: React.Dispatch<React.SetStateAction<string>>;
  ciTemp: string;
  setCiTemp: (v: string) => void;
  ciSystolic: string;
  setCiSystolic: (v: string) => void;
  ciDiastolic: string;
  setCiDiastolic: (v: string) => void;
  ciSugar: string;
  setCiSugar: (v: string) => void;
  ciMood: 'good' | 'fair' | 'unwell';
  setCiMood: (v: 'good' | 'fair' | 'unwell') => void;
  ciFeedback: { type: 'ok' | 'alert'; text: string } | null;
  onSubmitCheckIn: (e: React.FormEvent) => void;
  // Records
  recCategoryFilter: 'all' | RecordCategory;
  setRecCategoryFilter: (c: 'all' | RecordCategory) => void;
  recTitle: string;
  setRecTitle: (v: string) => void;
  recCategory: RecordCategory;
  setRecCategory: (c: RecordCategory) => void;
  recSummary: string;
  setRecSummary: (v: string) => void;
  recFileName: string;
  setRecFileName: (v: string) => void;
  onSaveRecord: (e: React.FormEvent) => void;
}

export const PatientFocusView: React.FC<PatientFocusViewProps> = ({
  language,
  patient,
  state,
  assignedDoctor,
  addonState,
  onUpdateState,
  onUpdateAddonState,
  viewMode,
  setViewMode,
  requestedPage,
  onOpenSos,
  onMarkMed,
  pillAlert,
  onRefreshRoadmap,
  roadmapLoading,
  roadmapError,
  bookingDoctorId,
  setBookingDoctorId,
  bookingDate,
  setBookingDate,
  bookingSlot,
  setBookingSlot,
  bookingReason,
  setBookingReason,
  onBookAppointment,
  rescheduleId,
  setRescheduleId,
  rescheduleDate,
  setRescheduleDate,
  rescheduleSlot,
  setRescheduleSlot,
  rxText,
  setRxText,
  sampleRx,
  rxImageName,
  onRxImageUpload,
  onClearRxImage,
  onDecodeRx,
  decoding,
  decodeError,
  decodedResult,
  addedMedsNotice,
  setAddedMedsNotice,
  ciSymptoms,
  setCiSymptoms,
  ciTemp,
  setCiTemp,
  ciSystolic,
  setCiSystolic,
  ciDiastolic,
  setCiDiastolic,
  ciSugar,
  setCiSugar,
  ciMood,
  setCiMood,
  ciFeedback,
  onSubmitCheckIn,
  recCategoryFilter,
  setRecCategoryFilter,
  recTitle,
  setRecTitle,
  recCategory,
  setRecCategory,
  recSummary,
  setRecSummary,
  recFileName,
  setRecFileName,
  onSaveRecord,
}) => {
  const [activePage, setActivePage] = useState<PatientFocusPage>('home');
  const [transitioning, setTransitioning] = useState(false);
  const [showFullChart, setShowFullChart] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [rxSpeaking, setRxSpeaking] = useState(false);

  const subTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (requestedPage) {
      setActivePage(requestedPage);
    }
  }, [requestedPage]);

  const switchPage = (next: PatientFocusPage) => {
    if (next === activePage) return;
    setTransitioning(true);
    setActivePage(next);
    window.setTimeout(() => setTransitioning(false), 120);
  };

  const todayStr = getTodayDateStr();

  const nextPendingMed = useMemo(
    () => patient.medications.find((m) => !m.takenToday) ?? null,
    [patient.medications]
  );

  const patientAppointments = useMemo(
    () => state.appointments.filter((a) => a.patientId === patient.id),
    [state.appointments, patient.id]
  );

  const nextScheduledAppt = useMemo(
    () =>
      patientAppointments
        .filter((a) => a.status === 'scheduled')
        .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null,
    [patientAppointments]
  );

  const todaysCheckIn = useMemo(() => {
    const latest = patient.checkIns[0];
    if (!latest) return null;
    if (latest.timestamp.slice(0, 10) === todayStr) return latest;
    return null;
  }, [patient.checkIns, todayStr]);

  const patientOrders = useMemo(
    () => state.orders.filter((o) => o.patientId === patient.id),
    [state.orders, patient.id]
  );

  const filteredRecords = useMemo(() => {
    if (recCategoryFilter === 'all') return patient.records;
    return patient.records.filter((r) => r.category === recCategoryFilter);
  }, [patient.records, recCategoryFilter]);

  const recoveryProgress = useMemo(
    () => calculateRecoveryProgress(patient.recoveryRoadmap),
    [patient.recoveryRoadmap]
  );

  const selectedBookingDoc =
    state.doctors.find((d) => d.id === bookingDoctorId) ?? assignedDoctor;

  const isCardOpen = (cardId: string, defaultExpanded = true) =>
    isCardExpanded(addonState, patient.id, cardId, defaultExpanded);

  const handleToggleCard = (cardId: string, defaultExpanded = true) => {
    onUpdateAddonState?.((prev) =>
      toggleUserCardExpanded(prev, patient.id, cardId, defaultExpanded)
    );
  };

  const renderViewModeToggle = () => (
    <div
      role="group"
      aria-label="Medical view mode"
      className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1"
    >
      <button
        type="button"
        onClick={() => setViewMode('simple')}
        className={`rounded-md px-3 py-1.5 text-base font-semibold transition-colors ${
          viewMode === 'simple'
            ? 'bg-teal-700 text-white'
            : 'text-slate-700 hover:text-slate-900'
        }`}
      >
        {t(language, 'simpleViewLabel')}
      </button>
      <button
        type="button"
        onClick={() => setViewMode('detailed')}
        className={`rounded-md px-3 py-1.5 text-base font-semibold transition-colors ${
          viewMode === 'detailed'
            ? 'bg-slate-900 text-white'
            : 'text-slate-700 hover:text-slate-900'
        }`}
      >
        {t(language, 'detailedViewLabel')}
      </button>
    </div>
  );

  const subNavTabs: Array<{
    id: PatientFocusPage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: t(language, 'todayCardTitle'), icon: CheckCircle2 },
    { id: 'roadmap', label: t(language, 'shortcutRecoveryRoadmap'), icon: Pill },
    { id: 'numbers', label: t(language, 'shortcutMyHealthNumbers'), icon: Activity },
    { id: 'records', label: t(language, 'shortcutMyRecords'), icon: FolderHeart },
    { id: 'visits', label: t(language, 'tabVisits'), icon: Calendar },
    { id: 'checkin', label: t(language, 'tabCheckIn'), icon: ClipboardCheck },
    { id: 'decoder', label: t(language, 'tabDecoder'), icon: FileText },
  ];

  const handleSubTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % subNavTabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + subNavTabs.length) % subNavTabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = subNavTabs.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const target = subNavTabs[nextIdx];
      switchPage(target.id);
      subTabRefs.current[target.id]?.focus();
    }
  };

  const latestVitals = getLatestVitals(patient);
  const detailsOpen = isCardOpen('pat_health_details', false);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 pb-20 sm:px-6 lg:px-8 space-y-6">
      {/* Compact Patient Greeting */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-teal-700">{t(language, 'patientGreeting')}</p>
          <h1 className="mt-0.5 text-2xl font-bold text-slate-900">{patient.name}</h1>
          <p className="mt-1 text-base text-slate-600">
            {patient.diagnosis} · {assignedDoctor.name}
          </p>
        </div>

        {activePage !== 'home' && (
          <button
            type="button"
            onClick={() => switchPage('home')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 self-start sm:self-auto"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t(language, 'backToHomeBtn')}</span>
          </button>
        )}
      </section>

      {/* Top Patient Navigation Bar (Keyboard navigable) */}
      <div
        role="tablist"
        aria-label="Patient pages"
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5"
      >
        {subNavTabs.map((tab, idx) => {
          const Icon = tab.icon;
          const selected = activePage === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                subTabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onKeyDown={(e) => handleSubTabKeyDown(e, idx)}
              onClick={() => switchPage(tab.id)}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-3.5 py-2 text-base font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selected
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {transitioning ? (
        <DashboardSkeleton blocks={2} />
      ) : activePage === 'home' ? (
        /* PATIENT FOCUS HOME: Block 2 ("Today" card) + Block 3 (3 shortcut tiles), zero charts/tables */
        <div className="space-y-6">
          {/* Block 2: Large "Today" Card */}
          <CollapsibleCard
            title={t(language, 'todayCardTitle')}
            isOpen={isCardOpen('pat_today', true)}
            onToggle={() => handleToggleCard('pat_today', true)}
            headerActions={
              <button
                type="button"
                onClick={onOpenSos}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-base font-bold text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
              >
                <AlertOctagon className="h-5 w-5" aria-hidden="true" />
                <span>{t(language, 'sosButton')}</span>
              </button>
            }
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Next Medicine */}
              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-600">
                    {t(language, 'nextMedicineLabel')}
                  </p>
                  {nextPendingMed ? (
                    <>
                      <p className="mt-1.5 text-lg font-bold text-slate-900">
                        {nextPendingMed.name}
                      </p>
                      <p className="mt-0.5 text-base text-slate-700">
                        {nextPendingMed.dose} · {nextPendingMed.timingDetail}
                      </p>
                    </>
                  ) : (
                    <div className="mt-2 flex items-center gap-2 text-base font-semibold text-emerald-700">
                      <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>{t(language, 'allMedsTakenToday')}</span>
                    </div>
                  )}
                </div>

                {nextPendingMed && (
                  <button
                    type="button"
                    onClick={() => onMarkMed(nextPendingMed.id, nextPendingMed.name, 'taken')}
                    className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-base font-semibold text-white hover:bg-teal-800 transition-colors"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{t(language, 'markAsTakenBtn')}</span>
                  </button>
                )}
              </div>

              {/* Next Appointment */}
              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-600">
                    {t(language, 'nextAppointmentLabel')}
                  </p>
                  {nextScheduledAppt ? (
                    <>
                      <p className="mt-1.5 text-lg font-bold font-mono-tabular text-slate-900">
                        {nextScheduledAppt.date} · {nextScheduledAppt.slot}
                      </p>
                      <p className="mt-0.5 text-base text-slate-700">
                        {state.doctors.find((d) => d.id === nextScheduledAppt.doctorId)?.name ??
                          assignedDoctor.name}
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-base text-slate-700">
                      {t(language, 'noUpcomingAppointment')}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => switchPage('visits')}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-base font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <Calendar className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span>{t(language, 'tabVisits')}</span>
                </button>
              </div>

              {/* Today's Check-In Status */}
              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-600">
                    {t(language, 'todaysCheckInStatusLabel')}
                  </p>
                  {todaysCheckIn ? (
                    <>
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-lg font-bold text-emerald-700">
                        <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                        <span>{t(language, 'checkInDoneToday')}</span>
                      </p>
                      <p className="mt-0.5 text-base font-mono-tabular text-slate-700">
                        BP {todaysCheckIn.systolicBP}/{todaysCheckIn.diastolicBP} · Sugar{' '}
                        {todaysCheckIn.bloodSugar}
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-base font-semibold text-amber-800">
                      {t(language, 'checkInPendingToday')}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => switchPage('checkin')}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-base font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <ClipboardCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span>{t(language, 'tabCheckIn')}</span>
                </button>
              </div>
            </div>
          </CollapsibleCard>

          {/* Block 3: 3 Shortcut Tiles */}
          <section aria-label="Health sections" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => switchPage('roadmap')}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-teal-700 transition-colors"
            >
              <div>
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <Pill className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-lg font-bold text-slate-900">
                  {t(language, 'shortcutRecoveryRoadmap')}
                </p>
                <p className="mt-1 text-base text-slate-600">
                  {recoveryProgress}% · {patient.medications.length} medicines
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => switchPage('numbers')}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-teal-700 transition-colors"
            >
              <div>
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <Activity className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-lg font-bold text-slate-900">
                  {t(language, 'shortcutMyHealthNumbers')}
                </p>
                <p className="mt-1 text-base font-mono-tabular text-slate-600">
                  {latestVitals
                    ? `BP ${latestVitals.systolicBP}/${latestVitals.diastolicBP} · Sugar ${latestVitals.bloodSugar}`
                    : t(language, 'tabVitalsLabs')}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => switchPage('records')}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-teal-700 transition-colors"
            >
              <div>
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <FolderHeart className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-lg font-bold text-slate-900">
                  {t(language, 'shortcutMyRecords')}
                </p>
                <p className="mt-1 text-base text-slate-600">
                  {patient.records.length} {t(language, 'tabRecords').toLowerCase()}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
            </button>
          </section>
        </div>
      ) : (
        /* SUB-PAGES: Single focused screen */
        <div className="space-y-6">
          {/* SUBPAGE: MY HEALTH NUMBERS */}
          {activePage === 'numbers' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {t(language, 'shortcutMyHealthNumbers')}
                  </h2>
                  <p className="mt-0.5 text-base text-slate-600">{patient.diagnosis}</p>
                </div>
                {renderViewModeToggle()}
              </div>

              {viewMode === 'simple' ? (
                <>
                  {/* Colour-coded cards FIRST in Simple view */}
                  <SimpleHealthView
                    patient={patient}
                    language={language}
                    customRanges={addonState?.customRanges[patient.id]}
                  />

                  {/* Detailed graph & history table collapsed under "Show details" */}
                  <CollapsibleCard
                    title={
                      detailsOpen
                        ? t(language, 'hideDetailsBtn')
                        : t(language, 'showDetailsBtn')
                    }
                    subtitle="BP & Blood Sugar trend chart and reading history"
                    isOpen={detailsOpen}
                    onToggle={() => handleToggleCard('pat_health_details', false)}
                  >
                    <div className="space-y-5">
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowFullChart(true)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-teal-700 transition-colors"
                        >
                          <SparklineChart vitals={patient.vitalsHistory} />
                          <span className="mt-2 inline-block text-sm font-semibold text-teal-700">
                            {t(language, 'openFullChartHint')}
                          </span>
                        </button>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-base">
                          <thead>
                            <tr className="border-b border-slate-200 text-sm uppercase text-slate-500">
                              <th className="py-2 pr-4">Date</th>
                              <th className="py-2 pr-4">BP</th>
                              <th className="py-2 pr-4">Sugar</th>
                              <th className="py-2 pr-4">SpO2</th>
                              <th className="py-2">Temp</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-mono-tabular text-slate-800">
                            {[...patient.vitalsHistory].reverse().map((v) => (
                              <tr key={v.id}>
                                <td className="py-2.5 pr-4">{v.timestamp.slice(0, 10)}</td>
                                <td className="py-2.5 pr-4">
                                  {v.systolicBP}/{v.diastolicBP}
                                </td>
                                <td className="py-2.5 pr-4">{v.bloodSugar}</td>
                                <td className="py-2.5 pr-4">{v.spo2}%</td>
                                <td className="py-2.5">{v.temperatureF}°F</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </CollapsibleCard>
                </>
              ) : (
                <CollapsibleCard
                  title="Clinical Vitals History"
                  isOpen={isCardOpen('pat_detailed_vitals', true)}
                  onToggle={() => handleToggleCard('pat_detailed_vitals', true)}
                >
                  <div className="space-y-5">
                    <button
                      type="button"
                      onClick={() => setShowFullChart(true)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-teal-700 transition-colors"
                    >
                      <SparklineChart vitals={patient.vitalsHistory} />
                      <span className="mt-2 inline-block text-sm font-semibold text-teal-700">
                        {t(language, 'openFullChartHint')}
                      </span>
                    </button>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-base">
                        <thead>
                          <tr className="border-b border-slate-200 text-sm uppercase text-slate-500">
                            <th className="py-2 pr-4">Date</th>
                            <th className="py-2 pr-4">BP (mmHg)</th>
                            <th className="py-2 pr-4">Blood Sugar (mg/dL)</th>
                            <th className="py-2 pr-4">SpO2 (%)</th>
                            <th className="py-2 pr-4">Temp (°F)</th>
                            <th className="py-2">Heart Rate</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono-tabular text-slate-800">
                          {[...patient.vitalsHistory].reverse().map((v) => (
                            <tr key={v.id}>
                              <td className="py-2.5 pr-4">{v.timestamp.slice(0, 10)}</td>
                              <td className="py-2.5 pr-4">
                                {v.systolicBP}/{v.diastolicBP}
                              </td>
                              <td className="py-2.5 pr-4">{v.bloodSugar}</td>
                              <td className="py-2.5 pr-4">{v.spo2}%</td>
                              <td className="py-2.5 pr-4">{v.temperatureF}°F</td>
                              <td className="py-2.5">{v.heartRate}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </CollapsibleCard>
              )}
            </div>
          )}

          {/* SUBPAGE: RECOVERY ROADMAP + MEDICINES + ORDERS */}
          {activePage === 'roadmap' && (
            <div className="space-y-5">
              <CollapsibleCard
                title={t(language, 'recoveryRoadmapTitle')}
                subtitle={`${t(language, 'progressLabel')}: ${recoveryProgress}%`}
                isOpen={isCardOpen('pat_roadmap', true)}
                onToggle={() => handleToggleCard('pat_roadmap', true)}
                headerActions={
                  <button
                    type="button"
                    disabled={roadmapLoading}
                    onClick={onRefreshRoadmap}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {roadmapLoading
                        ? t(language, 'generatingRoadmap')
                        : t(language, 'generateRoadmapBtn')}
                    </span>
                  </button>
                }
              >
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-teal-700 transition-all"
                    style={{ width: `${recoveryProgress}%` }}
                  />
                </div>
                {roadmapError && (
                  <p role="alert" className="mt-3 text-base text-red-700">
                    {roadmapError}
                  </p>
                )}
                <ol className="mt-5 space-y-4">
                  {patient.recoveryRoadmap.map((step, idx) => (
                    <li key={step.id} className="relative flex gap-3.5">
                      <button
                        type="button"
                        aria-label={`Toggle milestone ${step.title}`}
                        onClick={() =>
                          onUpdateState((prev) =>
                            toggleRoadmapMilestone(prev, patient.id, step.id)
                          )
                        }
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${
                          step.completed
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-300 bg-white text-slate-600'
                        }`}
                      >
                        {step.completed ? <Check className="h-4 w-4" /> : idx + 1}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p
                            className={`text-base font-semibold ${
                              step.completed ? 'text-slate-500 line-through' : 'text-slate-900'
                            }`}
                          >
                            {step.title}
                          </p>
                          <span className="text-sm font-mono-tabular text-teal-700">
                            {step.timeframe}
                          </span>
                        </div>
                        <p className="mt-1 text-base text-slate-600">{step.description}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </CollapsibleCard>

              <CollapsibleCard
                title={t(language, 'pillRemindersTitle')}
                isOpen={isCardOpen('pat_meds', true)}
                onToggle={() => handleToggleCard('pat_meds', true)}
              >
                {pillAlert && (
                  <div
                    role="alert"
                    className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-base font-medium text-red-800"
                  >
                    {pillAlert}
                  </div>
                )}
                <div className="space-y-3">
                  {patient.medications.map((med) => (
                    <div
                      key={med.id}
                      className={`rounded-xl border p-4 ${
                        med.missedConsecutive >= 2
                          ? 'border-red-200 bg-red-50'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-base font-bold text-slate-900">
                            {med.name} ·{' '}
                            <span className="font-mono-tabular text-slate-700">{med.dose}</span>
                          </p>
                          <p className="mt-0.5 text-base text-slate-600">
                            {med.timingDetail} · {med.durationDays}d
                          </p>
                        </div>
                        <span className="text-sm font-mono-tabular font-semibold text-teal-700">
                          {med.streakDays} {t(language, 'adherenceStreak')}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-base">
                          {med.takenToday && (
                            <span className="font-semibold text-emerald-700">
                              {t(language, 'takenLabel')}
                            </span>
                          )}
                          {med.missedToday && (
                            <span className="font-semibold text-red-700">
                              {t(language, 'missedLabel')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onMarkMed(med.id, med.name, 'taken')}
                            className={`rounded-lg px-4 py-2 text-base font-semibold ${
                              med.takenToday
                                ? 'bg-teal-700 text-white'
                                : 'border border-teal-700 bg-teal-50 text-teal-800 hover:bg-teal-100'
                            }`}
                          >
                            {t(language, 'markTaken')}
                          </button>
                          <button
                            type="button"
                            onClick={() => onMarkMed(med.id, med.name, 'missed')}
                            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-base font-medium text-slate-700 hover:border-red-300 hover:bg-red-50"
                          >
                            {t(language, 'markMissed')}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CollapsibleCard>

              <CollapsibleCard
                title={t(language, 'yourOrdersTitle')}
                isOpen={isCardOpen('pat_orders', false)}
                onToggle={() => handleToggleCard('pat_orders', false)}
              >
                {patientOrders.length === 0 ? (
                  <p className="text-base text-slate-500">No active supply or lab orders.</p>
                ) : (
                  <div className="space-y-2.5">
                    {patientOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5"
                      >
                        <div>
                          <p className="text-base font-semibold text-slate-900">{ord.itemName}</p>
                          <p className="text-sm text-slate-600">{ord.instructions}</p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-sm font-semibold ${
                            ord.status === 'Delivered'
                              ? 'bg-emerald-50 text-emerald-800'
                              : ord.status === 'Dispatched'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <Package className="h-3.5 w-3.5" aria-hidden="true" />
                          {ord.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CollapsibleCard>
            </div>
          )}

          {/* SUBPAGE: MY RECORDS */}
          {activePage === 'records' && (
            <div className="space-y-5">
              <CollapsibleCard
                title={t(language, 'recordsTitle')}
                isOpen={isCardOpen('pat_records_list', true)}
                onToggle={() => handleToggleCard('pat_records_list', true)}
                headerActions={
                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-sm">
                    {(['all', 'reports', 'prescriptions', 'scans'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setRecCategoryFilter(cat)}
                        className={`rounded-md px-2.5 py-1 font-medium capitalize ${
                          recCategoryFilter === cat
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        {cat === 'all'
                          ? 'All'
                          : cat === 'reports'
                          ? t(language, 'catReports')
                          : cat === 'prescriptions'
                          ? t(language, 'catPrescriptions')
                          : t(language, 'catScans')}
                      </button>
                    ))}
                  </div>
                }
              >
                <div className="space-y-3">
                  {filteredRecords.length === 0 ? (
                    <p className="text-base text-slate-500">No records in this category.</p>
                  ) : (
                    filteredRecords.map((rec) => (
                      <div key={rec.id} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-mono-tabular text-slate-500">
                              {rec.date} · <span className="capitalize">{rec.category}</span>
                              {rec.fileName && ` · ${rec.fileName}`}
                            </p>
                            <p className="mt-0.5 text-base font-bold text-slate-900">{rec.title}</p>
                            <p className="mt-1 text-base text-slate-600">{rec.summary}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) => toggleRecordShare(prev, patient.id, rec.id))
                            }
                            className={`rounded-lg border px-3 py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 ${
                              rec.sharedWithDoctor
                                ? 'border-teal-700 bg-teal-50 text-teal-800'
                                : 'border-slate-200 bg-slate-50 text-slate-600'
                            }`}
                          >
                            {rec.sharedWithDoctor
                              ? t(language, 'shareWithDoctor')
                              : t(language, 'privateRecord')}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CollapsibleCard>

              <CollapsibleCard
                title={t(language, 'uploadRecordTitle')}
                isOpen={isCardOpen('pat_records_upload', false)}
                onToggle={() => handleToggleCard('pat_records_upload', false)}
              >
                <form onSubmit={onSaveRecord} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="focus-rec-title" className="block text-sm font-medium text-slate-700">
                        {t(language, 'recordTitleLabel')}
                      </label>
                      <input
                        id="focus-rec-title"
                        type="text"
                        required
                        value={recTitle}
                        onChange={(e) => setRecTitle(e.target.value)}
                        placeholder="e.g. Fasting Blood Sugar Report"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="focus-rec-cat" className="block text-sm font-medium text-slate-700">
                        {t(language, 'recordCategoryLabel')}
                      </label>
                      <select
                        id="focus-rec-cat"
                        value={recCategory}
                        onChange={(e) => setRecCategory(e.target.value as RecordCategory)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-900"
                      >
                        <option value="reports">{t(language, 'catReports')}</option>
                        <option value="prescriptions">{t(language, 'catPrescriptions')}</option>
                        <option value="scans">{t(language, 'catScans')}</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="focus-rec-summary" className="block text-sm font-medium text-slate-700">
                      {t(language, 'recordSummaryLabel')}
                    </label>
                    <textarea
                      id="focus-rec-summary"
                      rows={2}
                      value={recSummary}
                      onChange={(e) => setRecSummary(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-900"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>{recFileName || t(language, 'uploadFileOptional')}</span>
                      <input
                        type="file"
                        onChange={(e) => setRecFileName(e.target.files?.[0]?.name || '')}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="submit"
                      className="rounded-lg bg-teal-700 px-5 py-2.5 text-base font-semibold text-white hover:bg-teal-800"
                    >
                      {t(language, 'saveRecordBtn')}
                    </button>
                  </div>
                </form>
              </CollapsibleCard>
            </div>
          )}

          {/* SUBPAGE: DOCTOR VISITS */}
          {activePage === 'visits' && (
            <div className="space-y-5">
              <CollapsibleCard
                title={t(language, 'upcomingVisitsTitle')}
                isOpen={isCardOpen('pat_visits_list', true)}
                onToggle={() => handleToggleCard('pat_visits_list', true)}
              >
                <div className="space-y-3">
                  {patientAppointments.length === 0 ? (
                    <p className="text-base text-slate-500">No appointments booked yet.</p>
                  ) : (
                    patientAppointments.map((appt) => {
                      const doc = state.doctors.find((d) => d.id === appt.doctorId);
                      return (
                        <div key={appt.id} className="rounded-xl border border-slate-200 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-mono-tabular text-slate-500">
                                {appt.date} · {appt.slot}
                              </p>
                              <p className="mt-0.5 text-base font-bold text-slate-900">
                                {doc?.name ?? 'Doctor'}
                              </p>
                              <p className="text-base text-slate-600">{appt.reason}</p>
                            </div>
                            <span
                              className={`text-sm font-semibold ${
                                appt.status === 'cancelled'
                                  ? 'text-red-700'
                                  : appt.status === 'completed'
                                  ? 'text-slate-500'
                                  : 'text-teal-700'
                              }`}
                            >
                              {appt.status === 'cancelled'
                                ? t(language, 'cancelledLabel')
                                : appt.status === 'completed'
                                ? t(language, 'completedLabel')
                                : t(language, 'scheduledLabel')}
                            </span>
                          </div>
                          {appt.status === 'scheduled' && (
                            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setRescheduleId(appt.id);
                                  setRescheduleDate(appt.date);
                                  setRescheduleSlot(appt.slot);
                                }}
                                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {t(language, 'rescheduleBtn')}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateState((prev) => cancelAppointment(prev, appt.id))
                                }
                                className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
                              >
                                {t(language, 'cancelBtn')}
                              </button>
                            </div>
                          )}
                          {rescheduleId === appt.id && (
                            <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-3">
                              <input
                                type="date"
                                aria-label="New appointment date"
                                value={rescheduleDate}
                                onChange={(e) => setRescheduleDate(e.target.value)}
                                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-mono-tabular"
                              />
                              <select
                                aria-label="New appointment slot"
                                value={rescheduleSlot}
                                onChange={(e) => setRescheduleSlot(e.target.value)}
                                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-mono-tabular"
                              >
                                {(doc?.availableSlots ?? ['09:30 AM', '11:00 AM', '03:00 PM']).map(
                                  (s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  )
                                )}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateState((prev) =>
                                    rescheduleAppointment(
                                      prev,
                                      appt.id,
                                      rescheduleDate,
                                      rescheduleSlot
                                    )
                                  );
                                  setRescheduleId(null);
                                }}
                                className="rounded bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white"
                              >
                                Save
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </CollapsibleCard>

              <CollapsibleCard
                title={t(language, 'scheduleVisitTitle')}
                isOpen={isCardOpen('pat_visits_book', true)}
                onToggle={() => handleToggleCard('pat_visits_book', true)}
              >
                <form onSubmit={onBookAppointment} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {state.doctors.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => {
                          setBookingDoctorId(doc.id);
                          setBookingSlot(doc.availableSlots[0] || '10:00 AM');
                        }}
                        className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                          bookingDoctorId === doc.id
                            ? 'border-teal-700 bg-teal-50/40'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <img
                          src={doc.photoUrl}
                          alt={doc.name}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-base font-semibold text-slate-900">
                            {doc.name}
                          </p>
                          <p className="truncate text-sm text-slate-600">{doc.specialty}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="focus-visit-date" className="block text-sm font-medium text-slate-700">
                        {t(language, 'selectDate')}
                      </label>
                      <input
                        id="focus-visit-date"
                        type="date"
                        required
                        value={bookingDate}
                        onChange={(e) => setBookingDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="focus-visit-slot" className="block text-sm font-medium text-slate-700">
                        {t(language, 'selectSlot')}
                      </label>
                      <select
                        id="focus-visit-slot"
                        value={bookingSlot}
                        onChange={(e) => setBookingSlot(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base font-mono-tabular"
                      >
                        {selectedBookingDoc.availableSlots.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="focus-visit-reason" className="block text-sm font-medium text-slate-700">
                      {t(language, 'visitReason')}
                    </label>
                    <input
                      id="focus-visit-reason"
                      type="text"
                      required
                      value={bookingReason}
                      onChange={(e) => setBookingReason(e.target.value)}
                      placeholder={t(language, 'visitReasonPlaceholder')}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-base font-semibold text-white hover:bg-teal-800"
                  >
                    {t(language, 'bookAppointmentBtn')}
                  </button>
                </form>
              </CollapsibleCard>
            </div>
          )}

          {/* SUBPAGE: DAILY CHECK-IN */}
          {activePage === 'checkin' && (
            <div className="space-y-5">
              <CollapsibleCard
                title={t(language, 'dailyCheckInTitle')}
                subtitle={t(language, 'dailyCheckInSubtitle')}
                isOpen={isCardOpen('pat_checkin_form', true)}
                onToggle={() => handleToggleCard('pat_checkin_form', true)}
              >
                <form onSubmit={onSubmitCheckIn} className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="focus-ci-symptoms" className="block text-sm font-medium text-slate-700">
                        {t(language, 'symptomsLabel')}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceNotice('');
                          startVoiceInput(
                            language,
                            (transcript) =>
                              setCiSymptoms((prev) => (prev ? `${prev} ${transcript}` : transcript)),
                            (msg) => setVoiceNotice(msg)
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Mic className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                        <span>{t(language, 'voiceInputBtn')}</span>
                      </button>
                    </div>
                    {voiceNotice && (
                      <p role="status" className="mt-1 text-sm font-medium text-amber-800">
                        {voiceNotice}
                      </p>
                    )}
                    <textarea
                      id="focus-ci-symptoms"
                      rows={2}
                      value={ciSymptoms}
                      onChange={(e) => setCiSymptoms(e.target.value)}
                      placeholder={t(language, 'symptomsPlaceholder')}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-base"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <div>
                      <label htmlFor="focus-ci-temp" className="block text-sm font-medium text-slate-700">
                        {t(language, 'tempLabel')}
                      </label>
                      <input
                        id="focus-ci-temp"
                        type="number"
                        step="0.1"
                        value={ciTemp}
                        onChange={(e) => setCiTemp(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-base font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="focus-ci-sys" className="block text-sm font-medium text-slate-700">
                        {t(language, 'systolicLabel')}
                      </label>
                      <input
                        id="focus-ci-sys"
                        type="number"
                        value={ciSystolic}
                        onChange={(e) => setCiSystolic(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-base font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="focus-ci-dia" className="block text-sm font-medium text-slate-700">
                        {t(language, 'diastolicLabel')}
                      </label>
                      <input
                        id="focus-ci-dia"
                        type="number"
                        value={ciDiastolic}
                        onChange={(e) => setCiDiastolic(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-base font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="focus-ci-sugar" className="block text-sm font-medium text-slate-700">
                        {t(language, 'sugarLabel')}
                      </label>
                      <input
                        id="focus-ci-sugar"
                        type="number"
                        value={ciSugar}
                        onChange={(e) => setCiSugar(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-base font-mono-tabular"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'good', label: t(language, 'moodGood') },
                        { id: 'fair', label: t(language, 'moodFair') },
                        { id: 'unwell', label: t(language, 'moodUnwell') },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setCiMood(m.id)}
                        className={`rounded-lg border py-2.5 text-base font-semibold ${
                          ciMood === m.id
                            ? 'border-teal-700 bg-teal-50 text-teal-800'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-teal-700 px-4 py-3 text-base font-semibold text-white hover:bg-teal-800"
                  >
                    {t(language, 'submitCheckInBtn')}
                  </button>
                  {ciFeedback && (
                    <div
                      role="status"
                      className={`rounded-lg border px-4 py-3 text-base font-semibold ${
                        ciFeedback.type === 'alert'
                          ? 'border-red-200 bg-red-50 text-red-800'
                          : 'border-teal-200 bg-teal-50 text-teal-900'
                      }`}
                    >
                      {ciFeedback.text}
                    </div>
                  )}
                </form>
              </CollapsibleCard>

              <CollapsibleCard
                title="Recent Check-Ins"
                isOpen={isCardOpen('pat_checkin_history', false)}
                onToggle={() => handleToggleCard('pat_checkin_history', false)}
              >
                <div className="divide-y divide-slate-100">
                  {patient.checkIns.slice(0, 5).map((ci) => (
                    <div key={ci.id} className="py-3">
                      <div className="flex items-center justify-between text-sm text-slate-500">
                        <span className="uppercase">{ci.channel}</span>
                        <span className="font-mono-tabular">{formatRelativeTime(ci.timestamp)}</span>
                      </div>
                      <p className="mt-1 text-base text-slate-800">{ci.symptoms}</p>
                      <p className="mt-0.5 text-sm font-mono-tabular text-slate-600">
                        BP {ci.systolicBP}/{ci.diastolicBP} · Sugar {ci.bloodSugar} · {ci.temperatureF}°F
                      </p>
                    </div>
                  ))}
                </div>
              </CollapsibleCard>
            </div>
          )}

          {/* SUBPAGE: RX DECODER */}
          {activePage === 'decoder' && (
            <CollapsibleCard
              title={t(language, 'decoderTitle')}
              subtitle={t(language, 'decoderSubtitle')}
              isOpen={isCardOpen('pat_decoder', true)}
              onToggle={() => handleToggleCard('pat_decoder', true)}
            >
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <form onSubmit={onDecodeRx} className="space-y-4 lg:col-span-6">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="focus-rx-text" className="block text-sm font-medium text-slate-700">
                        {t(language, 'decoderPasteLabel')}
                      </label>
                      <button
                        type="button"
                        onClick={() => setRxText(sampleRx)}
                        className="text-sm font-semibold text-teal-700 hover:underline"
                      >
                        {t(language, 'decoderSampleBtn')}
                      </button>
                    </div>
                    <textarea
                      id="focus-rx-text"
                      rows={5}
                      value={rxText}
                      onChange={(e) => setRxText(e.target.value)}
                      placeholder={t(language, 'decoderPastePlaceholder')}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-base"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>{rxImageName || t(language, 'chooseImage')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={onRxImageUpload}
                        className="sr-only"
                      />
                    </label>
                    {rxImageName && (
                      <button
                        type="button"
                        onClick={onClearRxImage}
                        className="text-sm text-slate-600 hover:text-slate-900"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={decoding || (!rxText.trim() && !rxImageName)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-base font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>{decoding ? t(language, 'decoding') : t(language, 'decodeBtn')}</span>
                  </button>
                  {decodeError && (
                    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                      {decodeError}
                    </div>
                  )}
                </form>

                <div className="lg:col-span-6 space-y-4">
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900">
                    {t(language, 'aiDisclaimer')}
                  </div>
                  {decodedResult && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {t(language, 'plainExplanation')}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setVoiceNotice('');
                            if (rxSpeaking) {
                              stopSpeaking();
                              setRxSpeaking(false);
                              return;
                            }
                            const res = speakText(decodedResult.plainExplanation, language);
                            if (res.ok) setRxSpeaking(true);
                            else if (res.friendlyMessage) setVoiceNotice(res.friendlyMessage);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-800"
                        >
                          {rxSpeaking ? (
                            <VolumeX className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Volume2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
                          )}
                          <span>
                            {rxSpeaking
                              ? t(language, 'stopReadingBtn')
                              : t(language, 'readAloudBtn')}
                          </span>
                        </button>
                      </div>
                      {voiceNotice && (
                        <p role="status" className="text-sm font-medium text-amber-800">
                          {voiceNotice}
                        </p>
                      )}
                      <p className="text-base leading-relaxed text-slate-700">
                        {decodedResult.plainExplanation}
                      </p>
                      {decodedResult.precautions.length > 0 && (
                        <div>
                          <h4 className="text-sm font-semibold text-slate-700">
                            {t(language, 'precautions')}
                          </h4>
                          <ul className="mt-1 list-disc pl-5 text-base text-slate-600 space-y-1">
                            {decodedResult.precautions.map((pr, idx) => (
                              <li key={idx}>{pr}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {decodedResult.medicines.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-sm font-bold text-slate-900">
                              {t(language, 'extractedMedicines')}
                            </h4>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateState((prev) =>
                                  addMedicationsFromDecoded(prev, patient.id, decodedResult.medicines)
                                );
                                setAddedMedsNotice(t(language, 'addedToRemindersMsg'));
                              }}
                              className="rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                            >
                              {t(language, 'addToPillReminders')}
                            </button>
                          </div>
                          {decodedResult.medicines.map((m, idx) => (
                            <div key={idx} className="rounded-lg border border-slate-200 p-3">
                              <p className="text-base font-semibold text-slate-900">
                                {m.name} ·{' '}
                                <span className="font-mono-tabular text-teal-700">{m.dose}</span>
                              </p>
                              <p className="text-sm text-slate-600">
                                <span className="capitalize">{m.timing}</span> · {m.timingDetail} ·{' '}
                                {m.durationDays}d
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                      {addedMedsNotice && (
                        <p role="status" className="text-sm font-semibold text-teal-700">
                          {addedMedsNotice}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </CollapsibleCard>
          )}
        </div>
      )}

      {showFullChart && (
        <FullChartModal
          patientName={patient.name}
          vitals={patient.vitalsHistory}
          language={language}
          onClose={() => setShowFullChart(false)}
        />
      )}
    </main>
  );
};
