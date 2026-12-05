import {
  Appointment,
  AuthSession,
  CheckInChannel,
  EscalationAlert,
  MediBridgeState,
  MedicalRecord,
  MedicationItem,
  OrderItemType,
  OrderStatus,
  Patient,
  RecoveryMilestone,
  SupplyOrder,
  UserRole,
  VitalReading,
} from '../types';

export interface ThresholdEvaluation {
  crossed: boolean;
  reasons: string[];
}

export function evaluateVitalThresholds(vital: {
  systolicBP: number;
  diastolicBP: number;
  bloodSugar: number;
  spo2?: number;
  temperatureF: number;
}): ThresholdEvaluation {
  const reasons: string[] = [];

  if (vital.systolicBP >= 175 || vital.diastolicBP >= 110) {
    reasons.push(`High BP (${vital.systolicBP}/${vital.diastolicBP} mmHg)`);
  } else if (vital.systolicBP <= 85) {
    reasons.push(`Low Systolic BP (${vital.systolicBP} mmHg)`);
  }

  if (vital.bloodSugar >= 280) {
    reasons.push(`High Blood Sugar (${vital.bloodSugar} mg/dL)`);
  } else if (vital.bloodSugar > 0 && vital.bloodSugar <= 65) {
    reasons.push(`Low Blood Sugar (${vital.bloodSugar} mg/dL)`);
  }

  if (typeof vital.spo2 === 'number' && vital.spo2 > 0 && vital.spo2 <= 91) {
    reasons.push(`Low SpO2 (${vital.spo2}%)`);
  }

  if (vital.temperatureF >= 102.0) {
    reasons.push(`High Fever (${vital.temperatureF.toFixed(1)}°F)`);
  }

  return {
    crossed: reasons.length > 0,
    reasons,
  };
}

export function evaluateMedicationEscalation(medications: MedicationItem[]): ThresholdEvaluation {
  const missedTwo = medications.filter((m) => m.missedConsecutive >= 2);
  if (missedTwo.length === 0) {
    return { crossed: false, reasons: [] };
  }
  return {
    crossed: true,
    reasons: missedTwo.map(
      (m) => `Missed ${m.missedConsecutive} consecutive doses of ${m.name} (${m.dose})`
    ),
  };
}

export function getPatientMissedDoseCount(patient: Patient): number {
  return patient.medications.reduce((sum, m) => sum + m.missedConsecutive, 0);
}

export function getLatestVitals(patient: Patient): VitalReading | null {
  if (patient.vitalsHistory.length === 0) return null;
  return patient.vitalsHistory[patient.vitalsHistory.length - 1];
}

export function calculateRecoveryProgress(milestones: RecoveryMilestone[]): number {
  if (milestones.length === 0) return 0;
  const done = milestones.filter((m) => m.completed).length;
  return Math.round((done / milestones.length) * 100);
}

export function canAccessRoleRoute(session: AuthSession | null, requiredRole: UserRole): boolean {
  if (!session) return false;
  return session.role === requiredRole;
}

export interface CheckInSubmissionInput {
  patientId: string;
  symptoms: string;
  temperatureF: number;
  systolicBP: number;
  diastolicBP: number;
  bloodSugar: number;
  spo2?: number;
  mood: 'good' | 'fair' | 'unwell';
  channel?: CheckInChannel;
  nowIso?: string;
}

