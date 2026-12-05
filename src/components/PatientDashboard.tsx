import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderHeart,
  Mic,
  Package,
  PhoneCall,
  Pill,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Language,
  MediBridgeState,
  RecordCategory,
} from '../types';
import { AddonStoreState } from '../types/addons';
import { t } from '../i18n/translations';
import { getTodayDateStr } from '../data/seedData';
import {
  addMedicalRecord,
  addMedicationsFromDecoded,
  applyDailyCheckIn,
  bookAppointment,
  calculateRecoveryProgress,
  cancelAppointment,
  formatRelativeTime,
  markMedicationDose,
  rescheduleAppointment,
  toggleRecordShare,
  toggleRoadmapMilestone,
  triggerPatientSOS,
} from '../utils/clinicalLogic';
import {
  decodePrescription,
  DecodedPrescriptionResponse,
  generateRecoveryRoadmap,
} from '../utils/aiClient';
import { SimpleHealthView } from './SimpleHealthView';
import {
  dispatchCheckInAlerts,
  dispatchMedicationAlerts,
  dispatchSosAlert,
} from '../services/alertEventHelpers';
import { speakText, startVoiceInput, stopSpeaking } from '../utils/voiceSupport';
import { getUserLayoutMode } from '../utils/addonStorage';
import { PatientFocusPage, PatientFocusView } from './PatientFocusView';

interface PatientDashboardProps {
  language: Language;
  patientId: string;
  state: MediBridgeState;
  onUpdateState: (updater: (prev: MediBridgeState) => MediBridgeState) => void;
  addonState?: AddonStoreState;
  onUpdateAddonState?: (updater: (prev: AddonStoreState) => AddonStoreState) => void;
  requestedTab?: PatientTab | null;
}

export type PatientTab = 'roadmap' | 'vitals' | 'visits' | 'decoder' | 'checkin' | 'records';

const SAMPLE_PRESCRIPTION = `Rx:
1. Tab Metformin SR 500 mg — 1 tablet once daily after breakfast for 30 days
2. Tab Amlodipine 5 mg — 1 tablet every morning at 8 AM for 30 days
3. Cap Atorvastatin 10 mg — 1 capsule at night before sleep for 30 days
Advice: Low salt diet, check fasting blood sugar weekly, 20 min walk daily.`;

