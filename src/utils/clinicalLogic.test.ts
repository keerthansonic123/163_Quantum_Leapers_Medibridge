import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../data/seedData';
import {
  applyDailyCheckIn,
  bookAppointment,
  calculateRecoveryProgress,
  canAccessRoleRoute,
  cancelAppointment,
  createSupplyOrder,
  advanceSupplyOrderStatus,
  evaluateVitalThresholds,
  markMedicationDose,
  rescheduleAppointment,
  triggerPatientSOS,
} from './clinicalLogic';

test('seeded data includes 8 patients, 2 doctors, and 1 village health worker', () => {
  const state = createInitialSeedState();
  assert.equal(state.patients.length, 8);
  assert.equal(state.doctors.length, 2);
  assert.equal(state.villageHealthWorker.name, 'Sunita Devi');
});

test('evaluateVitalThresholds detects high BP, high sugar, low SpO2, and high fever', () => {
  const normal = evaluateVitalThresholds({
    systolicBP: 120,
    diastolicBP: 80,
    bloodSugar: 110,
    spo2: 98,
    temperatureF: 98.4,
  });
  assert.equal(normal.crossed, false);

  const critical = evaluateVitalThresholds({
    systolicBP: 182,
    diastolicBP: 112,
    bloodSugar: 310,
    spo2: 90,
    temperatureF: 102.8,
  });
  assert.equal(critical.crossed, true);
  assert.equal(critical.reasons.length, 4);
});

test('daily check-in crossing threshold automatically moves stable patient to critical care and adds alert', () => {
  const initial = createInitialSeedState();
  const stablePatientId = 'pat-3'; // Aravind Kulkarni starts non-critical
  const before = initial.patients.find((p) => p.id === stablePatientId)!;
  assert.equal(before.isCritical, false);

  const result = applyDailyCheckIn(initial, {
    patientId: stablePatientId,
    symptoms: 'Severe headache and chest tightness',
    temperatureF: 99.0,
    systolicBP: 185,
    diastolicBP: 114,
    bloodSugar: 295,
    mood: 'unwell',
    channel: 'app',
    nowIso: '2026-12-05T10:00:00.000Z',
  });

  assert.equal(result.escalated, true);
  const after = result.state.patients.find((p) => p.id === stablePatientId)!;
  assert.equal(after.isCritical, true);
  assert.equal(after.riskLevel, 'critical');
  assert.equal(result.state.escalations[0].patientId, stablePatientId);
  assert.ok(result.state.escalations[0].reason.includes('Threshold crossed'));
});

test('missing 2 consecutive medication doses automatically escalates patient to critical care', () => {
  const initial = createInitialSeedState();
  const patientId = 'pat-3';
  const medId = 'm-301';

  // Miss 1st dose -> not escalated yet
  const firstMiss = markMedicationDose(initial, patientId, medId, 'missed', '2026-12-05T08:00:00.000Z');
  assert.equal(firstMiss.escalated, false);
  assert.equal(firstMiss.state.patients.find((p) => p.id === patientId)!.isCritical, false);

  // Miss 2nd consecutive dose -> auto-escalated!
  const secondMiss = markMedicationDose(firstMiss.state, patientId, medId, 'missed', '2026-12-05T20:00:00.000Z');
  assert.equal(secondMiss.escalated, true);
  const escalatedPatient = secondMiss.state.patients.find((p) => p.id === patientId)!;
  assert.equal(escalatedPatient.isCritical, true);
  assert.equal(escalatedPatient.riskLevel, 'critical');
  assert.equal(secondMiss.state.escalations[0].patientId, patientId);
  assert.ok(secondMiss.state.escalations[0].reason.includes('2 consecutive doses'));
});

test('marking medication taken increments adherence streak and resets consecutive misses', () => {
  const initial = createInitialSeedState();
  const res = markMedicationDose(initial, 'pat-1', 'm-102', 'taken');
  const med = res.state.patients.find((p) => p.id === 'pat-1')!.medications.find((m) => m.id === 'm-102')!;
  assert.equal(med.takenToday, true);
  assert.equal(med.missedConsecutive, 0);
  assert.equal(med.streakDays, 1);
});

test('appointment booking, rescheduling, and cancellation update doctor schedule', () => {
  const initial = createInitialSeedState();
  const booked = bookAppointment(initial, {
    patientId: 'pat-3',
    doctorId: 'doc-2',
    date: '2026-12-06',
    slot: '03:00 PM',
    reason: 'Cardiac evaluation',
  });
  const newAppt = booked.appointments[0];
  assert.equal(newAppt.status, 'scheduled');
  assert.equal(newAppt.doctorId, 'doc-2');

  const rescheduled = rescheduleAppointment(booked, newAppt.id, '2026-12-07', '04:30 PM');
  assert.equal(rescheduled.appointments[0].date, '2026-12-07');
  assert.equal(rescheduled.appointments[0].slot, '04:30 PM');

  const cancelled = cancelAppointment(rescheduled, newAppt.id);
  assert.equal(cancelled.appointments[0].status, 'cancelled');
});

test('supply order creation starts Requested and advances through Dispatched to Delivered', () => {
  const initial = createInitialSeedState();
  const withOrder = createSupplyOrder(initial, {
    patientId: 'pat-4',
    doctorId: 'doc-1',
    itemType: 'equipment',
    itemName: 'Pulse Oximeter',
    instructions: 'Deliver via ASHA coordinator',
  });
  const ord = withOrder.orders[0];
  assert.equal(ord.status, 'Requested');

  const dispatched = advanceSupplyOrderStatus(withOrder, ord.id);
  assert.equal(dispatched.orders[0].status, 'Dispatched');

  const delivered = advanceSupplyOrderStatus(dispatched, ord.id);
  assert.equal(delivered.orders[0].status, 'Delivered');
});

test('SOS trigger elevates patient to critical and creates SOS alert', () => {
  const initial = createInitialSeedState();
  const afterSos = triggerPatientSOS(initial, 'pat-5', 'Chest discomfort');
  assert.equal(afterSos.patients.find((p) => p.id === 'pat-5')!.isCritical, true);
  assert.equal(afterSos.escalations[0].severity, 'sos');
});

test('role route separation strictly isolates doctor and patient portals', () => {
  assert.equal(canAccessRoleRoute(null, 'doctor'), false);
  assert.equal(canAccessRoleRoute({ role: 'patient', userId: 'pat-1' }, 'doctor'), false);
  assert.equal(canAccessRoleRoute({ role: 'doctor', userId: 'doc-1' }, 'patient'), false);
  assert.equal(canAccessRoleRoute({ role: 'doctor', userId: 'doc-1' }, 'doctor'), true);
  assert.equal(canAccessRoleRoute({ role: 'patient', userId: 'pat-1' }, 'patient'), true);
});

test('calculateRecoveryProgress computes milestone percentage accurately', () => {
  assert.equal(calculateRecoveryProgress([]), 0);
  const progress = calculateRecoveryProgress([
    { id: '1', title: 'A', timeframe: 'W1', description: 'd', completed: true },
    { id: '2', title: 'B', timeframe: 'W2', description: 'd', completed: true },
    { id: '3', title: 'C', timeframe: 'W3', description: 'd', completed: false },
    { id: '4', title: 'D', timeframe: 'W4', description: 'd', completed: false },
  ]);
  assert.equal(progress, 50);
});
