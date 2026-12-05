import { Language } from '../types';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
export type NeededBloodGroup = BloodGroup | 'unsure';
export type BloodComponent = 'whole_blood' | 'platelets' | 'plasma';
export type RequestUrgency = 'critical' | 'urgent' | 'planned';
export type RequestStatus =
  | 'Open'
  | 'Donors notified'
  | 'Donor confirmed'
  | 'Fulfilled'
  | 'Expired'
  | 'Cancelled';

export type DonorSex = 'male' | 'female' | 'other';
export type ContactChannel = 'whatsapp' | 'sms' | 'both';
export type PledgeType = 'after_death' | 'living_donor' | 'both';

export type OrganItem =
  | 'kidneys'
  | 'liver'
  | 'heart'
  | 'lungs'
  | 'pancreas'
  | 'intestines'
  | 'corneas'
  | 'skin'
  | 'bone'
  | 'heart_valves';

export type MedicalConditionItem =
  | 'diabetes'
  | 'hypertension'
  | 'heart_disease'
  | 'kidney_liver_disease'
  | 'cancer_history'
  | 'infections'
  | 'smoking_alcohol'
  | 'current_medicines'
  | 'allergies';

export interface DonationRulesConfig {
  wholeBloodGapMonthsMen: number;
  wholeBloodGapMonthsWomen: number;
  wholeBloodGapMonthsOther: number;
  plateletGapDays: number;
  plasmaGapDays: number;
  minAgeYears: number;
  maxAgeYears: number;
  minWeightKg: number;
  recentProcedureMonths: number;
  defaultRequestExpiryHours: number;
  maxOpenRequestsPerMobilePerDay: number;
  maxAlertsPerDonorPerDay: number;
  quietStartHour: number;
  quietEndHour: number;
}

export interface EligibilityQuestions {
  noFeverOrInfection: boolean;
  notPregnantOrBreastfeeding: boolean;
  noRecentProcedure6Months: boolean;
  noOngoingDisqualifyingTreatment: boolean;
  unsureMedicalCondition?: boolean;
}

export type EligibilityStatus = 'eligible' | 'not_eligible' | 'ask_doctor';

export interface EligibilityResult {
  status: EligibilityStatus;
  reasons: string[];
  nextEligibleDate?: string; // YYYY-MM-DD
}

export interface BloodDonor {
  id: string;
  fullName: string;
  age: number;
  sex: DonorSex;
  weightKg: number;
  bloodGroup: BloodGroup;
  city: string;
  area: string;
  pinCode: string;
  mobile: string;
  mobileVerified: boolean;
  preferredLanguage: Language;
  preferredChannel: ContactChannel;
  lastDonationDate?: string; // YYYY-MM-DD
  availableNow: boolean;
  alertsPaused: boolean;
  availabilityRadiusKm: number;
  eligibilityQuestions: EligibilityQuestions;
  consentContact: boolean;
  consentPublicFirstName: boolean;
  createdAt: string;
}

export interface DonorResponse {
  id: string;
  donorId: string;
  donorFirstName: string;
  donorBloodGroup: BloodGroup;
  donorArea: string;
  donorMobile: string; // revealed ONLY after donor accepts
  approximateDistanceKm: number;
  confirmedTime: string;
  confirmedPlace: string;
  respondedAt: string;
  contactRevealed?: boolean;
}

export interface BloodRequest {
  id: string;
  patientName: string;
  bloodGroupNeeded: NeededBloodGroup;
  component: BloodComponent;
  unitsNeeded: number;
  urgency: RequestUrgency;
  hospitalName: string;
  city: string;
  pinCode: string;
  geoCoords?: { lat: number; lng: number };
  requesterName: string;
  requesterMobile: string;
  relationship: string;
  note: string;
  hospitalOrDoctorRef?: string;
  hospitalVerified: boolean;
  genuineConfirmed: boolean;
  status: RequestStatus;
  createdAt: string;
  expiresAt: string;
  notifiedDonorIds: string[];
  confirmedResponses: DonorResponse[];
  completedAt?: string;
}

export interface OrganPledge {
  id: string;
  pledgeCode: string;
  fullName: string;
  age: number;
  sex: DonorSex;
  bloodGroup: BloodGroup;
  city: string;
  mobile: string;
  email?: string;
  preferredLanguage: Language;
  pledgeType: PledgeType;
  allSuitableOrgans: boolean;
  organs: OrganItem[];
  medicalConditions: MedicalConditionItem[];
  medicalNotes: string;
  nextOfKinName: string;
  nextOfKinRelationship: string;
  nextOfKinMobile: string;
  familyInformedConfirmed: boolean;
  consentChecked: boolean;
  typedSignature: string;
  signedDate: string; // YYYY-MM-DD
  status: 'active' | 'withdrawn';
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyAlertRecord {
  id: string;
  requestId: string;
  donorId: string;
  donorFirstName: string;
  donorMaskedPhone: string;
  channel: ContactChannel;
  effectiveChannel: 'whatsapp' | 'sms';
  language: Language;
  messageBody: string;
  status: 'Preview only' | 'Sent' | 'Queued' | 'Blocked (Daily Cap)' | 'Blocked (Quiet Hours)';
  isCritical: boolean;
  bypassedQuietHours: boolean;
  timestamp: string;
}

export interface AbuseReport {
  id: string;
  targetType: 'request' | 'donor';
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string;
  createdAt: string;
}

export interface RankedDonorMatch {
  donor: BloodDonor;
  matchType: 'exact' | 'compatible' | 'universal_helper';
  sameCityOrPin: boolean;
  approximateDistanceKm: number;
  eligibility: EligibilityResult;
  score: number;
}
