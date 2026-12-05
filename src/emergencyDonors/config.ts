import { BloodGroup, DonationRulesConfig, OrganItem, MedicalConditionItem } from './types';

/**
 * Single configurable file for donation gaps, eligibility bounds, rate limits,
 * blood compatibility matrix, and official public directory links.
 */
export const DONATION_RULES_CONFIG: DonationRulesConfig = {
  wholeBloodGapMonthsMen: 3,
  wholeBloodGapMonthsWomen: 4,
  wholeBloodGapMonthsOther: 4,
  plateletGapDays: 14,
  plasmaGapDays: 28,
  minAgeYears: 18,
  maxAgeYears: 65,
  minWeightKg: 45,
  recentProcedureMonths: 6,
  defaultRequestExpiryHours: 24,
  maxOpenRequestsPerMobilePerDay: 3,
  maxAlertsPerDonorPerDay: 3,
  quietStartHour: 22,
  quietEndHour: 7,
};

export const BLOOD_GROUPS: BloodGroup[] = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
];

/**
 * Red blood cell (whole blood) compatibility matrix:
 * Key = Recipient needed blood group
 * Value = Compatible donor blood groups (exact match listed first)
 */
export const COMPATIBLE_DONORS_BY_RECIPIENT: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-'],
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
};

/**
 * For display in the compatibility helper table: who each donor can give to.
 */
export const CAN_DONATE_TO_BY_DONOR: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

export const ORGAN_ITEMS: OrganItem[] = [
  'kidneys',
  'liver',
  'heart',
  'lungs',
  'pancreas',
  'intestines',
  'corneas',
  'skin',
  'bone',
  'heart_valves',
];

export const MEDICAL_CONDITION_ITEMS: MedicalConditionItem[] = [
  'diabetes',
  'hypertension',
  'heart_disease',
  'kidney_liver_disease',
  'cancer_history',
  'infections',
  'smoking_alcohol',
  'current_medicines',
  'allergies',
];

export const OFFICIAL_DIRECTORIES = {
  nottoUrl: 'https://notto.mohfw.gov.in/',
  nottoName: 'NOTTO — National Organ & Tissue Transplant Organisation (Govt. of India)',
  jeevasarthakatheUrl: 'https://jeevasarthakathe.karnataka.gov.in/',
  jeevasarthakatheName: 'Jeevasarthakathe — Karnataka State Organ Transplant Organisation',
  eraktkoshUrl: 'https://eraktkosh.mohfw.gov.in/',
  eraktkoshName: 'e-RaktKosh — National Blood Bank Directory (MoHFW)',
  redCrossUrl: 'https://indianredcross.org/',
  redCrossName: 'Indian Red Cross Society Blood Banks',
  hospitalPlaceholders: [
    {
      name: 'Victoria Hospital Blood Bank (BMCRI)',
      area: 'K.R. Market, Bengaluru 560002',
      helpline: '080-2670-1150 (Directory Placeholder)',
    },
    {
      name: 'St. John’s Medical College Blood Bank',
      area: 'Koramangala, Bengaluru 560034',
      helpline: '080-2206-5000 (Directory Placeholder)',
    },
    {
      name: 'Manipal Hospital Blood Centre',
      area: 'Old Airport Road, Bengaluru 560017',
      helpline: '080-2502-4444 (Directory Placeholder)',
    },
    {
      name: 'Sri Jayadeva Institute Blood Bank',
      area: 'Bannerghatta Road, Bengaluru 560069',
      helpline: '080-2297-7400 (Directory Placeholder)',
    },
  ],
};
