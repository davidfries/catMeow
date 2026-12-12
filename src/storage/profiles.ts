import type {
  AcousticFeatures,
  AnalysisResult,
  CalibrationPrototype,
  CatProfile,
  HistoryEntry,
  IntentId,
} from '../audio/types';

const PROFILES_KEY = 'meowscope.profiles.v1';
const ACTIVE_PROFILE_KEY = 'meowscope.activeProfileId.v1';
const HISTORY_KEY = 'meowscope.history.v1';
const MAX_HISTORY_ITEMS = 40;

function safeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultProfile(): CatProfile {
  return {
    id: 'cat_default',
    name: 'My Cat',
    breed: 'Domestic Shorthair',
    notes: 'Default household profile — teach me specific vocalizations to personalize accuracy.',
    createdAt: new Date().toISOString(),
    prototypes: [],
  };
}

export function loadProfiles(): CatProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (!raw) {
      const def = [createDefaultProfile()];
      saveProfiles(def);
      return def;
    }
    const parsed = JSON.parse(raw) as CatProfile[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const def = [createDefaultProfile()];
      saveProfiles(def);
      return def;
    }
    return parsed;
  } catch {
    return [createDefaultProfile()];
  }
}

export function saveProfiles(profiles: CatProfile[]): void {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function loadActiveProfileId(profiles: CatProfile[]): string {
  try {
    const stored = localStorage.getItem(ACTIVE_PROFILE_KEY);
    if (stored && profiles.some((p) => p.id === stored)) {
      return stored;
    }
  } catch {
    // ignore
  }
  return profiles[0]?.id ?? 'cat_default';
}

export function saveActiveProfileId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_PROFILE_KEY, id);
  } catch {
    // ignore
  }
}

export function buildCalibrationPrototype(
  features: AcousticFeatures,
  intentId: IntentId
): CalibrationPrototype {
  return {
    id: safeId('proto'),
    intentId,
    createdAt: new Date().toISOString(),
    mfccMean: [...features.mfccMean],
    f0MedianHz: features.f0MedianHz,
    durationSec: features.durationSec,
    contourSlopeStPerSec: features.contourSlopeStPerSec,
    spectralCentroidHz: features.spectralCentroidHz,
  };
}

export function createProfile(name: string, breed?: string, notes?: string): CatProfile {
  return {
    id: safeId('cat'),
    name: name.trim() || 'Unnamed Cat',
    breed: breed?.trim() || undefined,
    notes: notes?.trim() || undefined,
    createdAt: new Date().toISOString(),
    prototypes: [],
  };
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // ignore
  }
}

export function createHistoryEntry(
  result: AnalysisResult,
  profile: CatProfile,
  sourceLabel: string
): HistoryEntry {
  return {
    id: safeId('hist'),
    timestamp: new Date().toISOString(),
    catId: profile.id,
    catName: profile.name,
    sourceLabel,
    vocalizationType: result.vocalizationType,
    vocalizationLabel: result.vocalizationLabel,
    primaryIntentId: result.primaryIntent.id,
    primaryIntentLabel: result.primaryIntent.label,
    shortPhrase: result.primaryIntent.shortPhrase,
    confidence: result.primaryIntent.probability,
    valence: result.temperament.valence,
    arousal: result.temperament.arousal,
    assertiveness: result.temperament.assertiveness,
    archetype: result.temperament.archetype,
    f0MedianHz: Math.round(result.features.f0MedianHz),
    durationSec: Math.round(result.features.durationSec * 100) / 100,
    contourShape: result.features.contourShape,
  };
}
