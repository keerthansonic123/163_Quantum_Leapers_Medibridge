import { Language } from '../types';

export type AlertChannel = 'whatsapp' | 'sms' | 'both';
export type MessagingMode = 'demo' | 'phone' | 'provider';
export type AlertLogStatus = 'Queued' | 'Sent' | 'Delivered' | 'Failed' | 'Preview only';

export type DoctorRuleId =
  | 'doc_critical_moved'
  | 'doc_threshold_crossed'
  | 'doc_sos_pressed'
  | 'doc_missed_doses'
  | 'doc_missed_appointment';

export type PatientRuleId =
  | 'pat_missed_dose'
  | 'pat_missed_checkin'
  | 'pat_appt_reminder'
  | 'pat_missed_appt'
  | 'pat_doctor_update'
  | 'pat_reading_attention';

export type AlertTemplateId =
  | DoctorRuleId
  | PatientRuleId
  | 'manual_doctor_note'
  | 'manual_patient_note';

export interface UserMessagingProfile {
  userId: string;
  role: 'doctor' | 'patient';
  name: string;
  countryCode: string;
  phoneNumber: string;
  preferredLanguage: Language;
  preferredChannel: AlertChannel;
  consentGiven: boolean;
}

export interface AlertRuleToggle {
  id: DoctorRuleId | PatientRuleId;
  role: 'doctor' | 'patient';
  enabled: boolean;
  isCriticalBypassQuiet: boolean;
}

export interface MessagingSettings {
  mode: MessagingMode;
  providerEndpointFlag: boolean;
  fallbackToSms: boolean;
  quietHoursEnabled: boolean;
  quietStartHour: number; // 22 = 10 PM
  quietEndHour: number;   // 7  = 7 AM
  rules: Record<DoctorRuleId | PatientRuleId, boolean>;
}

export interface AlertLogEntry {
  id: string;
  timestamp: string;
  recipientId: string;
  recipientName: string;
  recipientPhone: string;
  recipientRole: 'doctor' | 'patient';
  channel: AlertChannel;
  effectiveChannel: 'whatsapp' | 'sms';
  language: Language;
  templateId: AlertTemplateId;
  messageBody: string;
  status: AlertLogStatus;
  mode: MessagingMode;
  isCritical: boolean;
  actionUrl?: string;
  errorReason?: string;
  parentLogId?: string;
  senderId?: string;
  senderName?: string;
  acknowledged?: boolean;
  acknowledgedAt?: string;
}

export type LayoutMode = 'focus' | 'full';

export interface AddonStoreState {
  profiles: Record<string, UserMessagingProfile>;
  settings: MessagingSettings;
  alertLogs: AlertLogEntry[];
  customRanges: Record<string, Partial<Record<HealthParamKey, PatientRangeOverride>>>;
  largerText: boolean;
  patientViewModes: Record<string, 'simple' | 'detailed'>;
  layoutModes?: Record<string, LayoutMode>;
  collapsedCards?: Record<string, Record<string, boolean>>;
}

export type HealthParamKey =
  | 'systolicBP'
  | 'diastolicBP'
  | 'fastingSugar'
  | 'postMealSugar'
  | 'hba1c'
  | 'heartRate'
  | 'temperatureF'
  | 'spo2'
  | 'bmi'
  | 'cholesterol'
  | 'hemoglobin'
  | 'creatinine';

export type HealthStatusLevel = 'green' | 'amber' | 'red';

export interface ReferenceRangeDef {
  key: HealthParamKey;
  medicalName: string;
  unit: string;
  minScale: number;
  maxScale: number;
  normalMin: number;
  normalMax: number;
  amberLowMin?: number;
  amberHighMax: number;
  plainNormalRange: string;
  category: 'vitals' | 'labs';
}

export interface PatientRangeOverride {
  normalMin: number;
  normalMax: number;
  amberLowMin?: number;
  amberHighMax: number;
}

export interface EvaluatedHealthParam {
  key: HealthParamKey;
  medicalName: string;
  displayValue: string;
  numericValue: number;
  unit: string;
  status: HealthStatusLevel;
  range: ReferenceRangeDef;
  effectiveNormalMin: number;
  effectiveNormalMax: number;
  effectiveAmberLowMin?: number;
  effectiveAmberHighMax: number;
  markerPercent: number;
  sourceLabel: string;
  recordedAt: string;
}

export interface SimpleExplanationContent {
  oneLiner: string;
  whatItMeans: string;
  whatToDo: string[];
  fromAi: boolean;
}
