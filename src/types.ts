export type Language = 'en' | 'hi' | 'kn' | 'ta' | 'te';

export type UserRole = 'doctor' | 'patient';

export interface AuthSession {
  role: UserRole;
  userId: string;
}

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  hospital: string;
  experienceYears: number;
  languages: string[];
  email: string;
  phone: string;
  password: string;
  photoUrl: string;
  availableSlots: string[];
  preferredLanguage?: Language;
  alertChannel?: 'whatsapp' | 'sms' | 'both';
  alertConsent?: boolean;
}

export interface VillageHealthWorker {
  id: string;
  name: string;
  roleTitle: string;
  villageCluster: string;
  phone: string;
  photoUrl: string;
  assignedPatientIds: string[];
}

export interface VitalReading {
  id: string;
  timestamp: string;
  systolicBP: number;
  diastolicBP: number;
  bloodSugar: number; // mg/dL
  spo2: number; // %
  temperatureF: number;
  heartRate: number;
  source: 'app' | 'whatsapp' | 'sms' | 'chw';
}

export type MedTiming = 'morning' | 'afternoon' | 'evening' | 'night';

export interface MedicationItem {
  id: string;
  name: string;
  dose: string;
  timing: MedTiming;
  timingDetail: string;
  durationDays: number;
  takenToday: boolean;
  missedToday: boolean;
  missedConsecutive: number;
  streakDays: number;
}

export type CheckInChannel = 'app' | 'whatsapp' | 'sms';

export interface CheckInEntry {
  id: string;
  patientId: string;
  timestamp: string;
  symptoms: string;
  temperatureF: number;
  systolicBP: number;
  diastolicBP: number;
  bloodSugar: number;
  mood: 'good' | 'fair' | 'unwell';
  channel: CheckInChannel;
  flagged: boolean;
}

export type RecordCategory = 'reports' | 'prescriptions' | 'scans';

export interface MedicalRecord {
  id: string;
  patientId: string;
  title: string;
  category: RecordCategory;
  date: string;
  summary: string;
  sharedWithDoctor: boolean;
  fileName?: string;
  fileDataUrl?: string;
}

export type OrderItemType = 'medicine' | 'lab_test' | 'equipment';
export type OrderStatus = 'Requested' | 'Dispatched' | 'Delivered';

export interface SupplyOrder {
  id: string;
  patientId: string;
  doctorId: string;
  itemType: OrderItemType;
  itemName: string;
  instructions: string;
  status: OrderStatus;
  createdAt: string;
}

export interface RecoveryMilestone {
  id: string;
  title: string;
  timeframe: string;
  description: string;
  completed: boolean;
}

export type RiskLevel = 'critical' | 'moderate' | 'stable';

export interface Patient {
  id: string;
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  villageOrCity: string;
  isRural: boolean;
  preferredChannel: 'app' | 'whatsapp' | 'sms';
  phone: string;
  email: string;
  password: string;
  assignedDoctorId: string;
  assignedChwId?: string;
  diagnosis: string;
  chronicConditions: string[];
  doctorNotes: string;
  isCritical: boolean;
  riskLevel: RiskLevel;
  lastUpdatedAt: string;
  vitalsHistory: VitalReading[];
  medications: MedicationItem[];
  checkIns: CheckInEntry[];
  records: MedicalRecord[];
  recoveryRoadmap: RecoveryMilestone[];
  aiClinicalSummary?: string;
  aiClinicalFlag?: 'worsening' | 'stable' | 'improving';
  preferredLanguage?: Language;
  alertChannel?: 'whatsapp' | 'sms' | 'both';
  alertConsent?: boolean;
}

export type AppointmentStatus = 'scheduled' | 'completed' | 'cancelled';

export interface Appointment {
  id: string;
  patientId: string;
  doctorId: string;
  date: string; // YYYY-MM-DD
  slot: string; // e.g. "09:30 AM"
  reason: string;
  status: AppointmentStatus;
  channel: 'video' | 'clinic' | 'chw_assisted';
}

export interface EscalationAlert {
  id: string;
  patientId: string;
  patientName: string;
  reason: string;
  severity: 'critical' | 'sos';
  timestamp: string;
  acknowledged: boolean;
}

export interface MediBridgeState {
  doctors: Doctor[];
  villageHealthWorker: VillageHealthWorker;
  patients: Patient[];
  appointments: Appointment[];
  orders: SupplyOrder[];
  escalations: EscalationAlert[];
}
