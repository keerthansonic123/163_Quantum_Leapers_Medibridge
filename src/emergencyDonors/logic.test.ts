import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAlertDonorToday,
  canCreateRequestForMobile,
  canDonateBlood,
  evaluateDonorEligibility,
  expireStaleRequests,
  filterAndSortRequests,
  getFirstName,
  maskPhoneNumber,
  rankMatchingDonors,
  validateOrganPledge,
} from './logic';
import { DONATION_RULES_CONFIG } from './config';
import { BloodDonor, BloodRequest, EmergencyAlertRecord } from './types';

test('blood compatibility matrix enforces universal donor and recipient rules', () => {
  assert.equal(canDonateBlood('O-', 'AB+'), true);
  assert.equal(canDonateBlood('O-', 'A-'), true);
  assert.equal(canDonateBlood('O-', 'O-'), true);
  assert.equal(canDonateBlood('O+', 'O-'), false);
  assert.equal(canDonateBlood('A+', 'B+'), false);
  assert.equal(canDonateBlood('B-', 'AB+'), true);
  assert.equal(canDonateBlood('AB+', 'O+'), false);
  assert.equal(canDonateBlood('O-', 'unsure'), true);
});

test('donor eligibility enforces configurable donation gaps for men (3 mo) and women (4 mo)', () => {
  const now = new Date('2026-12-05T10:00:00.000Z');
  const allYes = {
    noFeverOrInfection: true,
    notPregnantOrBreastfeeding: true,
    noRecentProcedure6Months: true,
    noOngoingDisqualifyingTreatment: true,
  };

  // Male donated 2 months ago -> not eligible until 3 months after
  const maleRecent = evaluateDonorEligibility(
    { age: 29, sex: 'male', weightKg: 68, lastDonationDate: '2026-10-01' },
    allYes,
    DONATION_RULES_CONFIG,
    now
  );
  assert.equal(maleRecent.status, 'not_eligible');
  assert.equal(maleRecent.nextEligibleDate, '2027-01-01');

  // Male donated 3.5 months ago -> eligible
  const maleReady = evaluateDonorEligibility(
    { age: 29, sex: 'male', weightKg: 68, lastDonationDate: '2026-08-15' },
    allYes,
    DONATION_RULES_CONFIG,
    now
  );
  assert.equal(maleReady.status, 'eligible');

  // Female donated 3.5 months ago -> not eligible yet (4 month gap)
  const femaleRecent = evaluateDonorEligibility(
    { age: 29, sex: 'female', weightKg: 56, lastDonationDate: '2026-08-15' },
    allYes,
    DONATION_RULES_CONFIG,
    now
  );
  assert.equal(femaleRecent.status, 'not_eligible');
  assert.equal(femaleRecent.nextEligibleDate, '2026-12-15');

  // Ongoing treatment -> ask_doctor
  const askDoc = evaluateDonorEligibility(
    { age: 34, sex: 'male', weightKg: 70 },
    { ...allYes, noOngoingDisqualifyingTreatment: false },
    DONATION_RULES_CONFIG,
    now
  );
  assert.equal(askDoc.status, 'ask_doctor');

  // Underweight / minor -> not_eligible
  const underage = evaluateDonorEligibility(
    { age: 17, sex: 'male', weightKg: 42 },
    allYes,
    DONATION_RULES_CONFIG,
    now
  );
  assert.equal(underage.status, 'not_eligible');
  assert.equal(underage.reasons.length >= 2, true);
});

test('smart donor matching ranks exact match > compatible > same PIN/city > available > eligible', () => {
  const now = new Date('2026-12-05T10:00:00.000Z');
  const baseQ = {
    noFeverOrInfection: true,
    notPregnantOrBreastfeeding: true,
    noRecentProcedure6Months: true,
    noOngoingDisqualifyingTreatment: true,
  };
  const makeDonor = (overrides: Partial<BloodDonor>): BloodDonor => ({
    id: 'd',
    fullName: 'Test Donor',
    age: 30,
    sex: 'male',
    weightKg: 65,
    bloodGroup: 'A+',
    city: 'Bengaluru',
    area: 'Indiranagar',
    pinCode: '560038',
    mobile: '9000000001',
    mobileVerified: true,
    preferredLanguage: 'en',
    preferredChannel: 'whatsapp',
    availableNow: true,
    alertsPaused: false,
    availabilityRadiusKm: 10,
    eligibilityQuestions: baseQ,
    consentContact: true,
    consentPublicFirstName: true,
    createdAt: now.toISOString(),
    ...overrides,
  });

  const donors: BloodDonor[] = [
    makeDonor({ id: 'compat-same-pin', bloodGroup: 'O-', pinCode: '560038' }),
    makeDonor({ id: 'exact-other-city', bloodGroup: 'A+', city: 'Mysuru', pinCode: '570001' }),
    makeDonor({ id: 'exact-same-pin-avail', bloodGroup: 'A+', pinCode: '560038' }),
    makeDonor({ id: 'exact-same-pin-paused', bloodGroup: 'A+', pinCode: '560038', alertsPaused: true }),
    makeDonor({ id: 'incompatible', bloodGroup: 'B+', pinCode: '560038' }),
  ];

  const ranked = rankMatchingDonors(
    { bloodGroupNeeded: 'A+', city: 'Bengaluru', pinCode: '560038' },
    donors,
    DONATION_RULES_CONFIG,
    now
  );

  assert.equal(ranked.length, 4);
  assert.equal(ranked[0].donor.id, 'exact-same-pin-avail');
  assert.equal(ranked[1].donor.id, 'exact-same-pin-paused');
  assert.equal(ranked[2].donor.id, 'exact-other-city');
  assert.equal(ranked[3].donor.id, 'compat-same-pin');
});

