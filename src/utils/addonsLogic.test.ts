import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../data/seedData';
import { createInitialAddonState } from '../data/addonSeedData';
import { DICTIONARIES, LANGUAGE_LABELS, t } from '../i18n/translations';
import { computeParameterStatus, extractPatientParameters } from './referenceRanges';
import {
  acknowledgeAlertLog,
  acknowledgeVisibleAlertLogs,
  clearAlertLog,
  clearVisibleAlertLogs,
  flushQueuedAlerts,
  resendAlertFromLog,
  sendAlert,
} from '../services/messagingService';

describe('Five Languages & Translation Fallback', () => {
  it('supports English, Hindi, Kannada, Tamil, and Telugu with native labels', () => {
    assert.equal(LANGUAGE_LABELS.en, 'English');
    assert.equal(LANGUAGE_LABELS.hi, 'हिन्दी');
    assert.equal(LANGUAGE_LABELS.kn, 'ಕನ್ನಡ');
    assert.equal(LANGUAGE_LABELS.ta, 'தமிழ்');
    assert.equal(LANGUAGE_LABELS.te, 'తెలుగు');
    assert.ok(t('ta', 'alertsModuleTitle').length > 0);
    assert.ok(t('te', 'simpleViewLabel').length > 0);
  });

  it('falls back cleanly to English if a string is blank or missing', () => {
    const originalTa = DICTIONARIES.ta.tagline;
    try {
      DICTIONARIES.ta.tagline = '';
      assert.equal(t('ta', 'tagline'), DICTIONARIES.en.tagline);
    } finally {
      DICTIONARIES.ta.tagline = originalTa;
    }
  });
});

describe('Deterministic Reference Ranges (Simple View)', () => {
  it('classifies green, amber, and red blood pressure & sugar deterministically', () => {
    assert.equal(computeParameterStatus('systolicBP', 118), 'green');
    assert.equal(computeParameterStatus('systolicBP', 142), 'amber');
    assert.equal(computeParameterStatus('systolicBP', 184), 'red');

    assert.equal(computeParameterStatus('fastingSugar', 105), 'green');
    assert.equal(computeParameterStatus('fastingSugar', 155), 'amber');
    assert.equal(computeParameterStatus('fastingSugar', 280), 'red');
  });

  it('respects doctor custom per-patient range overrides', () => {
    // Normally 142 systolic is amber, but if doctor widens target normalMax to 145 for an elderly patient:
    assert.equal(
      computeParameterStatus('systolicBP', 142, {
        normalMin: 90,
        normalMax: 145,
        amberHighMax: 165,
      }),
      'green'
    );
  });

  it('extracts evaluated parameters across seeded critical/amber/green patients', () => {
    const seed = createInitialSeedState();
    const criticalPat = seed.patients.find((p) => p.id === 'pat-1')!;
    const stablePat = seed.patients.find((p) => p.id === 'pat-5')!;

    const critParams = extractPatientParameters(criticalPat);
    const stableParams = extractPatientParameters(stablePat);

    assert.ok(critParams.some((p) => p.status === 'red'));
    assert.ok(stableParams.every((p) => p.status === 'green'));
  });
});

