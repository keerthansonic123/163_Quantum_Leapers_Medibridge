import { Language, MediBridgeState } from '../types';
import { AddonStoreState, LayoutMode, SimpleExplanationContent } from '../types/addons';
import { buildDefaultProfiles, createInitialAddonState } from '../data/addonSeedData';

const ADDON_STORAGE_KEY = 'medibridge_addons_v1';
const SIMPLE_CACHE_KEY = 'medibridge_simple_cache_v1';

export function loadAddonState(baseState: MediBridgeState): AddonStoreState {
  try {
    const raw = localStorage.getItem(ADDON_STORAGE_KEY);
    if (!raw) {
      const seed = createInitialAddonState(baseState);
      localStorage.setItem(ADDON_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as AddonStoreState;
    const defaultProfiles = buildDefaultProfiles(baseState);
    const seed = createInitialAddonState(baseState);
    return {
      profiles: { ...defaultProfiles, ...(parsed.profiles ?? {}) },
      settings: {
        ...seed.settings,
        ...(parsed.settings ?? {}),
        rules: { ...seed.settings.rules, ...(parsed.settings?.rules ?? {}) },
      },
      alertLogs: Array.isArray(parsed.alertLogs) && parsed.alertLogs.length > 0
        ? parsed.alertLogs
        : seed.alertLogs,
      customRanges: parsed.customRanges ?? {},
      largerText: Boolean(parsed.largerText),
      patientViewModes: parsed.patientViewModes ?? {},
      layoutModes: parsed.layoutModes ?? {},
      collapsedCards: parsed.collapsedCards ?? {},
    };
  } catch {
    return createInitialAddonState(baseState);
  }
}

export function saveAddonState(addonState: AddonStoreState): void {
  try {
    localStorage.setItem(ADDON_STORAGE_KEY, JSON.stringify(addonState));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildExplanationCacheKey(
  patientId: string,
  paramKey: string,
  value: string,
  status: string,
  language: Language
): string {
  return `${patientId}::${paramKey}::${value}::${status}::${language}`;
}

export function loadSimpleExplanationCache(): Record<string, SimpleExplanationContent> {
  try {
    const raw = localStorage.getItem(SIMPLE_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, SimpleExplanationContent>;
  } catch {
    return {};
  }
}

export function saveSimpleExplanationToCache(
  cacheKey: string,
  content: SimpleExplanationContent
): void {
  try {
    const current = loadSimpleExplanationCache();
    current[cacheKey] = content;
    localStorage.setItem(SIMPLE_CACHE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

export function getUserLayoutMode(addonState: AddonStoreState | undefined, userId: string): LayoutMode {
  return addonState?.layoutModes?.[userId] ?? 'focus';
}

export function setUserLayoutMode(
  addonState: AddonStoreState,
  userId: string,
  mode: LayoutMode
): AddonStoreState {
  return {
    ...addonState,
    layoutModes: {
      ...(addonState.layoutModes ?? {}),
      [userId]: mode,
    },
  };
}

export function isCardExpanded(
  addonState: AddonStoreState | undefined,
  userId: string,
  cardId: string,
  defaultExpanded: boolean = true
): boolean {
  const stored = addonState?.collapsedCards?.[userId]?.[cardId];
  if (typeof stored === 'boolean') {
    return !stored;
  }
  return defaultExpanded;
}

export function toggleUserCardExpanded(
  addonState: AddonStoreState,
  userId: string,
  cardId: string,
  defaultExpanded: boolean = true
): AddonStoreState {
  const currentlyOpen = isCardExpanded(addonState, userId, cardId, defaultExpanded);
  return {
    ...addonState,
    collapsedCards: {
      ...(addonState.collapsedCards ?? {}),
      [userId]: {
        ...(addonState.collapsedCards?.[userId] ?? {}),
        [cardId]: currentlyOpen, // stored value is isCollapsed
      },
    },
  };
}