export function applyDailyCheckIn(
  state: MediBridgeState,
  input: CheckInSubmissionInput
): { state: MediBridgeState; escalated: boolean; reasons: string[] } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const threshold = evaluateVitalThresholds({
    systolicBP: input.systolicBP,
    diastolicBP: input.diastolicBP,
    bloodSugar: input.bloodSugar,
    spo2: input.spo2,
    temperatureF: input.temperatureF,
  });

  const targetPatient = state.patients.find((p) => p.id === input.patientId);
  if (!targetPatient) {
    return { state, escalated: false, reasons: [] };
  }

  const latest = getLatestVitals(targetPatient);
  const newVital: VitalReading = {
    id: `vital-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    systolicBP: input.systolicBP,
    diastolicBP: input.diastolicBP,
    bloodSugar: input.bloodSugar,
    spo2: input.spo2 ?? latest?.spo2 ?? 97,
    temperatureF: input.temperatureF,
    heartRate: latest?.heartRate ?? 78,
    source: input.channel ?? 'app',
  };

  const newCheckIn = {
    id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    patientId: input.patientId,
    timestamp: nowIso,
    symptoms: input.symptoms.trim() || 'Routine daily check-in',
    temperatureF: input.temperatureF,
    systolicBP: input.systolicBP,
    diastolicBP: input.diastolicBP,
    bloodSugar: input.bloodSugar,
    mood: input.mood,
    channel: input.channel ?? 'app',
    flagged: threshold.crossed,
  };

  const patients = state.patients.map((p) => {
    if (p.id !== input.patientId) return p;
    return {
      ...p,
      lastUpdatedAt: nowIso,
      isCritical: threshold.crossed ? true : p.isCritical,
      riskLevel: threshold.crossed ? 'critical' : p.riskLevel,
      vitalsHistory: [...p.vitalsHistory, newVital],
      checkIns: [newCheckIn, ...p.checkIns],
    };
  });

  let escalations = state.escalations;
  if (threshold.crossed) {
    const alert: EscalationAlert = {
      id: `esc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      patientId: targetPatient.id,
      patientName: targetPatient.name,
      reason: `Threshold crossed: ${threshold.reasons.join(', ')}`,
      severity: 'critical',
      timestamp: nowIso,
      acknowledged: false,
    };
    escalations = [alert, ...state.escalations];
  }

  return {
    state: {
      ...state,
      patients,
      escalations,
    },
    escalated: threshold.crossed,
    reasons: threshold.reasons,
  };
}

export function markMedicationDose(
  state: MediBridgeState,
  patientId: string,
  medId: string,
  action: 'taken' | 'missed',
  nowIso: string = new Date().toISOString()
): { state: MediBridgeState; escalated: boolean; reasons: string[] } {
  const targetPatient = state.patients.find((p) => p.id === patientId);
  if (!targetPatient) {
    return { state, escalated: false, reasons: [] };
  }

  const updatedMeds = targetPatient.medications.map((m) => {
    if (m.id !== medId) return m;
    if (action === 'taken') {
      return {
        ...m,
        takenToday: true,
        missedToday: false,
        missedConsecutive: 0,
        streakDays: m.takenToday ? m.streakDays : m.streakDays + 1,
      };
    }
    return {
      ...m,
      takenToday: false,
      missedToday: true,
      missedConsecutive: m.missedConsecutive + 1,
      streakDays: 0,
    };
  });

  const medEval = evaluateMedicationEscalation(updatedMeds);

  const patients = state.patients.map((p) => {
    if (p.id !== patientId) return p;
    return {
      ...p,
      lastUpdatedAt: nowIso,
      medications: updatedMeds,
      isCritical: medEval.crossed ? true : p.isCritical,
      riskLevel: medEval.crossed ? 'critical' : p.riskLevel,
    };
  });

  let escalations = state.escalations;
  if (medEval.crossed) {
    const alert: EscalationAlert = {
      id: `esc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      patientId: targetPatient.id,
      patientName: targetPatient.name,
      reason: medEval.reasons.join('; '),
      severity: 'critical',
      timestamp: nowIso,
      acknowledged: false,
    };
    escalations = [alert, ...state.escalations];
  }

  return {
    state: {
      ...state,
      patients,
      escalations,
    },
    escalated: medEval.crossed,
    reasons: medEval.reasons,
  };
}

export function triggerPatientSOS(
  state: MediBridgeState,
  patientId: string,
  note?: string,
  nowIso: string = new Date().toISOString()
): MediBridgeState {
  const targetPatient = state.patients.find((p) => p.id === patientId);
  if (!targetPatient) return state;

  const alert: EscalationAlert = {
    id: `sos-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    patientId: targetPatient.id,
    patientName: targetPatient.name,
    reason: note?.trim()
      ? `Emergency SOS triggered by patient: ${note.trim()}`
      : 'Emergency SOS triggered by patient — immediate physician callback requested',
    severity: 'sos',
    timestamp: nowIso,
    acknowledged: false,
  };

  return {
    ...state,
    patients: state.patients.map((p) =>
      p.id === patientId
        ? { ...p, isCritical: true, riskLevel: 'critical', lastUpdatedAt: nowIso }
        : p
    ),
    escalations: [alert, ...state.escalations],
  };
}

export function acknowledgeEscalation(state: MediBridgeState, escalationId: string): MediBridgeState {
  return {
    ...state,
    escalations: state.escalations.map((e) =>
      e.id === escalationId ? { ...e, acknowledged: true } : e
    ),
  };
}

export function bookAppointment(
  state: MediBridgeState,
  input: {
    patientId: string;
    doctorId: string;
    date: string;
    slot: string;
    reason: string;
    channel?: 'video' | 'clinic' | 'chw_assisted';
  }
): MediBridgeState {
  const newAppt: Appointment = {
    id: `appt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    patientId: input.patientId,
    doctorId: input.doctorId,
    date: input.date,
    slot: input.slot,
    reason: input.reason.trim() || 'Follow-up consultation',
    status: 'scheduled',
    channel: input.channel ?? 'video',
  };
  return {
    ...state,
    appointments: [newAppt, ...state.appointments],
  };
}

export function rescheduleAppointment(
  state: MediBridgeState,
  appointmentId: string,
  newDate: string,
  newSlot: string
): MediBridgeState {
  return {
    ...state,
    appointments: state.appointments.map((a) =>
      a.id === appointmentId ? { ...a, date: newDate, slot: newSlot, status: 'scheduled' } : a
    ),
  };
}

export function cancelAppointment(state: MediBridgeState, appointmentId: string): MediBridgeState {
  return {
    ...state,
    appointments: state.appointments.map((a) =>
      a.id === appointmentId ? { ...a, status: 'cancelled' } : a
    ),
  };
}

export function createSupplyOrder(
  state: MediBridgeState,
  input: {
    patientId: string;
    doctorId: string;
    itemType: OrderItemType;
    itemName: string;
    instructions: string;
    nowIso?: string;
  }
): MediBridgeState {
  const order: SupplyOrder = {
    id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    patientId: input.patientId,
    doctorId: input.doctorId,
    itemType: input.itemType,
    itemName: input.itemName.trim(),
    instructions: input.instructions.trim(),
    status: 'Requested',
    createdAt: input.nowIso ?? new Date().toISOString(),
  };
  return {
    ...state,
    orders: [order, ...state.orders],
  };
}

export function advanceSupplyOrderStatus(state: MediBridgeState, orderId: string): MediBridgeState {
  const nextStatus: Record<OrderStatus, OrderStatus> = {
    Requested: 'Dispatched',
    Dispatched: 'Delivered',
    Delivered: 'Delivered',
  };
  return {
    ...state,
    orders: state.orders.map((o) =>
      o.id === orderId ? { ...o, status: nextStatus[o.status] } : o
    ),
  };
}

export function addMedicationsFromDecoded(
  state: MediBridgeState,
  patientId: string,
  meds: Array<{ name: string; dose: string; timing: MedicationItem['timing']; timingDetail: string; durationDays: number }>
): MediBridgeState {
  const created: MedicationItem[] = meds.map((m, idx) => ({
    id: `med-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    name: m.name,
    dose: m.dose,
    timing: m.timing,
    timingDetail: m.timingDetail,
    durationDays: m.durationDays || 7,
    takenToday: false,
    missedToday: false,
    missedConsecutive: 0,
    streakDays: 0,
  }));

  return {
    ...state,
    patients: state.patients.map((p) =>
      p.id === patientId ? { ...p, medications: [...created, ...p.medications] } : p
    ),
  };
}

