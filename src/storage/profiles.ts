import { INTENT_CATALOG } from '../audio/classifier';
import type {
  AcousticFeatures,
  AnalysisResult,
  CalibrationPrototype,
  CatProfile,
  HistoryEntry,
  IntentId,
} from '../audio/types';

const VALID_INTENTS = new Set<string>(Object.keys(INTENT_CATALOG));

function isValidPrototype(raw: unknown): raw is CalibrationPrototype {
  if (!raw || typeof raw !== 'object') return false;
  const p = raw as Partial<CalibrationPrototype>;
  return (
    typeof p.id === 'string' &&
    typeof p.intentId === 'string' &&
    VALID_INTENTS.has(p.intentId) &&
    Array.isArray(p.mfccMean) &&
    p.mfccMean.every((v) => typeof v === 'number' && Number.isFinite(v)) &&
    typeof p.f0MedianHz === 'number' &&
    Number.isFinite(p.f0MedianHz) &&
    typeof p.durationSec === 'number' &&
    Number.isFinite(p.durationSec) &&
    typeof p.contourSlopeStPerSec === 'number' &&
    Number.isFinite(p.contourSlopeStPerSec)
  );
}

function sanitizeProfile(raw: unknown): CatProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<CatProfile>;
  if (typeof p.id !== 'string' || !p.id.trim() || typeof p.name !== 'string' || !p.name.trim()) {
    return null;
  }
  return {
    id: p.id,
    name: p.name,
    breed: typeof p.breed === 'string' ? p.breed : undefined,
    notes: typeof p.notes === 'string' ? p.notes : undefined,
    createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
    prototypes: Array.isArray(p.prototypes) ? p.prototypes.filter(isValidPrototype) : [],
  };
}

function isValidHistoryEntry(raw: unknown): raw is HistoryEntry {
  if (!raw || typeof raw !== 'object') return false;
  const e = raw as Partial<HistoryEntry>;
  return (
    typeof e.id === 'string' &&
    typeof e.timestamp === 'string' &&
    typeof e.catId === 'string' &&
    typeof e.catName === 'string' &&
    typeof e.primaryIntentLabel === 'string' &&
    typeof e.vocalizationLabel === 'string' &&
    typeof e.confidence === 'number' &&
    Number.isFinite(e.confidence) &&
    typeof e.durationSec === 'number' &&
    Number.isFinite(e.durationSec) &&
    typeof e.f0MedianHz === 'number' &&
    Number.isFinite(e.f0MedianHz)
  );
}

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
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      const def = [createDefaultProfile()];
      saveProfiles(def);
      return def;
    }
    const sanitized = parsed
      .map(sanitizeProfile)
      .filter((p): p is CatProfile => p !== null);
    if (sanitized.length === 0) {
      const def = [createDefaultProfile()];
      saveProfiles(def);
      return def;
    }
    return sanitized;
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
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isValidHistoryEntry) : [];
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
