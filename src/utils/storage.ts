import { AuthSession, Language, MediBridgeState } from '../types';
import { createInitialSeedState } from '../data/seedData';

const STATE_KEY = 'medibridge_state_v1';
const SESSION_KEY = 'medibridge_session_v1';
const LANG_KEY = 'medibridge_lang_v1';

export function loadMediBridgeState(): MediBridgeState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) {
      const seed = createInitialSeedState();
      localStorage.setItem(STATE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as MediBridgeState;
    if (!Array.isArray(parsed.patients) || parsed.patients.length === 0) {
      const seed = createInitialSeedState();
      localStorage.setItem(STATE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return createInitialSeedState();
  }
}

export function saveMediBridgeState(state: MediBridgeState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed && (parsed.role === 'doctor' || parsed.role === 'patient') && parsed.userId) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadLanguage(): Language {
  try {
    const raw = localStorage.getItem(LANG_KEY);
    if (raw === 'en' || raw === 'hi' || raw === 'kn' || raw === 'ta' || raw === 'te') return raw;
    return 'en';
  } catch {
    return 'en';
  }
}

export function saveLanguage(lang: Language): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}