test('rate limits enforce max 3 open requests per mobile/day and max 3 alerts per donor/day', () => {
  const now = new Date('2026-12-05T10:00:00.000Z');
  const makeReq = (id: string, status: BloodRequest['status']): BloodRequest => ({
    id,
    patientName: 'Test Patient',
    bloodGroupNeeded: 'O+',
    component: 'whole_blood',
    unitsNeeded: 1,
    urgency: 'urgent',
    hospitalName: 'Test Hospital',
    city: 'Bengaluru',
    pinCode: '560038',
    requesterName: 'Requester',
    requesterMobile: '+91 90000 11223',
    relationship: 'Brother',
    note: '',
    hospitalVerified: false,
    genuineConfirmed: true,
    status,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 86400000).toISOString(),
    notifiedDonorIds: [],
    confirmedResponses: [],
  });

  const threeOpen = [
    makeReq('r1', 'Open'),
    makeReq('r2', 'Donors notified'),
    makeReq('r3', 'Donor confirmed'),
  ];
  assert.equal(canCreateRequestForMobile(threeOpen, '9000011223', DONATION_RULES_CONFIG, now).allowed, false);

  const twoOpenOneCancelled = [
    makeReq('r1', 'Open'),
    makeReq('r2', 'Donors notified'),
    makeReq('r3', 'Cancelled'),
  ];
  assert.equal(canCreateRequestForMobile(twoOpenOneCancelled, '9000011223', DONATION_RULES_CONFIG, now).allowed, true);

  const alerts: EmergencyAlertRecord[] = [1, 2, 3].map((n) => ({
    id: `a-${n}`,
    requestId: `r-${n}`,
    donorId: 'donor-1',
    donorFirstName: 'Karthik',
    donorMaskedPhone: '+91 90*** **101',
    channel: 'whatsapp',
    effectiveChannel: 'whatsapp',
    language: 'en',
    messageBody: 'Test',
    status: 'Preview only',
    isCritical: false,
    bypassedQuietHours: false,
    timestamp: now.toISOString(),
  }));

  assert.equal(canAlertDonorToday(alerts, 'donor-1', DONATION_RULES_CONFIG, now), false);
  assert.equal(canAlertDonorToday(alerts, 'donor-2', DONATION_RULES_CONFIG, now), true);
});

test('organ pledge blocks minors (< 18) and Aadhaar-like numbers, requires family consent', () => {
  const minor = validateOrganPledge({
    fullName: 'Aarav Rao',
    age: 17,
    city: 'Bengaluru',
    mobile: '9000012345',
    allSuitableOrgans: true,
    organs: [],
    nextOfKinName: 'Suresh Rao',
    nextOfKinRelationship: 'Father',
    nextOfKinMobile: '9000012346',
    familyInformedConfirmed: true,
    consentChecked: true,
    typedSignature: 'Aarav Rao',
  });
  assert.equal(minor.valid, false);

  const withAadhaar = validateOrganPledge({
    fullName: 'Meera Nair',
    age: 32,
    city: 'Bengaluru',
    mobile: '9000012345',
    allSuitableOrgans: true,
    organs: [],
    nextOfKinName: 'Rajesh Nair',
    nextOfKinRelationship: 'Spouse',
    nextOfKinMobile: '9000012346',
    familyInformedConfirmed: true,
    consentChecked: true,
    typedSignature: 'Meera Nair',
    medicalNotes: 'ID 1234 5678 9012',
  });
  assert.equal(withAadhaar.valid, false);

  const valid = validateOrganPledge({
    fullName: 'Meera Nair',
    age: 32,
    city: 'Bengaluru',
    mobile: '9000012345',
    allSuitableOrgans: true,
    organs: [],
    nextOfKinName: 'Rajesh Nair',
    nextOfKinRelationship: 'Spouse',
    nextOfKinMobile: '9000012346',
    familyInformedConfirmed: true,
    consentChecked: true,
    typedSignature: 'Meera Nair',
  });
  assert.equal(valid.valid, true);
});

test('privacy helpers and stale request expiration work reliably', () => {
  assert.equal(getFirstName('Karthik Subramanian'), 'Karthik');
  assert.equal(maskPhoneNumber('+91 90000 00101'), '+91 90*** **101');

  const now = new Date('2026-12-05T12:00:00.000Z');
  const staleReq: BloodRequest = {
    id: 'req-stale',
    patientName: 'Suresh Kumar',
    bloodGroupNeeded: 'B+',
    component: 'whole_blood',
    unitsNeeded: 2,
    urgency: 'urgent',
    hospitalName: 'Victoria Hospital',
    city: 'Bengaluru',
    pinCode: '560002',
    requesterName: 'Ramesh',
    requesterMobile: '9000099999',
    relationship: 'Son',
    note: '',
    hospitalVerified: false,
    genuineConfirmed: true,
    status: 'Open',
    createdAt: '2026-12-03T10:00:00.000Z',
    expiresAt: '2026-12-04T10:00:00.000Z',
    notifiedDonorIds: [],
    confirmedResponses: [],
  };

  const expired = expireStaleRequests([staleReq], now);
  assert.equal(expired[0].status, 'Expired');

  const filtered = filterAndSortRequests(expired, {
    statusFilter: 'expired',
    bloodGroupFilter: 'all',
    cityQuery: 'bengaluru',
    urgencyFilter: 'all',
    sortBy: 'urgency',
  });
  assert.equal(filtered.length, 1);
});