export function addMedicalRecord(
  state: MediBridgeState,
  patientId: string,
  record: Omit<MedicalRecord, 'id' | 'patientId'>
): MediBridgeState {
  const newRecord: MedicalRecord = {
    ...record,
    id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    patientId,
  };
  return {
    ...state,
    patients: state.patients.map((p) =>
      p.id === patientId ? { ...p, records: [newRecord, ...p.records] } : p
    ),
  };
}

export function toggleRecordShare(
  state: MediBridgeState,
  patientId: string,
  recordId: string
): MediBridgeState {
  return {
    ...state,
    patients: state.patients.map((p) =>
      p.id === patientId
        ? {
            ...p,
            records: p.records.map((r) =>
              r.id === recordId ? { ...r, sharedWithDoctor: !r.sharedWithDoctor } : r
            ),
          }
        : p
    ),
  };
}

export function toggleRoadmapMilestone(
  state: MediBridgeState,
  patientId: string,
  milestoneId: string
): MediBridgeState {
  return {
    ...state,
    patients: state.patients.map((p) =>
      p.id === patientId
        ? {
            ...p,
            recoveryRoadmap: p.recoveryRoadmap.map((m) =>
              m.id === milestoneId ? { ...m, completed: !m.completed } : m
            ),
          }
        : p
    ),
  };
}

export function formatRelativeTime(isoString: string, nowMs: number = Date.now()): string {
  const diffMs = Math.max(0, nowMs - new Date(isoString).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
