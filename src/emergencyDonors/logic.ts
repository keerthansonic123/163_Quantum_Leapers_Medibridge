import {
  COMPATIBLE_DONORS_BY_RECIPIENT,
  DONATION_RULES_CONFIG,
} from './config';
import {
  BloodDonor,
  BloodGroup,
  BloodRequest,
  DonationRulesConfig,
  DonorSex,
  EligibilityQuestions,
  EligibilityResult,
  EmergencyAlertRecord,
  NeededBloodGroup,
  OrganPledge,
  RankedDonorMatch,
} from './types';

export function getFirstName(fullName: string): string {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return 'Anonymous';
  return trimmed.split(/\s+/)[0];
}

export function normalizeMobile(mobile: string): string {
  return (mobile || '').replace(/[^0-9]/g, '').slice(-10);
}

export function maskPhoneNumber(mobile: string): string {
  const digits = normalizeMobile(mobile);
  if (digits.length < 4) return '+91 ***** ****';
  return `+91 ${digits.slice(0, 2)}*** **${digits.slice(-3)}`;
}

export function getCompatibleDonorGroups(needed: NeededBloodGroup): BloodGroup[] {
  if (needed === 'unsure') {
    return ['O-', 'O+', 'A+', 'B+'];
  }
  return COMPATIBLE_DONORS_BY_RECIPIENT[needed];
}

export function canDonateBlood(donorGroup: BloodGroup, needed: NeededBloodGroup): boolean {
  if (needed === 'unsure') {
    return donorGroup === 'O-' || donorGroup === 'O+';
  }
  return COMPATIBLE_DONORS_BY_RECIPIENT[needed].includes(donorGroup);
}