export const PatientDashboard: React.FC<PatientDashboardProps> = ({
  language,
  patientId,
  state,
  onUpdateState,
  addonState,
  onUpdateAddonState,
  requestedTab,
}) => {
  const patient = state.patients.find((p) => p.id === patientId) ?? state.patients[0];
  const assignedDoctor =
    state.doctors.find((d) => d.id === patient.assignedDoctorId) ?? state.doctors[0];

  const [activeTab, setActiveTab] = useState<PatientTab>('roadmap');
  const [localViewMode, setLocalViewMode] = useState<'simple' | 'detailed'>('simple');
  const [voiceNotice, setVoiceNotice] = useState('');
  const [rxSpeaking, setRxSpeaking] = useState(false);

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);

  const viewMode: 'simple' | 'detailed' =
    addonState?.patientViewModes?.[patient.id] ?? localViewMode;

  const setViewMode = (mode: 'simple' | 'detailed') => {
    setLocalViewMode(mode);
    onUpdateAddonState?.((prev) => ({
      ...prev,
      patientViewModes: {
        ...prev.patientViewModes,
        [patient.id]: mode,
      },
    }));
  };

  // SOS Modal
  const [showSosModal, setShowSosModal] = useState(false);
  const [sosNote, setSosNote] = useState('');
  const [sosConfirmed, setSosConfirmed] = useState(false);

  // Roadmap AI
  const [roadmapLoading, setRoadmapLoading] = useState(false);
  const [roadmapError, setRoadmapError] = useState('');

  // Pill Escalation feedback
  const [pillAlert, setPillAlert] = useState('');

  // Doctor Visits
  const [bookingDoctorId, setBookingDoctorId] = useState(assignedDoctor.id);
  const [bookingDate, setBookingDate] = useState(getTodayDateStr());
  const [bookingSlot, setBookingSlot] = useState(assignedDoctor.availableSlots[0] || '09:30 AM');
  const [bookingReason, setBookingReason] = useState('');
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(getTodayDateStr());
  const [rescheduleSlot, setRescheduleSlot] = useState('11:00 AM');

  // Prescription Decoder
  const [rxText, setRxText] = useState('');
  const [rxImageBase64, setRxImageBase64] = useState<string | undefined>(undefined);
  const [rxImageMime, setRxImageMime] = useState<string | undefined>(undefined);
  const [rxImageName, setRxImageName] = useState('');
  const [decoding, setDecoding] = useState(false);
  const [decodeError, setDecodeError] = useState('');
  const [decodedResult, setDecodedResult] = useState<DecodedPrescriptionResponse | null>(null);
  const [addedMedsNotice, setAddedMedsNotice] = useState('');

  // Daily Check-in
  const [ciSymptoms, setCiSymptoms] = useState('');
  const [ciTemp, setCiTemp] = useState('98.6');
  const [ciSystolic, setCiSystolic] = useState('128');
  const [ciDiastolic, setCiDiastolic] = useState('82');
  const [ciSugar, setCiSugar] = useState('140');
  const [ciMood, setCiMood] = useState<'good' | 'fair' | 'unwell'>('good');
  const [ciFeedback, setCiFeedback] = useState<{ type: 'ok' | 'alert'; text: string } | null>(null);

  // Health Records Vault
  const [recCategoryFilter, setRecCategoryFilter] = useState<'all' | RecordCategory>('all');
  const [recTitle, setRecTitle] = useState('');
  const [recCategory, setRecCategory] = useState<RecordCategory>('reports');
  const [recSummary, setRecSummary] = useState('');
  const [recFileName, setRecFileName] = useState('');

  const recoveryProgress = useMemo(
    () => calculateRecoveryProgress(patient.recoveryRoadmap),
    [patient.recoveryRoadmap]
  );

  const pendingMedsCount = useMemo(
    () => patient.medications.filter((m) => !m.takenToday).length,
    [patient.medications]
  );

  const patientAppointments = useMemo(
    () => state.appointments.filter((a) => a.patientId === patient.id),
    [state.appointments, patient.id]
  );

  const patientOrders = useMemo(
    () => state.orders.filter((o) => o.patientId === patient.id),
    [state.orders, patient.id]
  );

  const filteredRecords = useMemo(() => {
    if (recCategoryFilter === 'all') return patient.records;
    return patient.records.filter((r) => r.category === recCategoryFilter);
  }, [patient.records, recCategoryFilter]);

  const sendBrowserReminder = (medName: string) => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        new Notification('MediBridge Pill Reminder', {
          body: `Updated dose status for ${medName}`,
        });
      } else if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }
  };

  const handleMarkMed = (medId: string, medName: string, action: 'taken' | 'missed') => {
    setPillAlert('');
    sendBrowserReminder(medName);
    const preview = markMedicationDose(state, patient.id, medId, action);
    onUpdateState((prev) => markMedicationDose(prev, patient.id, medId, action).state);
    if (onUpdateAddonState) {
      onUpdateAddonState((prevAddon) =>
        dispatchMedicationAlerts(prevAddon, state, patient, medName, action, preview.escalated)
      );
    }
    if (action === 'missed' && preview.escalated) {
      setPillAlert(t(language, 'autoEscalateNotice'));
    }
  };

  const handleRefreshRoadmap = async () => {
    setRoadmapLoading(true);
    setRoadmapError('');
    try {
      const res = await generateRecoveryRoadmap({
        patientName: patient.name,
        age: patient.age,
        diagnosis: patient.diagnosis,
        doctorNotes: patient.doctorNotes,
        targetLanguage: language,
      });
      onUpdateState((prev) => ({
        ...prev,
        patients: prev.patients.map((p) =>
          p.id === patient.id
            ? {
                ...p,
                recoveryRoadmap: res.milestones.map((m, idx) => ({
                  id: `rm-ai-${Date.now()}-${idx}`,
                  title: m.title,
                  timeframe: m.timeframe,
                  description: m.description,
                  completed: false,
                })),
              }
            : p
        ),
      }));
    } catch (err) {
      setRoadmapError(err instanceof Error ? err.message : 'Unable to generate roadmap.');
    } finally {
      setRoadmapLoading(false);
    }
  };

  const handleBookAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateState((prev) =>
      bookAppointment(prev, {
        patientId: patient.id,
        doctorId: bookingDoctorId,
        date: bookingDate,
        slot: bookingSlot,
        reason: bookingReason || 'Follow-up consultation',
        channel: patient.isRural ? 'chw_assisted' : 'video',
      })
    );
    setBookingReason('');
  };

  const handleRxImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRxImageName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const parts = result.split(',');
      if (parts.length === 2) {
        setRxImageMime(file.type || 'image/jpeg');
        setRxImageBase64(parts[1]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDecodePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    setDecodeError('');
    setAddedMedsNotice('');
    setDecoding(true);
    try {
      const result = await decodePrescription({
        textNote: rxText,
        imageBase64: rxImageBase64,
        imageMimeType: rxImageMime,
        targetLanguage: language,
      });
      setDecodedResult(result);
    } catch (err) {
      setDecodeError(err instanceof Error ? err.message : 'Failed to decode prescription.');
    } finally {
      setDecoding(false);
    }
  };

  const handleSubmitCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    const sys = Number(ciSystolic) || 120;
    const dia = Number(ciDiastolic) || 80;
    const sugar = Number(ciSugar) || 110;
    const temp = Number(ciTemp) || 98.6;

    const inputPayload = {
      patientId: patient.id,
      symptoms: ciSymptoms,
      temperatureF: temp,
      systolicBP: sys,
      diastolicBP: dia,
      bloodSugar: sugar,
      mood: ciMood,
      channel: 'app' as const,
    };

    const preview = applyDailyCheckIn(state, inputPayload);
    onUpdateState((prev) => applyDailyCheckIn(prev, inputPayload).state);
    if (onUpdateAddonState) {
      onUpdateAddonState((prevAddon) =>
        dispatchCheckInAlerts(prevAddon, state, patient, preview.escalated, preview.reasons)
      );
    }

    setCiFeedback(
      preview.escalated
        ? { type: 'alert', text: t(language, 'checkInEscalated') }
        : { type: 'ok', text: t(language, 'checkInSuccess') }
    );
    setCiSymptoms('');
  };

  const handleSaveRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTitle.trim()) return;
    onUpdateState((prev) =>
      addMedicalRecord(prev, patient.id, {
        title: recTitle.trim(),
        category: recCategory,
        date: getTodayDateStr(),
        summary: recSummary.trim() || 'Uploaded by patient',
        sharedWithDoctor: true,
        fileName: recFileName || undefined,
      })
    );
    setRecTitle('');
    setRecSummary('');
    setRecFileName('');
  };

  const handleSendSOS = () => {
    onUpdateState((prev) => triggerPatientSOS(prev, patient.id, sosNote));
    if (onUpdateAddonState) {
      onUpdateAddonState((prevAddon) => dispatchSosAlert(prevAddon, state, patient, sosNote));
    }
    setSosConfirmed(true);
    setSosNote('');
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
        className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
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
        className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
          viewMode === 'detailed'
            ? 'bg-slate-900 text-white'
            : 'text-slate-700 hover:text-slate-900'
        }`}
      >
        {t(language, 'detailedViewLabel')}
      </button>
    </div>
  );

  const selectedBookingDoc =
    state.doctors.find((d) => d.id === bookingDoctorId) ?? assignedDoctor;

  const layoutMode = getUserLayoutMode(addonState, patient.id);
  const requestedFocusPage: PatientFocusPage | null =
    requestedTab === 'vitals'
      ? 'numbers'
      : requestedTab
      ? (requestedTab as PatientFocusPage)
      : null;

  if (layoutMode === 'focus') {
    return (
      <>
        <PatientFocusView
          language={language}
          patient={patient}
          state={state}
          assignedDoctor={assignedDoctor}
          addonState={addonState}
          onUpdateState={onUpdateState}
          onUpdateAddonState={onUpdateAddonState}
          viewMode={viewMode}
          setViewMode={setViewMode}
          requestedPage={requestedFocusPage}
          onOpenSos={() => {
            setShowSosModal(true);
            setSosConfirmed(false);
          }}
          onMarkMed={handleMarkMed}
          pillAlert={pillAlert}
          onRefreshRoadmap={handleRefreshRoadmap}
          roadmapLoading={roadmapLoading}
          roadmapError={roadmapError}
          bookingDoctorId={bookingDoctorId}
          setBookingDoctorId={setBookingDoctorId}
          bookingDate={bookingDate}
          setBookingDate={setBookingDate}
          bookingSlot={bookingSlot}
          setBookingSlot={setBookingSlot}
          bookingReason={bookingReason}
          setBookingReason={setBookingReason}
          onBookAppointment={handleBookAppointment}
          rescheduleId={rescheduleId}
          setRescheduleId={setRescheduleId}
          rescheduleDate={rescheduleDate}
          setRescheduleDate={setRescheduleDate}
          rescheduleSlot={rescheduleSlot}
          setRescheduleSlot={setRescheduleSlot}
          rxText={rxText}
          setRxText={setRxText}
          sampleRx={SAMPLE_PRESCRIPTION}
          rxImageName={rxImageName}
          onRxImageUpload={handleRxImageUpload}
          onClearRxImage={() => {
            setRxImageBase64(undefined);
            setRxImageMime(undefined);
            setRxImageName('');
          }}
          onDecodeRx={handleDecodePrescription}
          decoding={decoding}
          decodeError={decodeError}
          decodedResult={decodedResult}
          addedMedsNotice={addedMedsNotice}
          setAddedMedsNotice={setAddedMedsNotice}
          ciSymptoms={ciSymptoms}
          setCiSymptoms={setCiSymptoms}
          ciTemp={ciTemp}
          setCiTemp={setCiTemp}
          ciSystolic={ciSystolic}
          setCiSystolic={setCiSystolic}
          ciDiastolic={ciDiastolic}
          setCiDiastolic={setCiDiastolic}
          ciSugar={ciSugar}
          setCiSugar={setCiSugar}
          ciMood={ciMood}
          setCiMood={setCiMood}
          ciFeedback={ciFeedback}
          onSubmitCheckIn={handleSubmitCheckIn}
          recCategoryFilter={recCategoryFilter}
          setRecCategoryFilter={setRecCategoryFilter}
          recTitle={recTitle}
          setRecTitle={setRecTitle}
          recCategory={recCategory}
          setRecCategory={setRecCategory}
          recSummary={recSummary}
          setRecSummary={setRecSummary}
          recFileName={recFileName}
          setRecFileName={setRecFileName}
          onSaveRecord={handleSaveRecord}
        />

        {showSosModal && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
          >
            <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-xl">
              <div className="flex items-center gap-2.5 text-red-700">
                <AlertOctagon className="h-6 w-6" aria-hidden="true" />
                <h3 className="text-lg font-bold text-slate-900">{t(language, 'sosTitle')}</h3>
              </div>
              <p className="mt-1.5 text-sm text-slate-600">{t(language, 'sosSubtitle')}</p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <a
                  href="tel:108"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-3 py-3 text-xs font-bold text-white hover:bg-red-700"
                >
                  <PhoneCall className="h-4 w-4" aria-hidden="true" />
                  <span>{t(language, 'call108')}</span>
                </a>
                <a
                  href="tel:112"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-xs font-bold text-red-800 hover:bg-red-100"
                >
                  <PhoneCall className="h-4 w-4" aria-hidden="true" />
                  <span>{t(language, 'call112')}</span>
                </a>
              </div>
              {!sosConfirmed ? (
                <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
                  <textarea
                    rows={2}
                    value={sosNote}
                    onChange={(e) => setSosNote(e.target.value)}
                    placeholder={t(language, 'sosNotePlaceholder')}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleSendSOS}
                    className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    {t(language, 'sendSosAlert')}
                  </button>
                </div>
              ) : (
                <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                  <span>{t(language, 'sosSentConfirmation')}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setShowSosModal(false)}
                className="mt-4 w-full rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t(language, 'closeLabel')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 pb-20 sm:px-6 lg:px-8 space-y-6">
      {/* Patient Care Header + Big SOS Button */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-teal-700">{t(language, 'patientGreeting')}</p>
          <h1 className="mt-0.5 text-2xl font-bold text-slate-900">{patient.name}</h1>
          <p className="mt-1 text-xs text-slate-600">
            {patient.diagnosis} · {assignedDoctor.name}
            {patient.assignedChwId && ` · ASHA: ${state.villageHealthWorker.name}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowSosModal(true);
            setSosConfirmed(false);
          }}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
        >
          <AlertOctagon className="h-5 w-5" aria-hidden="true" />
          <span>{t(language, 'sosButton')}</span>
        </button>
      </section>

      {/* In-app Pill Reminder Banner */}
      {pendingMedsCount > 0 && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs text-teal-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-2 font-medium">
            <Bell className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
            <span>
              {t(language, 'adherenceBanner')} ({pendingMedsCount})
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('roadmap')}
            className="text-left font-semibold text-teal-800 underline underline-offset-2 sm:text-right"
          >
            {t(language, 'pillRemindersTitle')}
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <nav
        aria-label="Patient sections"
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5"
      >
        {(
          [
            { id: 'roadmap', label: t(language, 'tabRoadmap'), icon: Pill },
            { id: 'vitals', label: t(language, 'tabVitalsLabs'), icon: Activity },
            { id: 'visits', label: t(language, 'tabVisits'), icon: Calendar },
            { id: 'decoder', label: t(language, 'tabDecoder'), icon: FileText },
            { id: 'checkin', label: t(language, 'tabCheckIn'), icon: ClipboardCheck },
            { id: 'records', label: t(language, 'tabRecords'), icon: FolderHeart },
          ] as Array<{ id: PatientTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ADDITIVE TAB: Vitals & Labs with Simple View (default) / Detailed View */}
      {activeTab === 'vitals' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{t(language, 'tabVitalsLabs')}</h2>
              <p className="mt-0.5 text-sm text-slate-600">{patient.diagnosis}</p>
            </div>
            {renderViewModeToggle()}
          </div>

          {viewMode === 'simple' ? (
            <SimpleHealthView
              patient={patient}
              language={language}
              customRanges={addonState?.customRanges[patient.id]}
            />
          ) : (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-base font-bold text-slate-900">Clinical Vitals History</h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                        <th className="py-2 pr-4">Date</th>
                        <th className="py-2 pr-4">BP (mmHg)</th>
                        <th className="py-2 pr-4">Blood Sugar (mg/dL)</th>
                        <th className="py-2 pr-4">SpO2 (%)</th>
                        <th className="py-2 pr-4">Temp (°F)</th>
                        <th className="py-2">Heart Rate (bpm)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono-tabular text-slate-800">
                      {[...patient.vitalsHistory].reverse().map((v, idx) => (
                        <tr key={idx}>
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

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-base font-bold text-slate-900">{t(language, 'recordsTitle')}</h3>
                <div className="mt-3 space-y-2.5">
                  {patient.records.map((rec) => (
                    <div key={rec.id} className="rounded-lg border border-slate-200 p-3.5">
                      <p className="text-xs font-mono-tabular text-slate-500">
                        {rec.date} · <span className="capitalize">{rec.category}</span>
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900">{rec.title}</p>
                      <p className="mt-1 text-sm text-slate-700">{rec.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 1: Recovery Roadmap + Pill Reminders + Supplies */}
      {activeTab === 'roadmap' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Recovery Roadmap Vertical Stepper */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {t(language, 'recoveryRoadmapTitle')}
                </h2>
                <p className="mt-0.5 text-xs font-mono-tabular text-slate-600">
                  {t(language, 'progressLabel')}: <strong>{recoveryProgress}%</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={roadmapLoading}
                onClick={handleRefreshRoadmap}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {roadmapLoading ? t(language, 'generatingRoadmap') : t(language, 'generateRoadmapBtn')}
                </span>
              </button>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-teal-700 transition-all"
                style={{ width: `${recoveryProgress}%` }}
              />
            </div>

            {roadmapError && (
              <p role="alert" className="mt-3 text-xs text-red-700">
                {roadmapError}
              </p>
            )}

            <ol className="mt-6 space-y-5">
              {patient.recoveryRoadmap.map((step, idx) => (
                <li key={step.id} className="relative flex gap-3.5">
                  {idx < patient.recoveryRoadmap.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="absolute left-3.5 top-8 h-[calc(100%-8px)] w-px bg-slate-200"
                    />
                  )}
                  <button
                    type="button"
                    aria-label={`Toggle milestone ${step.title}`}
                    onClick={() =>
                      onUpdateState((prev) => toggleRoadmapMilestone(prev, patient.id, step.id))
                    }
                    className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
                      step.completed
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-300 bg-white text-slate-600 hover:border-teal-700'
                    }`}
                  >
                    {step.completed ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                  </button>
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-sm font-semibold ${
                          step.completed ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {step.title}
                      </p>
                      <span className="text-xs font-mono-tabular text-teal-700 whitespace-nowrap shrink-0">
                        {step.timeframe}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Right Column: Pill Reminders & Prescribed Supplies */}
          <div className="space-y-6 lg:col-span-6">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  {t(language, 'pillRemindersTitle')}
                </h2>
                <span className="text-[11px] text-slate-500">{t(language, 'autoEscalateNotice')}</span>
              </div>

              {pillAlert && (
                <div
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                >
                  {pillAlert}
                </div>
              )}

              <div className="mt-4 space-y-3">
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
                        <p className="text-sm font-semibold text-slate-900">
                          {med.name} · <span className="font-mono-tabular text-slate-700">{med.dose}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          <span className="capitalize">{med.timing}</span> · {med.timingDetail} · {med.durationDays}d
                        </p>
                      </div>
                      <span className="text-xs font-mono-tabular font-medium text-teal-700">
                        {med.streakDays} {t(language, 'adherenceStreak')}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs">
                        {med.takenToday && (
                          <span className="font-semibold text-teal-700">{t(language, 'takenLabel')}</span>
                        )}
                        {med.missedToday && (
                          <span className="font-semibold text-red-700">
                            {t(language, 'missedLabel')} ({t(language, 'consecutiveMissedWarn')}:{' '}
                            {med.missedConsecutive})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleMarkMed(med.id, med.name, 'taken')}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            med.takenToday
                              ? 'bg-teal-700 text-white'
                              : 'border border-teal-700 bg-teal-50 text-teal-800 hover:bg-teal-100'
                          }`}
                        >
                          {t(language, 'markTaken')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMarkMed(med.id, med.name, 'missed')}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-800 transition-colors"
                        >
                          {t(language, 'markMissed')}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Doctor Prescribed Supplies & Labs */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900">
                  {t(language, 'yourOrdersTitle')}
                </h2>
              </div>
              <div className="mt-3 space-y-2.5">
                {patientOrders.length === 0 ? (
                  <p className="text-xs text-slate-500">No active supply or lab orders.</p>
                ) : (
                  patientOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">{ord.itemName}</p>
                        <p className="text-xs text-slate-600">{ord.instructions}</p>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                          ord.status === 'Delivered'
                            ? 'bg-teal-50 text-teal-800'
                            : ord.status === 'Dispatched'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: Doctor Visit Scheduling */}
      {activeTab === 'visits' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <h2 className="text-base font-bold text-slate-900">{t(language, 'scheduleVisitTitle')}</h2>
            <form onSubmit={handleBookAppointment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(language, 'selectDoctor')}
                </label>
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                        <p className="truncate text-xs font-semibold text-slate-900">{doc.name}</p>
                        <p className="truncate text-[11px] text-slate-600">{doc.specialty}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="visit-date" className="block text-xs font-medium text-slate-700">
                    {t(language, 'selectDate')}
                  </label>
                  <input
                    id="visit-date"
                    type="date"
                    required
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="visit-slot" className="block text-xs font-medium text-slate-700">
                    {t(language, 'selectSlot')}
                  </label>
                  <select
                    id="visit-slot"
                    value={bookingSlot}
                    onChange={(e) => setBookingSlot(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-900"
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
                <label htmlFor="visit-reason" className="block text-xs font-medium text-slate-700">
                  {t(language, 'visitReason')}
                </label>
                <input
                  id="visit-reason"
                  type="text"
                  required
                  value={bookingReason}
                  onChange={(e) => setBookingReason(e.target.value)}
                  placeholder={t(language, 'visitReasonPlaceholder')}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
              >
                {t(language, 'bookAppointmentBtn')}
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <h2 className="text-base font-bold text-slate-900">{t(language, 'upcomingVisitsTitle')}</h2>
            <div className="mt-4 space-y-3">
              {patientAppointments.length === 0 ? (
                <p className="text-xs text-slate-500">No appointments booked yet.</p>
              ) : (
                patientAppointments.map((appt) => {
                  const doc = state.doctors.find((d) => d.id === appt.doctorId);
                  return (
                    <div key={appt.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-mono-tabular text-slate-500">
                            {appt.date} · {appt.slot}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-slate-900">
                            {doc?.name ?? 'Doctor'}
                          </p>
                          <p className="text-xs text-slate-600">{appt.reason}</p>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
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
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {t(language, 'rescheduleBtn')}
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateState((prev) => cancelAppointment(prev, appt.id))}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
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
                            className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono-tabular"
                          />
                          <select
                            aria-label="New appointment slot"
                            value={rescheduleSlot}
                            onChange={(e) => setRescheduleSlot(e.target.value)}
                            className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono-tabular"
                          >
                            {(doc?.availableSlots ?? ['09:30 AM', '11:00 AM', '03:00 PM']).map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateState((prev) =>
                                rescheduleAppointment(prev, appt.id, rescheduleDate, rescheduleSlot)
                              );
                              setRescheduleId(null);
                            }}
                            className="rounded bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white"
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
          </section>
        </div>
      )}

      {/* TAB 3: Transcript Decoder & Prescription Planner */}
      {activeTab === 'decoder' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <h2 className="text-base font-bold text-slate-900">{t(language, 'decoderTitle')}</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {t(language, 'decoderSubtitle')}
            </p>

            <form onSubmit={handleDecodePrescription} className="mt-4 space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="rx-text" className="block text-xs font-medium text-slate-700">
                    {t(language, 'decoderPasteLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => setRxText(SAMPLE_PRESCRIPTION)}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    {t(language, 'decoderSampleBtn')}
                  </button>
                </div>
                <textarea
                  id="rx-text"
                  rows={5}
                  value={rxText}
                  onChange={(e) => setRxText(e.target.value)}
                  placeholder={t(language, 'decoderPastePlaceholder')}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="rx-image" className="block text-xs font-medium text-slate-700">
                  {t(language, 'decoderUploadLabel')}
                </label>
                <div className="mt-1.5 flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{rxImageName || t(language, 'chooseImage')}</span>
                    <input
                      id="rx-image"
                      type="file"
                      accept="image/*"
                      onChange={handleRxImageUpload}
                      className="sr-only"
                    />
                  </label>
                  {rxImageName && (
                    <button
                      type="button"
                      onClick={() => {
                        setRxImageBase64(undefined);
                        setRxImageMime(undefined);
                        setRxImageName('');
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={decoding || (!rxText.trim() && !rxImageBase64)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 transition-colors"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{decoding ? t(language, 'decoding') : t(language, 'decodeBtn')}</span>
              </button>
            </form>

            {decodeError && (
              <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                {decodeError}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
              {t(language, 'aiDisclaimer')}
            </div>

            {!decodedResult ? (
              <div className="mt-8 text-center text-sm text-slate-500">
                <FileText className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
                <p className="mt-2">{t(language, 'decoderSubtitle')}</p>
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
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
                        if (res.ok) {
                          setRxSpeaking(true);
                        } else if (res.friendlyMessage) {
                          setVoiceNotice(res.friendlyMessage);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      {rxSpeaking ? (
                        <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                      )}
                      <span>
                        {rxSpeaking ? t(language, 'stopReadingBtn') : t(language, 'readAloudBtn')}
                      </span>
                    </button>
                  </div>
                  {voiceNotice && (
                    <p role="status" className="mt-1.5 text-xs font-medium text-amber-800">
                      {voiceNotice}
                    </p>
                  )}
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                    {decodedResult.plainExplanation}
                  </p>
                </div>

                {decodedResult.precautions.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-slate-700">{t(language, 'precautions')}</h4>
                    <ul className="mt-1.5 list-disc pl-5 text-xs text-slate-600 space-y-1">
                      {decodedResult.precautions.map((pr, idx) => (
                        <li key={idx}>{pr}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {t(language, 'extractedMedicines')}
                    </h3>
                    {decodedResult.medicines.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateState((prev) =>
                            addMedicationsFromDecoded(prev, patient.id, decodedResult.medicines)
                          );
                          setAddedMedsNotice(t(language, 'addedToRemindersMsg'));
                        }}
                        className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        {t(language, 'addToPillReminders')}
                      </button>
                    )}
                  </div>

                  {addedMedsNotice && (
                    <p role="status" className="mt-2 text-xs font-medium text-teal-700">
                      {addedMedsNotice}
                    </p>
                  )}

                  <div className="mt-3 space-y-2">
                    {decodedResult.medicines.map((m, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 p-3">
                        <p className="text-sm font-semibold text-slate-900">
                          {m.name} · <span className="font-mono-tabular text-teal-700">{m.dose}</span>
                        </p>
                        <p className="text-xs text-slate-600">
                          <span className="capitalize">{m.timing}</span> · {m.timingDetail} · {m.durationDays} days
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: Daily Check-In Form */}
      {activeTab === 'checkin' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
            <h2 className="text-base font-bold text-slate-900">{t(language, 'dailyCheckInTitle')}</h2>
            <p className="mt-1 text-xs text-slate-600">{t(language, 'dailyCheckInSubtitle')}</p>

            <form onSubmit={handleSubmitCheckIn} className="mt-5 space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="ci-symptoms" className="block text-xs font-medium text-slate-700">
                    {t(language, 'symptomsLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceNotice('');
                      startVoiceInput(
                        language,
                        (transcript) => {
                          setCiSymptoms((prev) => (prev ? `${prev} ${transcript}` : transcript));
                        },
                        (msg) => setVoiceNotice(msg)
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Mic className="h-3 w-3 text-teal-700" aria-hidden="true" />
                    <span>{t(language, 'voiceInputBtn')}</span>
                  </button>
                </div>
                {voiceNotice && (
                  <p role="status" className="mt-1 text-xs font-medium text-amber-800">
                    {voiceNotice}
                  </p>
                )}
                <textarea
                  id="ci-symptoms"
                  rows={2}
                  value={ciSymptoms}
                  onChange={(e) => setCiSymptoms(e.target.value)}
                  placeholder={t(language, 'symptomsPlaceholder')}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label htmlFor="ci-temp" className="block text-xs font-medium text-slate-700">
                    {t(language, 'tempLabel')}
                  </label>
                  <input
                    id="ci-temp"
                    type="number"
                    step="0.1"
                    value={ciTemp}
                    onChange={(e) => setCiTemp(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="ci-sys" className="block text-xs font-medium text-slate-700">
                    {t(language, 'systolicLabel')}
                  </label>
                  <input
                    id="ci-sys"
                    type="number"
                    value={ciSystolic}
                    onChange={(e) => setCiSystolic(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="ci-dia" className="block text-xs font-medium text-slate-700">
                    {t(language, 'diastolicLabel')}
                  </label>
                  <input
                    id="ci-dia"
                    type="number"
                    value={ciDiastolic}
                    onChange={(e) => setCiDiastolic(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="ci-sugar" className="block text-xs font-medium text-slate-700">
                    {t(language, 'sugarLabel')}
                  </label>
                  <input
                    id="ci-sugar"
                    type="number"
                    value={ciSugar}
                    onChange={(e) => setCiSugar(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700">
                  {t(language, 'moodLabel')}
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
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
                      className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                        ciMood === m.id
                          ? 'border-teal-700 bg-teal-50 text-teal-800'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
              >
                {t(language, 'submitCheckInBtn')}
              </button>

              {ciFeedback && (
                <div
                  role="status"
                  className={`rounded-lg border px-4 py-3 text-xs font-semibold ${
                    ciFeedback.type === 'alert'
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-teal-200 bg-teal-50 text-teal-900'
                  }`}
                >
                  {ciFeedback.text}
                </div>
              )}
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900">Recent Check-Ins</h2>
              </div>
              {renderViewModeToggle()}
            </div>
            {viewMode === 'simple' ? (
              <div className="mt-4">
                <SimpleHealthView
                  patient={patient}
                  language={language}
                  customRanges={addonState?.customRanges[patient.id]}
                  filterCategory="vitals"
                />
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {patient.checkIns.slice(0, 5).map((ci) => (
                  <div key={ci.id} className="py-3">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="uppercase">{ci.channel}</span>
                      <span className="font-mono-tabular">{formatRelativeTime(ci.timestamp)}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-800">{ci.symptoms}</p>
                    <p className="mt-0.5 text-xs font-mono-tabular text-slate-600">
                      BP {ci.systolicBP}/{ci.diastolicBP} · Sugar {ci.bloodSugar} · {ci.temperatureF}°F
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: Personal Health Records Vault */}
      {activeTab === 'records' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <h2 className="text-base font-bold text-slate-900">{t(language, 'uploadRecordTitle')}</h2>
            <form onSubmit={handleSaveRecord} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="rec-title" className="block text-xs font-medium text-slate-700">
                  {t(language, 'recordTitleLabel')}
                </label>
                <input
                  id="rec-title"
                  type="text"
                  required
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  placeholder="e.g. Fasting Blood Sugar Report"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="rec-cat" className="block text-xs font-medium text-slate-700">
                  {t(language, 'recordCategoryLabel')}
                </label>
                <select
                  id="rec-cat"
                  value={recCategory}
                  onChange={(e) => setRecCategory(e.target.value as RecordCategory)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="reports">{t(language, 'catReports')}</option>
                  <option value="prescriptions">{t(language, 'catPrescriptions')}</option>
                  <option value="scans">{t(language, 'catScans')}</option>
                </select>
              </div>
              <div>
                <label htmlFor="rec-summary" className="block text-xs font-medium text-slate-700">
                  {t(language, 'recordSummaryLabel')}
                </label>
                <textarea
                  id="rec-summary"
                  rows={2}
                  value={recSummary}
                  onChange={(e) => setRecSummary(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(language, 'uploadFileOptional')}
                </label>
                <label className="mt-1 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{recFileName || 'Select PDF or Image'}</span>
                  <input
                    type="file"
                    onChange={(e) => setRecFileName(e.target.files?.[0]?.name || '')}
                    className="sr-only"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
              >
                {t(language, 'saveRecordBtn')}
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">{t(language, 'recordsTitle')}</h2>
              <div className="flex flex-wrap items-center gap-2">
                {renderViewModeToggle()}
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs">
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
              </div>
            </div>

            {viewMode === 'simple' && (
              <div className="mt-4">
                <SimpleHealthView
                  patient={patient}
                  language={language}
                  customRanges={addonState?.customRanges[patient.id]}
                  filterCategory="labs"
                />
              </div>
            )}

            <div className="mt-4 space-y-3">
              {filteredRecords.length === 0 ? (
                <p className="text-xs text-slate-500">No records in this category.</p>
              ) : (
                filteredRecords.map((rec) => (
                  <div key={rec.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono-tabular text-slate-500">
                          {rec.date} · <span className="capitalize">{rec.category}</span>
                          {rec.fileName && ` · ${rec.fileName}`}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900">{rec.title}</p>
                        <p className="mt-1 text-xs text-slate-600">{rec.summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => toggleRecordShare(prev, patient.id, rec.id))
                        }
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
          </section>
        </div>
      )}

      {/* SOS Emergency Modal */}
      {showSosModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-xl">
            <div className="flex items-center gap-2.5 text-red-700">
              <AlertOctagon className="h-6 w-6" aria-hidden="true" />
              <h3 className="text-lg font-bold text-slate-900">{t(language, 'sosTitle')}</h3>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">{t(language, 'sosSubtitle')}</p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <a
                href="tel:108"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-3 py-3 text-xs font-bold text-white hover:bg-red-700"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>{t(language, 'call108')}</span>
              </a>
              <a
                href="tel:112"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-xs font-bold text-red-800 hover:bg-red-100"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>{t(language, 'call112')}</span>
              </a>
            </div>

            {!sosConfirmed ? (
              <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
                <textarea
                  rows={2}
                  value={sosNote}
                  onChange={(e) => setSosNote(e.target.value)}
                  placeholder={t(language, 'sosNotePlaceholder')}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
                <button
                  type="button"
                  onClick={handleSendSOS}
                  className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  {t(language, 'sendSosAlert')}
                </button>
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                <span>{t(language, 'sosSentConfirmation')}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowSosModal(false)}
              className="mt-4 w-full rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t(language, 'closeLabel')}
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
