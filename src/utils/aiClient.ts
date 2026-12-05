import { Language, MedicationItem, Patient } from '../types';

export interface PatientSummaryResponse {
  summary: string;
  trendFlag: 'worsening' | 'stable' | 'improving';
  keyRisks: string[];
  nextActions: string[];
}

export interface DecodedPrescriptionResponse {
  plainExplanation: string;
  medicines: Array<{
    name: string;
    dose: string;
    timing: MedicationItem['timing'];
    timingDetail: string;
    durationDays: number;
  }>;
  precautions: string[];
}

export interface RoadmapStepOutput {
  title: string;
  timeframe: string;
  description: string;
}

export async function fetchPatientSummary(
  patient: Patient,
  language: Language
): Promise<PatientSummaryResponse> {
  const res = await fetch('/api/ai/summarise-patient', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      patientName: patient.name,
      age: patient.age,
      diagnosis: patient.diagnosis,
      chronicConditions: patient.chronicConditions,
      vitalsHistory: patient.vitalsHistory,
      medications: patient.medications,
      checkIns: patient.checkIns,
      records: patient.records,
      language,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to summarise patient history');
  }
  return data as PatientSummaryResponse;
}

export async function decodePrescription(params: {
  textNote: string;
  imageBase64?: string;
  imageMimeType?: string;
  targetLanguage: Language;
}): Promise<DecodedPrescriptionResponse> {
  const res = await fetch('/api/ai/decode-prescription', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to decode prescription');
  }
  return data as DecodedPrescriptionResponse;
}

export async function generateRecoveryRoadmap(params: {
  patientName: string;
  age: number;
  diagnosis: string;
  doctorNotes: string;
  targetLanguage: Language;
}): Promise<{ milestones: RoadmapStepOutput[] }> {
  const res = await fetch('/api/ai/recovery-roadmap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to generate recovery roadmap');
  }
  return data as { milestones: RoadmapStepOutput[] };
}
