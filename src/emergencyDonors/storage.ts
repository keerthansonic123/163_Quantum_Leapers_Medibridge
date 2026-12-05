import {
  createSeedAlerts,
  createSeedDonors,
  createSeedOrganPledges,
  createSeedRequests,
} from './seedData';
import { expireStaleRequests } from './logic';
import {
  AbuseReport,
  BloodDonor,
  BloodRequest,
  EmergencyAlertRecord,
  OrganPledge,
} from './types';

// Strictly isolated storage keys — never reads or writes existing patient/doctor data
export const STORAGE_KEYS = {
  REQUESTS: 'emergency_requests',
  DONORS: 'emergency_donors',
  ORGAN_PLEDGES: 'organ_pledges',
  ALERTS: 'emergency_donor_alerts',
  REPORTS: 'emergency_donor_reports',
  MY_DONOR_ID: 'emergency_my_donor_id',
  MY_PLEDGE_ID: 'emergency_my_pledge_id',
} as const;

function safeReadJson<T>(key: string, fallback: () => T): T {
  if (typeof window === 'undefined') return fallback();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      const seeded = fallback();
      window.localStorage.setItem(key, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

export function loadEmergencyRequests(): BloodRequest[] {
  const list = safeReadJson<BloodRequest[]>(STORAGE_KEYS.REQUESTS, createSeedRequests);
  return expireStaleRequests(list);
}

export function saveEmergencyRequests(requests: BloodRequest[]): void {
  safeWriteJson(STORAGE_KEYS.REQUESTS, requests);
}

export function loadEmergencyDonors(): BloodDonor[] {
  return safeReadJson<BloodDonor[]>(STORAGE_KEYS.DONORS, createSeedDonors);
}

export function saveEmergencyDonors(donors: BloodDonor[]): void {
  safeWriteJson(STORAGE_KEYS.DONORS, donors);
}

export function loadOrganPledges(): OrganPledge[] {
  return safeReadJson<OrganPledge[]>(STORAGE_KEYS.ORGAN_PLEDGES, createSeedOrganPledges);
}

export function saveOrganPledges(pledges: OrganPledge[]): void {
  safeWriteJson(STORAGE_KEYS.ORGAN_PLEDGES, pledges);
}

export function loadEmergencyAlerts(): EmergencyAlertRecord[] {
  return safeReadJson<EmergencyAlertRecord[]>(STORAGE_KEYS.ALERTS, createSeedAlerts);
}

export function saveEmergencyAlerts(alerts: EmergencyAlertRecord[]): void {
  safeWriteJson(STORAGE_KEYS.ALERTS, alerts);
}

export function loadAbuseReports(): AbuseReport[] {
  return safeReadJson<AbuseReport[]>(STORAGE_KEYS.REPORTS, () => []);
}

export function saveAbuseReports(reports: AbuseReport[]): void {
  safeWriteJson(STORAGE_KEYS.REPORTS, reports);
}

export function loadMyDonorId(): string | null {
  if (typeof window === 'undefined') return 'edon-1';
  try {
    const val = window.localStorage.getItem(STORAGE_KEYS.MY_DONOR_ID);
    return val === null ? 'edon-1' : val || null;
  } catch {
    return 'edon-1';
  }
}

export function saveMyDonorId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.MY_DONOR_ID, id ?? '');
  } catch {
    // ignore
  }
}

export function loadMyPledgeId(): string | null {
  if (typeof window === 'undefined') return 'pledge-seed-1';
  try {
    const val = window.localStorage.getItem(STORAGE_KEYS.MY_PLEDGE_ID);
    return val === null ? 'pledge-seed-1' : val || null;
  } catch {
    return 'pledge-seed-1';
  }
}

export function saveMyPledgeId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.MY_PLEDGE_ID, id ?? '');
  } catch {
    // ignore
  }
}