export function addMonthsIso(dateStr: string, months: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function getWholeBloodGapMonths(
  sex: DonorSex,
  config: DonationRulesConfig = DONATION_RULES_CONFIG
): number {
  if (sex === 'male') return config.wholeBloodGapMonthsMen;
  if (sex === 'female') return config.wholeBloodGapMonthsWomen;
  return config.wholeBloodGapMonthsOther;
}

export function evaluateDonorEligibility(
  input: {
    age: number;
    sex: DonorSex;
    weightKg: number;
    lastDonationDate?: string;
  },
  questions: EligibilityQuestions,
  config: DonationRulesConfig = DONATION_RULES_CONFIG,
  nowDate: Date = new Date()
): EligibilityResult {
  const reasons: string[] = [];
  let nextEligibleDate: string | undefined;

  if (Number.isNaN(input.age) || input.age < config.minAgeYears) {
    reasons.push(`Minimum age for blood donation is ${config.minAgeYears} years.`);
  } else if (input.age > config.maxAgeYears) {
    reasons.push(`Maximum age for routine blood donation is ${config.maxAgeYears} years.`);
  }

  if (Number.isNaN(input.weightKg) || input.weightKg < config.minWeightKg) {
    reasons.push(`Minimum weight required is ${config.minWeightKg} kg.`);
  }

  if (!questions.noFeverOrInfection) {
    reasons.push('Wait until any fever or active infection has fully recovered.');
  }

  if (!questions.notPregnantOrBreastfeeding) {
    reasons.push('Not eligible during pregnancy or active breastfeeding.');
  }

  if (!questions.noRecentProcedure6Months) {
    reasons.push(
      `Must wait at least ${config.recentProcedureMonths} months after surgery, tattoo, or piercing.`
    );
  }

  // Donation gap check
  if (input.lastDonationDate && /^\d{4}-\d{2}-\d{2}$/.test(input.lastDonationDate)) {
    const gapMonths = getWholeBloodGapMonths(input.sex, config);
    const eligibleAfter = addMonthsIso(input.lastDonationDate, gapMonths);
    const todayIso = nowDate.toISOString().slice(0, 10);
    if (eligibleAfter > todayIso) {
      reasons.push(
        `Donation gap of ${gapMonths} months not yet complete since ${input.lastDonationDate}.`
      );
      nextEligibleDate = eligibleAfter;
    }
  }

  if (reasons.length > 0) {
    return {
      status: 'not_eligible',
      reasons,
      nextEligibleDate,
    };
  }

  if (!questions.noOngoingDisqualifyingTreatment || questions.unsureMedicalCondition) {
    return {
      status: 'ask_doctor',
      reasons: [
        'Ongoing medication or medical treatment should be reviewed by a blood bank medical officer before donating.',
      ],
    };
  }

  return {
    status: 'eligible',
    reasons: [],
  };
}

export function estimateDistanceKm(
  requestCity: string,
  requestPin: string,
  donorCity: string,
  donorPin: string
): number {
  const cleanReqPin = (requestPin || '').replace(/[^0-9]/g, '');
  const cleanDonPin = (donorPin || '').replace(/[^0-9]/g, '');

  if (cleanReqPin.length === 6 && cleanDonPin.length === 6) {
    if (cleanReqPin === cleanDonPin) return 2;
    if (cleanReqPin.slice(0, 4) === cleanDonPin.slice(0, 4)) {
      const diff = Math.abs(Number(cleanReqPin.slice(4)) - Number(cleanDonPin.slice(4)));
      return Math.min(18, Math.max(3, Math.round(diff * 0.4) + 3));
    }
    if (cleanReqPin.slice(0, 3) === cleanDonPin.slice(0, 3)) {
      return 12;
    }
  }

  const normReqCity = (requestCity || '').trim().toLowerCase();
  const normDonCity = (donorCity || '').trim().toLowerCase();
  if (normReqCity && normDonCity && (normReqCity === normDonCity || normReqCity.includes(normDonCity) || normDonCity.includes(normReqCity))) {
    return 8;
  }

  return 35;
}

export function rankMatchingDonors(
  request: Pick<BloodRequest, 'bloodGroupNeeded' | 'city' | 'pinCode'>,
  donors: BloodDonor[],
  config: DonationRulesConfig = DONATION_RULES_CONFIG,
  nowDate: Date = new Date()
): RankedDonorMatch[] {
  const matches: RankedDonorMatch[] = [];

  for (const donor of donors) {
    if (!canDonateBlood(donor.bloodGroup, request.bloodGroupNeeded)) {
      continue;
    }

    const matchType: RankedDonorMatch['matchType'] =
      request.bloodGroupNeeded === 'unsure'
        ? 'universal_helper'
        : donor.bloodGroup === request.bloodGroupNeeded
        ? 'exact'
        : 'compatible';

    const dist = estimateDistanceKm(request.city, request.pinCode, donor.city, donor.pinCode);
    const sameCityOrPin =
      (Boolean(request.pinCode) && donor.pinCode === request.pinCode) ||
      (Boolean(request.city) &&
        donor.city.trim().toLowerCase() === request.city.trim().toLowerCase());

    const eligibility = evaluateDonorEligibility(
      {
        age: donor.age,
        sex: donor.sex,
        weightKg: donor.weightKg,
        lastDonationDate: donor.lastDonationDate,
      },
      donor.eligibilityQuestions,
      config,
      nowDate
    );

    // Weighted ranking: exact group > compatible > same city/PIN > availability > eligibility
    let score = 0;
    if (matchType === 'exact') score += 1000;
    else if (matchType === 'universal_helper' && donor.bloodGroup === 'O-') score += 900;
    else score += 500;

    if (donor.pinCode && request.pinCode && donor.pinCode === request.pinCode) score += 250;
    else if (sameCityOrPin) score += 180;

    if (donor.availableNow && !donor.alertsPaused) score += 100;
    if (eligibility.status === 'eligible') score += 60;
    else if (eligibility.status === 'ask_doctor') score += 20;

    // Slight tie-breaker by distance
    score -= Math.min(50, dist);

    matches.push({
      donor,
      matchType,
      sameCityOrPin,
      approximateDistanceKm: dist,
      eligibility,
      score,
    });
  }

  return matches.sort((a, b) => b.score - a.score);
}

export function isSameUtcDay(isoA: string, dateB: Date): boolean {
  return isoA.slice(0, 10) === dateB.toISOString().slice(0, 10);
}

export function countOpenRequestsForMobileToday(
  requests: BloodRequest[],
  mobile: string,
  nowDate: Date = new Date()
): number {
  const norm = normalizeMobile(mobile);
  if (!norm) return 0;
  return requests.filter(
    (r) =>
      normalizeMobile(r.requesterMobile) === norm &&
      isSameUtcDay(r.createdAt, nowDate) &&
      (r.status === 'Open' || r.status === 'Donors notified' || r.status === 'Donor confirmed')
  ).length;
}

export function canCreateRequestForMobile(
  requests: BloodRequest[],
  mobile: string,
  config: DonationRulesConfig = DONATION_RULES_CONFIG,
  nowDate: Date = new Date()
): { allowed: boolean; currentCount: number; maxPerDay: number } {
  const currentCount = countOpenRequestsForMobileToday(requests, mobile, nowDate);
  return {
    allowed: currentCount < config.maxOpenRequestsPerMobilePerDay,
    currentCount,
    maxPerDay: config.maxOpenRequestsPerMobilePerDay,
  };
}

export function countAlertsForDonorToday(
  alertLogs: EmergencyAlertRecord[],
  donorId: string,
  nowDate: Date = new Date()
): number {
  return alertLogs.filter(
    (a) =>
      a.donorId === donorId &&
      isSameUtcDay(a.timestamp, nowDate) &&
      (a.status === 'Sent' || a.status === 'Preview only' || a.status === 'Queued')
  ).length;
}

export function canAlertDonorToday(
  alertLogs: EmergencyAlertRecord[],
  donorId: string,
  config: DonationRulesConfig = DONATION_RULES_CONFIG,
  nowDate: Date = new Date()
): boolean {
  return countAlertsForDonorToday(alertLogs, donorId, nowDate) < config.maxAlertsPerDonorPerDay;
}

export function expireStaleRequests(
  requests: BloodRequest[],
  nowDate: Date = new Date()
): BloodRequest[] {
  const nowMs = nowDate.getTime();
  return requests.map((req) => {
    if (
      (req.status === 'Open' || req.status === 'Donors notified') &&
      new Date(req.expiresAt).getTime() <= nowMs
    ) {
      return { ...req, status: 'Expired' };
    }
    return req;
  });
}

export function validateOrganPledge(input: {
  fullName: string;
  age: number;
  city: string;
  mobile: string;
  allSuitableOrgans: boolean;
  organs: string[];
  nextOfKinName: string;
  nextOfKinRelationship: string;
  nextOfKinMobile: string;
  familyInformedConfirmed: boolean;
  consentChecked: boolean;
  typedSignature: string;
  medicalNotes?: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!input.fullName.trim()) {
    errors.push('Full name is required.');
  }
  if (Number.isNaN(input.age) || input.age < 18) {
    errors.push('You must be 18 years or older to register an organ donor pledge.');
  }
  if (!input.city.trim()) {
    errors.push('City is required.');
  }
  if (normalizeMobile(input.mobile).length < 10) {
    errors.push('A valid 10-digit mobile number is required.');
  }
  if (!input.allSuitableOrgans && input.organs.length === 0) {
    errors.push('Select at least one organ/tissue or choose "All suitable organs and tissues".');
  }
  if (!input.nextOfKinName.trim() || !input.nextOfKinRelationship.trim() || normalizeMobile(input.nextOfKinMobile).length < 10) {
    errors.push('Next of kin / witness name, relationship, and valid 10-digit mobile number are required.');
  }
  if (!input.familyInformedConfirmed) {
    errors.push('Please confirm that you have informed your family about your wish.');
  }
  if (!input.consentChecked) {
    errors.push('Please check the voluntary pledge consent box.');
  }
  if (!input.typedSignature.trim()) {
    errors.push('Please type your name as your signature.');
  }

  // Guard against accidentally entering Aadhaar (12 continuous digits) in medical notes
  const notes = input.medicalNotes || '';
  if (/\b\d{4}\s?\d{4}\s?\d{4}\b/.test(notes)) {
    errors.push('Do not enter Aadhaar or government ID numbers in the notes field.');
  }

  return { valid: errors.length === 0, errors };
}

export function generatePledgeCode(existingCount: number, nowDate: Date = new Date()): string {
  const year = nowDate.getUTCFullYear();
  const suffix = String(1000 + ((existingCount * 733 + nowDate.getTime() % 8999) % 8999)).padStart(4, '0');
  return `MB-ODP-${year}-${suffix}`;
}

const URGENCY_WEIGHT: Record<BloodRequest['urgency'], number> = {
  critical: 3,
  urgent: 2,
  planned: 1,
};

export function filterAndSortRequests(
  requests: BloodRequest[],
  options: {
    statusFilter: 'open' | 'fulfilled' | 'expired' | 'all';
    bloodGroupFilter: string;
    cityQuery: string;
    urgencyFilter: string;
    sortBy: 'urgency' | 'nearest';
    referenceCity?: string;
    referencePin?: string;
  }
): BloodRequest[] {
  const citySearch = options.cityQuery.trim().toLowerCase();

  const filtered = requests.filter((req) => {
    if (options.statusFilter === 'open') {
      if (
        req.status !== 'Open' &&
        req.status !== 'Donors notified' &&
        req.status !== 'Donor confirmed'
      ) {
        return false;
      }
    } else if (options.statusFilter === 'fulfilled') {
      if (req.status !== 'Fulfilled') return false;
    } else if (options.statusFilter === 'expired') {
      if (req.status !== 'Expired' && req.status !== 'Cancelled') return false;
    }

    if (options.bloodGroupFilter && options.bloodGroupFilter !== 'all') {
      if (req.bloodGroupNeeded !== options.bloodGroupFilter) return false;
    }

    if (options.urgencyFilter && options.urgencyFilter !== 'all') {
      if (req.urgency !== options.urgencyFilter) return false;
    }

    if (citySearch) {
      const hay = `${req.city} ${req.pinCode} ${req.hospitalName}`.toLowerCase();
      if (!hay.includes(citySearch)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (options.sortBy === 'nearest') {
      const dA = estimateDistanceKm(
        a.city,
        a.pinCode,
        options.referenceCity || 'Bengaluru',
        options.referencePin || '560038'
      );
      const dB = estimateDistanceKm(
        b.city,
        b.pinCode,
        options.referenceCity || 'Bengaluru',
        options.referencePin || '560038'
      );
      if (dA !== dB) return dA - dB;
    }
    const uDiff = URGENCY_WEIGHT[b.urgency] - URGENCY_WEIGHT[a.urgency];
    if (uDiff !== 0) return uDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function isPledgeActive(pledge: OrganPledge): boolean {
  return pledge.status === 'active';
}
