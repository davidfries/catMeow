export type ContourShape =
  | 'rising'
  | 'falling'
  | 'arched'
  | 'flat'
  | 'erratic'
  | 'unvoiced';

export type VocalizationType =
  | 'meow'
  | 'mew'
  | 'trill'
  | 'purr'
  | 'yowl'
  | 'growl'
  | 'hiss'
  | 'chatter';

export type IntentId =
  | 'greeting'
  | 'food_demand'
  | 'attention_play'
  | 'content'
  | 'lonely_isolation'
  | 'annoyed'
  | 'defensive_fear'
  | 'territorial_distress'
  | 'hunting_chatter';

export interface PitchPoint {
  timeSec: number;
  f0Hz: number | null;
  confidence: number;
}

export interface WaveformBar {
  min: number;
  max: number;
}

export interface AcousticFeatures {
  sampleRate: number;
  durationSec: number;
  totalDurationSec: number;
  activeStartSec: number;
  activeEndSec: number;
  f0MeanHz: number;
  f0MedianHz: number;
  f0MinHz: number;
  f0MaxHz: number;
  f0RangeSemitones: number;
  contourShape: ContourShape;
  contourSlopeStPerSec: number;
  f0Contour: PitchPoint[];
  voicedRatio: number;
  hnrDb: number;
  spectralCentroidHz: number;
  spectralFlatness: number;
  zeroCrossingRate: number;
  rmsPeakDb: number;
  rmsMeanDb: number;
  energyBurstCount: number;
  trillModulationScore: number;
  purrScore: number;
  mfccMean: number[];
  spectrogram: number[][]; // [timeIdx][freqBin] normalized 0..1 spanning 0..5500 Hz
  spectrogramMaxHz: number;
  waveform: WaveformBar[];
  catVocalConfidence: number;
  signalWarning: string | null;
}

export interface IntentScore {
  id: IntentId;
  label: string;
  shortPhrase: string;
  probability: number; // 0..100
}

export interface TemperamentProfile {
  valence: number; // 0 (distressed/negative) .. 100 (affiliative/positive)
  arousal: number; // 0 (calm/subdued) .. 100 (high-energy/intense)
  assertiveness: number; // 0 (deferential/submissive) .. 100 (demanding/dominant)
  archetype: string;
  summary: string;
}

export interface EvidenceItem {
  metric: string;
  value: string;
  interpretation: string;
}

export interface BodyLanguageCheck {
  ears: string;
  tail: string;
  eyesPosture: string;
  careNote?: string;
}

export interface AnalysisResult {
  vocalizationType: VocalizationType;
  vocalizationLabel: string;
  vocalizationPhoneticHint: string;
  primaryIntent: IntentScore;
  intents: IntentScore[];
  temperament: TemperamentProfile;
  evidence: EvidenceItem[];
  bodyLanguage: BodyLanguageCheck;
  features: AcousticFeatures;
  personalizedMatchCount: number;
  calibratedIntentId?: IntentId;
}

export interface CalibrationPrototype {
  id: string;
  intentId: IntentId;
  createdAt: string;
  mfccMean: number[];
  f0MedianHz: number;
  durationSec: number;
  contourSlopeStPerSec: number;
  spectralCentroidHz: number;
}

export interface CatProfile {
  id: string;
  name: string;
  breed?: string;
  notes?: string;
  createdAt: string;
  prototypes: CalibrationPrototype[];
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  catId: string;
  catName: string;
  sourceLabel: string;
  vocalizationType: VocalizationType;
  vocalizationLabel: string;
  primaryIntentId: IntentId;
  primaryIntentLabel: string;
  shortPhrase: string;
  confidence: number;
  valence: number;
  arousal: number;
  assertiveness: number;
  archetype: string;
  f0MedianHz: number;
  durationSec: number;
  contourShape: ContourShape;
}

export type DemoPresetId =
  | 'trill'
  | 'food_meow'
  | 'lonely_cry'
  | 'purr'
  | 'growl'
  | 'hiss'
  | 'chatter';

export interface DemoPreset {
  id: DemoPresetId;
  label: string;
  subtitle: string;
  expectedHint: string;
}