describe('WhatsApp & SMS Messaging Service', () => {
  it('never sends alerts when consentGiven is false', () => {
    const seed = createInitialSeedState();
    const addon = createInitialAddonState(seed);
    const noConsentProfile = {
      ...addon.profiles['pat-1'],
      consentGiven: false,
    };

    const res = sendAlert(addon, {
      to: noConsentProfile,
      templateId: 'pat_missed_dose',
      variables: { patient_name: 'Ramesh', medicine: 'Metformin', time: '8 AM' },
      isOnline: true,
    });

    assert.equal(res.sentOrLogged, false);
    assert.equal(res.blockedReason, 'no_consent');
    assert.equal(res.logs.length, 0);
  });

  it('blocks non-critical alerts during quiet hours (22:00-07:00) but allows critical/SOS alerts', () => {
    const seed = createInitialSeedState();
    const addon = createInitialAddonState(seed);
    const patProfile = addon.profiles['pat-1'];
    const docProfile = addon.profiles['doc-1'];
    const nightDate = new Date('2026-06-01T23:30:00');

    const nonCritical = sendAlert(addon, {
      to: patProfile,
      ruleId: 'pat_missed_checkin',
      templateId: 'pat_missed_checkin',
      isCritical: false,
      nowDate: nightDate,
      isOnline: true,
    });
    assert.equal(nonCritical.sentOrLogged, false);
    assert.equal(nonCritical.blockedReason, 'quiet_hours');

    const criticalSos = sendAlert(addon, {
      to: docProfile,
      ruleId: 'doc_sos_pressed',
      templateId: 'doc_sos_pressed',
      isCritical: true,
      nowDate: nightDate,
      isOnline: true,
      variables: { patient_name: 'Ramesh', time: '23:30', link: '/doctor?patient=pat-1' },
    });
    assert.equal(criticalSos.sentOrLogged, true);
    assert.ok(criticalSos.logs.length >= 1);
  });

  it('respects individual rule toggles', () => {
    const seed = createInitialSeedState();
    const addon = createInitialAddonState(seed);
    const disabledAddon = {
      ...addon,
      settings: {
        ...addon.settings,
        rules: {
          ...addon.settings.rules,
          pat_missed_dose: false,
        },
      },
    };

    const res = sendAlert(disabledAddon, {
      to: disabledAddon.profiles['pat-1'],
      ruleId: 'pat_missed_dose',
      templateId: 'pat_missed_dose',
      isOnline: true,
    });
    assert.equal(res.sentOrLogged, false);
    assert.equal(res.blockedReason, 'rule_disabled');
  });

  it('queues alerts while offline and flushes them when back online', () => {
    const seed = createInitialSeedState();
    const addon = createInitialAddonState(seed);
    const daytime = new Date('2026-06-01T11:00:00');

    const offlineRes = sendAlert(addon, {
      to: addon.profiles['pat-1'],
      templateId: 'pat_missed_dose',
      nowDate: daytime,
      isOnline: false,
      variables: { patient_name: 'Ramesh', medicine: 'Amlodipine', time: '08:00' },
    });

    assert.equal(offlineRes.sentOrLogged, true);
    assert.equal(offlineRes.logs[0].status, 'Queued');

    const flushed = flushQueuedAlerts(offlineRes.nextAddonState);
    assert.ok(flushed.alertLogs.every((l) => l.status !== 'Queued'));
  });

  it('triggers automatic SMS fallback when WhatsApp delivery fails', () => {
    const seed = createInitialSeedState();
    const addon = createInitialAddonState(seed);
    const waLog = addon.alertLogs.find((l) => l.effectiveChannel === 'whatsapp')!;

    const { nextAddonState } = resendAlertFromLog(addon, waLog.id, true);
    const recentTwo = nextAddonState.alertLogs.slice(0, 2);
    assert.ok(recentTwo.some((l) => l.status === 'Failed' && l.effectiveChannel === 'whatsapp'));
    assert.ok(recentTwo.some((l) => l.effectiveChannel === 'sms' && l.status === 'Preview only'));
  });

  it('acknowledges and clears individual and visible alert log entries', () => {
    const seed = createInitialSeedState();
    const addon = createInitialAddonState(seed);
    const firstId = addon.alertLogs[0].id;
    const secondId = addon.alertLogs[1].id;

    const ackedOne = acknowledgeAlertLog(addon, firstId);
    assert.equal(ackedOne.alertLogs.find((l) => l.id === firstId)?.acknowledged, true);
    assert.equal(ackedOne.alertLogs.find((l) => l.id === secondId)?.acknowledged, undefined);

    const ackedVisible = acknowledgeVisibleAlertLogs(ackedOne, [firstId, secondId]);
    assert.equal(ackedVisible.alertLogs.find((l) => l.id === secondId)?.acknowledged, true);

    const clearedOne = clearAlertLog(ackedVisible, firstId);
    assert.equal(clearedOne.alertLogs.some((l) => l.id === firstId), false);
    assert.equal(clearedOne.alertLogs.length, addon.alertLogs.length - 1);

    const clearedPatientLogs = clearVisibleAlertLogs(clearedOne, [secondId]);
    assert.equal(clearedPatientLogs.alertLogs.some((l) => l.id === secondId), false);
  });
});

import {
  getUserLayoutMode,
  isCardExpanded,
  setUserLayoutMode,
  toggleUserCardExpanded,
} from './addonStorage';

describe('Focus / Full Layout & Collapsible Card State Helpers', () => {
  it('defaults layout mode to focus and persists changes per user', () => {
    const seed = createInitialSeedState();
    const addon = createInitialAddonState(seed);

    assert.equal(getUserLayoutMode(addon, 'doc-1'), 'focus');
    assert.equal(getUserLayoutMode(addon, 'pat-1'), 'focus');

    const updated = setUserLayoutMode(addon, 'doc-1', 'full');
    assert.equal(getUserLayoutMode(updated, 'doc-1'), 'full');
    assert.equal(getUserLayoutMode(updated, 'pat-1'), 'focus');
  });

  it('tracks expanded/collapsed card preferences per user with fallback default', () => {
    const seed = createInitialSeedState();
    const addon = createInitialAddonState(seed);

    assert.equal(isCardExpanded(addon, 'pat-1', 'pat_health_details', false), false);
    assert.equal(isCardExpanded(addon, 'pat-1', 'pat_today', true), true);

    const expandedDetails = toggleUserCardExpanded(addon, 'pat-1', 'pat_health_details', false);
    assert.equal(isCardExpanded(expandedDetails, 'pat-1', 'pat_health_details', false), true);

    const collapsedDetails = toggleUserCardExpanded(
      expandedDetails,
      'pat-1',
      'pat_health_details',
      false
    );
    assert.equal(isCardExpanded(collapsedDetails, 'pat-1', 'pat_health_details', false), false);
    assert.equal(isCardExpanded(collapsedDetails, 'pat-2', 'pat_health_details', false), false);
  });

  it('logs custom messages from doctor and patient with sender metadata', () => {
    const seed = createInitialSeedState();
    const addon = createInitialAddonState(seed);
    const nightDate = new Date('2026-06-01T23:30:00');

    const res = sendAlert(addon, {
      to: addon.profiles['doc-1'],
      senderId: 'pat-1',
      senderName: 'Ramesh Gowda',
      templateId: 'manual_patient_note',
      customMessage: 'Feeling dizzy after evening walk.',
      bypassQuietHours: true,
      nowDate: nightDate,
      isOnline: true,
    });

    assert.equal(res.sentOrLogged, true);
    assert.equal(res.logs[0].senderId, 'pat-1');
    assert.equal(res.logs[0].senderName, 'Ramesh Gowda');
    assert.equal(res.logs[0].recipientId, 'doc-1');
    assert.equal(res.logs[0].messageBody, 'Feeling dizzy after evening walk.');
  });
});


