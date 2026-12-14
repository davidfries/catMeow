import type {
  AcousticFeatures,
  AnalysisResult,
  BodyLanguageCheck,
  CalibrationPrototype,
  EvidenceItem,
  IntentId,
  IntentScore,
  TemperamentProfile,
  VocalizationType,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export interface IntentMeta {
  id: IntentId;
  label: string;
  shortPhrase: string;
  bodyLanguage: BodyLanguageCheck;
}

export const INTENT_CATALOG: Record<IntentId, IntentMeta> = {
  greeting: {
    id: 'greeting',
    label: 'Friendly Greeting',
    shortPhrase: '"Hey! Happy to see you — come say hi"',
    bodyLanguage: {
      ears: 'Forward and upright, relaxed base',
      tail: 'Held high in a "question-mark" curve',
      eyesPosture: 'Soft eyes or slow blinks; approaching smoothly',
    },
  },
  food_demand: {
    id: 'food_demand',
    label: 'Food or Door Request',
    shortPhrase: '"Bowl check! Feed me or let me through"',
    bodyLanguage: {
      ears: 'Forward and alert, focused on you or the kitchen/door',
      tail: 'Upright or gently swishing at the tip',
      eyesPosture: 'Wide, fixed gaze; leading you toward bowl or doorway',
    },
  },
  attention_play: {
    id: 'attention_play',
    label: 'Attention & Play Solicitation',
    shortPhrase: '"Play with me! I want interaction right now"',
    bodyLanguage: {
      ears: 'Perked forward, twitching toward movement',
      tail: 'High or playful curved twitch',
      eyesPosture: 'Dilated pupils, bouncy stance or pawing near toys',
    },
  },
  content: {
    id: 'content',
    label: 'Content & Relaxed',
    shortPhrase: '"I feel safe, cozy, and completely at ease"',
    bodyLanguage: {
      ears: 'Neutral, relaxed outward angle',
      tail: 'Loosely draped or gently curled around paws',
      eyesPosture: 'Half-closed lids, slow blinking, kneading paws',
      careNote:
        'Note: Cats occasionally purr when self-soothing during pain or stress — look for relaxed posture to confirm comfort.',
    },
  },
  lonely_isolation: {
    id: 'lonely_isolation',
    label: 'Lonely / Seeking Reassurance',
    shortPhrase: '"Where is everyone? I feel isolated or bored"',
    bodyLanguage: {
      ears: 'Slightly sideways or scanning the room',
      tail: 'Lowered or slow-moving',
      eyesPosture: 'Pacing hallways, checking closed doors or empty rooms',
      careNote:
        'If sustained yowling is new in an older cat, consider a routine vet check for sensory changes or discomfort.',
    },
  },
  annoyed: {
    id: 'annoyed',
    label: 'Annoyed / Boundary Warning',
    shortPhrase: '"Give me space — I am getting irritated"',
    bodyLanguage: {
      ears: 'Rotating sideways ("airplane ears")',
      tail: 'Thumping or lashing side-to-side',
      eyesPosture: 'Narrowed gaze, skin rippling along the back',
    },
  },
  defensive_fear: {
    id: 'defensive_fear',
    label: 'Defensive Fear / Startle',
    shortPhrase: '"Back off! I feel cornered or startled"',
    bodyLanguage: {
      ears: 'Flattened tightly against the head',
      tail: 'Puffed ("bottlebrush") or tucked low',
      eyesPosture: 'Wide dilated pupils, arched back or crouched retreat',
      careNote:
        'Give immediate quiet space and an unobstructed escape route; avoid reaching toward a hissing cat.',
    },
  },
  territorial_distress: {
    id: 'territorial_distress',
    label: 'Territorial Alert / High Stress',
    shortPhrase: '"Intruder alert or intense discomfort!"',
    bodyLanguage: {
      ears: 'Swiveled back or tense upright vigilance',
      tail: 'Stiffly lowered, bristled, or slow-whipping',
      eyesPosture: 'Staring fixedly at a window, door, or another animal',
      careNote:
        'Repeated strained yowling without an external trigger can indicate pain or urinary/medical distress — monitor closely.',
    },
  },
  hunting_chatter: {
    id: 'hunting_chatter',
    label: 'Prey Focus / Hunting Chatter',
    shortPhrase: '"Target spotted! Look at that bird or bug"',
    bodyLanguage: {
      ears: 'Pinned tightly forward like radar dishes',
      tail: 'Rapidly twitching tip while body stays crouched',
      eyesPosture: 'Maxed-out pupils locked onto window, ceiling, or laser dot',
    },
  },
};

export const VOCALIZATION_META: Record<
  VocalizationType,
  { label: string; phoneticHint: string }
> = {
  trill: {
    label: 'Trill / Chirrup',
    phoneticHint: 'Closed-mouth nasal voiced glide with rising melody',
  },
  mew: {
    label: 'High Mew / Squeak',
    phoneticHint: 'Short high-pitched [i]/[e] vowel-like solicitation call',
  },
  meow: {
    label: 'Classic Meow',
    phoneticHint: 'Open-mouth [iau] vowel sequence with expressive contour',
  },
  yowl: {
    label: 'Extended Yowl / Moan',
    phoneticHint: 'Sustained high-duration harmonic vowel call (>1.0 s)',
  },
  purr: {
    label: 'Rhythmic Purr',
    phoneticHint: '22–30 Hz continuous laryngeal pulse train (<500 Hz)',
  },
  growl: {
    label: 'Low Growl',
    phoneticHint: 'Low-F0 (<240 Hz) rough vocal fold vibration with subharmonics',
  },
  hiss: {
    label: 'Unvoiced Hiss',
    phoneticHint: 'Broadband voiceless high-frequency friction burst',
  },
  chatter: {
    label: 'Staccato Chatter',
    phoneticHint: 'Rapid series of crisp jaw-snap chirps',
  },
};

function gaussianScore(val: number, center: number, width: number): number {
  const z = (val - center) / Math.max(1e-5, width);
  return Math.exp(-0.5 * z * z);
}

function scoreVocalizationTypes(f: AcousticFeatures): Record<VocalizationType, number> {
  const scores: Record<VocalizationType, number> = {
    trill: 0,
    mew: 0,
    meow: 0,
    yowl: 0,
    purr: 0,
    growl: 0,
    hiss: 0,
    chatter: 0,
  };

  // 1. Hiss: unvoiced, noisy, bright broadband friction
  const unvoicedFactor = clamp((0.36 - f.voicedRatio) / 0.36, 0, 1);
  const flatnessFactor = clamp((f.spectralFlatness - 0.08) / 0.3, 0, 1);
  const brightFactor = clamp((f.spectralCentroidHz - 1400) / 1600, 0, 1);
  const zcrFactor = clamp((f.zeroCrossingRate - 0.07) / 0.14, 0, 1);
  scores.hiss =
    unvoicedFactor * 4.2 +
    flatnessFactor * 2.2 +
    brightFactor * 2.4 +
    zcrFactor * 1.4 -
    (f.voicedRatio > 0.45 ? 3.5 : 0);

  // 2. Purr: 22-34 Hz pulse modulation + low spectral centroid + low energy variance
  const purrCentroidOk = clamp((750 - f.spectralCentroidHz) / 450, 0, 1);
  const purrF0Ok = f.f0MedianHz === 0 || f.f0MedianHz < 220 ? 1 : 0.2;
  scores.purr =
    f.purrScore * 6.5 +
    purrCentroidOk * 2.0 +
    purrF0Ok * 1.2 +
    (f.durationSec >= 0.7 ? 1.0 : -1.0) -
    (f.spectralCentroidHz > 1100 ? 4.0 : 0) -
    (f.f0MedianHz > 300 ? 3.0 : 0);

  // 3. Growl: low F0 (<240 Hz), low centroid, rougher HNR, flat/falling contour, non-purr
  const lowF0 = f.f0MedianHz > 60 && f.f0MedianHz < 260 ? clamp((270 - f.f0MedianHz) / 140, 0, 1) : 0;
  const lowCentroid = clamp((1050 - f.spectralCentroidHz) / 600, 0, 1);
  const roughFactor = clamp((12 - f.hnrDb) / 12, 0, 1);
  scores.growl =
    lowF0 * 4.2 +
    lowCentroid * 1.8 +
    roughFactor * 1.8 +
    (f.contourShape === 'flat' || f.contourShape === 'falling' ? 1.0 : 0) +
    (f.purrScore < 0.35 ? 0.8 : -2.2) -
    (f.f0MedianHz > 320 ? 4.0 : 0);

  // 4. Chatter: >= 3 distinct staccato energy bursts, typically mid-high or crisp centroid
  const burstFactor = clamp((f.energyBurstCount - 2) / 3, 0, 1.4);
  const chatterPitchOk =
    f.f0MedianHz > 600 || f.spectralCentroidHz > 1300 ? 1.2 : 0.3;
  scores.chatter =
    burstFactor * 5.2 +
    chatterPitchOk * 1.5 +
    (f.energyBurstCount >= 3 ? 1.8 : -3.5) -
    (f.purrScore > 0.5 ? 2.5 : 0);

  // 5. Trill: voiced, rising contour, trill AM modulation or nasal rising chirp, short-medium
  const voicedOk = clamp((f.voicedRatio - 0.25) / 0.5, 0, 1);
  const risingBonus =
    f.contourShape === 'rising'
      ? 2.4
      : clamp(f.contourSlopeStPerSec / 4, 0, 1.6);
  const trillDurOk = gaussianScore(f.durationSec, 0.52, 0.28);
  const trillPitchOk =
    f.f0MedianHz >= 280 && f.f0MedianHz <= 980 ? 1.2 : 0.3;
  scores.trill =
    voicedOk * 1.8 +
    risingBonus +
    f.trillModulationScore * 3.6 +
    trillDurOk * 1.2 +
    trillPitchOk -
    (f.energyBurstCount >= 4 ? 2.2 : 0) -
    (f.durationSec > 1.15 ? 2.2 : 0);

  // 6. Mew: short (<0.55s), high pitch (>680 Hz), pure tonal HNR
  const highPitch = f.f0MedianHz > 640 ? clamp((f.f0MedianHz - 600) / 450, 0, 1.3) : 0;
  const shortDur = clamp((0.65 - f.durationSec) / 0.4, 0, 1);
  const pureHnr = clamp((f.hnrDb - 3) / 14, 0, 1);
  scores.mew =
    voicedOk * 1.6 +
    highPitch * 3.2 +
    shortDur * 2.0 +
    pureHnr * 1.2 -
    (f.energyBurstCount >= 3 ? 2.2 : 0);

  // 7. Yowl: long duration (>= 1.0s), sustained voiced moan/cry
  const longDur = clamp((f.durationSec - 0.85) / 0.65, 0, 1.4);
  const yowlPitch = f.f0MedianHz >= 240 && f.f0MedianHz <= 950 ? 1.0 : 0.3;
  scores.yowl =
    voicedOk * 1.8 +
    longDur * 3.8 +
    yowlPitch +
    (f.contourShape === 'falling' || f.contourShape === 'arched' ? 1.0 : 0.3) -
    (f.purrScore > 0.48 ? 3.5 : 0) -
    (f.energyBurstCount >= 4 ? 2.0 : 0);

  // 8. Classic Meow: mid-range F0 (300-950 Hz), medium duration (0.35-1.1s), voiced
  const meowPitch =
    f.f0MedianHz >= 280 && f.f0MedianHz <= 980
      ? gaussianScore(f.f0MedianHz, 580, 250)
      : 0.15;
  const meowDur = gaussianScore(f.durationSec, 0.72, 0.32);
  const archBonus = f.contourShape === 'arched' ? 1.5 : 0.4;
  scores.meow =
    voicedOk * 2.2 +
    meowPitch * 2.6 +
    meowDur * 2.2 +
    archBonus +
    pureHnr * 0.8 -
    (f.energyBurstCount >= 4 ? 2.2 : 0) -
    (f.purrScore > 0.5 ? 2.5 : 0);

  return scores;
}

function prototypeSimilarity(f: AcousticFeatures, p: CalibrationPrototype): number {
  // Cosine similarity on MFCC coefficients 1..12 (skipping C0 overall loudness)
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 1; i < Math.min(f.mfccMean.length, p.mfccMean.length); i++) {
    const a = f.mfccMean[i];
    const b = p.mfccMean[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const mfccCos =
    normA > 1e-8 && normB > 1e-8 ? clamp(dot / Math.sqrt(normA * normB), -1, 1) : 0;

  // Pitch proximity (in semitones when both voiced)
  let pitchSim = 0.5;
  if (f.f0MedianHz > 50 && p.f0MedianHz > 50) {
    const stDiff = Math.abs(12 * Math.log2(f.f0MedianHz / p.f0MedianHz));
    pitchSim = Math.exp(-0.5 * Math.pow(stDiff / 4.5, 2));
  } else if (f.f0MedianHz <= 50 && p.f0MedianHz <= 50) {
    pitchSim = 0.85;
  }

  const durSim = Math.exp(-0.5 * Math.pow((f.durationSec - p.durationSec) / 0.35, 2));
  const slopeSim = Math.exp(
    -0.5 * Math.pow((f.contourSlopeStPerSec - p.contourSlopeStPerSec) / 6.0, 2)
  );

  return clamp(mfccCos * 0.45 + pitchSim * 0.25 + durSim * 0.15 + slopeSim * 0.15, 0, 1);
}

function softmaxProbabilities(logits: Record<IntentId, number>, temp = 1.15): IntentScore[] {
  const keys = Object.keys(logits) as IntentId[];
  const maxLogit = Math.max(...keys.map((k) => logits[k]));
  const exps = keys.map((k) => Math.exp((logits[k] - maxLogit) / temp));
  const sumExp = exps.reduce((a, b) => a + b, 0) || 1;

  const list: IntentScore[] = keys.map((k, idx) => {
    const meta = INTENT_CATALOG[k];
    return {
      id: k,
      label: meta.label,
      shortPhrase: meta.shortPhrase,
      probability: Math.round((exps[idx] / sumExp) * 1000) / 10,
    };
  });

  list.sort((a, b) => b.probability - a.probability);
  return list;
}

function computeTemperament(
  f: AcousticFeatures,
  vType: VocalizationType,
  topIntent: IntentId
): TemperamentProfile {
  let valence = 52;
  let arousal = 50;
  let assertiveness = 50;

  // Valence (Schötz Biological Codes: rising/high-HNR/purr/trill -> positive; falling/growl/hiss/yowl -> negative)
  if (vType === 'purr') valence += 34;
  if (vType === 'trill') valence += 28;
  if (vType === 'mew') valence += 16;
  if (vType === 'chatter') valence += 12;
  if (vType === 'meow') valence += f.contourShape === 'falling' ? -10 : 8;
  if (vType === 'yowl') valence -= 24;
  if (vType === 'growl') valence -= 34;
  if (vType === 'hiss') valence -= 40;

  if (f.contourShape === 'rising') valence += 10;
  if (f.contourShape === 'falling') valence -= 10;
  if (f.hnrDb > 10) valence += 6;
  if (f.hnrDb < 2 && vType !== 'purr') valence -= 8;

  // Arousal (energy, F0 height, spectral brightness, burst cadence)
  const rmsNorm = clamp((f.rmsMeanDb + 42) / 30, 0, 1);
  arousal = 28 + rmsNorm * 32;
  if (f.f0MedianHz > 550) arousal += 14;
  if (f.spectralCentroidHz > 1600) arousal += 14;
  if (f.f0RangeSemitones > 6) arousal += 10;
  if (vType === 'purr') arousal = clamp(24 + rmsNorm * 14, 15, 42);
  if (vType === 'hiss' || vType === 'chatter' || vType === 'yowl') arousal += 14;
  if (vType === 'trill') arousal = clamp(arousal + 6, 48, 78);

  // Assertiveness (duration, intensity, urgency, boundary defense)
  assertiveness = 38 + clamp(f.durationSec / 1.4, 0, 1) * 24 + rmsNorm * 22;
  if (vType === 'growl' || vType === 'hiss') assertiveness += 18;
  if (vType === 'meow' && f.contourShape === 'arched') assertiveness += 10;
  if (vType === 'mew') assertiveness -= 12;
  if (vType === 'purr') assertiveness = 22;

  valence = Math.round(clamp(valence, 4, 98));
  arousal = Math.round(clamp(arousal, 8, 98));
  assertiveness = Math.round(clamp(assertiveness, 8, 98));

  let archetype = 'Curious & Vocal';
  let summary = '';

  if (topIntent === 'content' || (valence >= 70 && arousal < 45)) {
    archetype = 'Serene & Affectionate';
    summary =
      vType === 'purr' || f.purrScore >= 0.35
        ? 'Low-frequency 26 Hz rhythmic pulses and soft spectral balance point to calm contentment and trust.'
        : 'Gentle harmonic resonance and low vocal tension point to calm comfort and affectionate trust.';
  } else if (valence >= 62 && arousal >= 55) {
    archetype = 'Warm & Interactive';
    summary =
      'Bright harmonic resonance and upward pitch movement signal friendly social engagement or playful excitement.';
  } else if (topIntent === 'hunting_chatter') {
    archetype = 'Hyper-Focused Predator';
    summary =
      'Rapid staccato energy bursts and crisp high-frequency chirps reflect intense visual prey fixation.';
  } else if (valence >= 45 && assertiveness >= 60) {
    archetype = 'Persistent & Expressive';
    summary =
      'Clear mid-register formants and sustained vowel contour suggest an active request directed specifically at you.';
  } else if (valence < 42 && arousal < 55) {
    archetype = 'Wistful & Seeking Comfort';
    summary =
      'Drawn-out duration and downward pitch glide align with Schötz’s negative-valence solicitation or loneliness calls.';
  } else if (valence < 38 && arousal >= 55) {
    archetype = 'Alert & Boundary-Setting';
    summary =
      'Rough subharmonics or broadband unvoiced friction indicate stress, irritation, or a defensive warning.';
  } else {
    archetype = 'Attentive & Communicative';
    summary =
      'Balanced vocal tract resonance with moderate arousal indicates a routine human-directed check-in.';
  }

  return { valence, arousal, assertiveness, archetype, summary };
}

function buildEvidence(f: AcousticFeatures, vType: VocalizationType): EvidenceItem[] {
  const items: EvidenceItem[] = [];

  if (vType === 'hiss' || f.voicedRatio < 0.25) {
    items.push({
      metric: 'Voicing Ratio',
      value: `${Math.round(f.voicedRatio * 100)}% voiced`,
      interpretation:
        vType === 'hiss'
          ? 'Predominantly unvoiced airflow noise rather than periodic vocal fold vibration — classic hiss signature.'
          : vType === 'purr'
          ? 'Low-frequency continuous purr rumble falls below standard feline F₀ tracking range.'
          : 'Mostly unvoiced or weak periodic signal — breathy vocalization or low signal-to-noise ratio.',
    });
  } else {
    items.push({
      metric: 'Fundamental Pitch (F₀)',
      value: `${Math.round(f.f0MedianHz)} Hz median (${Math.round(f.f0MinHz)}–${Math.round(f.f0MaxHz)} Hz)`,
      interpretation:
        f.f0MedianHz < 260
          ? 'Very low fundamental pitch characteristic of growls or tense low warnings.'
          : f.f0MedianHz > 680
          ? 'High-register pitch associated with urgent requests, youthful mews, or excited chirps.'
          : 'Classic feline mid-register human-directed meow frequency.',
    });
  }

  items.push({
    metric: 'Pitch Melody Contour',
    value: `${f.contourShape.toUpperCase()} (${f.contourSlopeStPerSec >= 0 ? '+' : ''}${f.contourSlopeStPerSec.toFixed(1)} st/s)`,
    interpretation:
      f.contourShape === 'rising'
        ? 'Upward intonation matches Schötz’s affiliative greeting, trill, and positive-request profile.'
        : f.contourShape === 'falling'
        ? 'Downward pitch glide aligns with plaintive, lonely, or mildly frustrated calls.'
        : f.contourShape === 'arched'
        ? 'Rise-and-fall [iau] vowel arc is the hallmark of a deliberate food or door demand.'
        : f.contourShape === 'unvoiced'
        ? 'No sustained pitch contour detected; dominated by broadband turbulent air.'
        : 'Steady or irregular pitch contour reflecting sustained tension or vigilance.',
  });

  items.push({
    metric: 'Duration & Cadence',
    value: `${f.durationSec.toFixed(2)} s · ${f.energyBurstCount} burst${f.energyBurstCount === 1 ? '' : 's'}`,
    interpretation:
      f.energyBurstCount >= 3
        ? 'Multiple rapid staccato bursts indicate excited prey-watching chatter.'
        : f.durationSec > 1.0
        ? 'Long sustained duration increases urgency, distress, or prolonged loneliness weight.'
        : 'Compact vocalization length typical of greetings, chirps, and quick requests.',
  });

  if (f.purrScore > 0.35) {
    items.push({
      metric: '26 Hz Purr Modulation',
      value: `${Math.round(f.purrScore * 100)}% pulse lock`,
      interpretation: `Strong 18–35 Hz amplitude pulsing paired with warm ${Math.round(f.spectralCentroidHz)} Hz spectral center.`,
    });
  } else {
    items.push({
      metric: 'Harmonic Clarity (HNR)',
      value: `${f.hnrDb.toFixed(1)} dB · ${Math.round(f.spectralCentroidHz)} Hz center`,
      interpretation:
        f.hnrDb >= 8
          ? 'Clean harmonic overtones indicate relaxed vocal folds and friendly communication.'
          : 'Lower harmonic-to-noise ratio reflects breathiness, growl roughness, or broadband friction.',
    });
  }

  return items;
}

export function classifyMeow(
  features: AcousticFeatures,
  calibrationPrototypes: CalibrationPrototype[] = []
): AnalysisResult {
  const vScores = scoreVocalizationTypes(features);
  const vEntries = (Object.entries(vScores) as [VocalizationType, number][]).sort(
    (a, b) => b[1] - a[1]
  );
  const vocalizationType = vEntries[0][0];
  const vocalizationMeta = VOCALIZATION_META[vocalizationType];

  // Map acoustic + phonetic cues to 9 approximate meaning logits
  const logits: Record<IntentId, number> = {
    greeting:
      vScores.trill * 0.72 +
      vScores.mew * 0.35 +
      (features.contourShape === 'rising' ? 1.5 : 0) +
      (features.durationSec < 0.75 ? 0.6 : -0.6) +
      (features.hnrDb > 6 ? 0.5 : 0),
    food_demand:
      vScores.meow * 0.75 +
      vScores.mew * 0.25 +
      (features.contourShape === 'arched' ? 1.3 : 0) +
      (features.durationSec >= 0.4 && features.durationSec <= 1.1 ? 0.7 : 0) +
      (features.f0MedianHz >= 380 && features.f0MedianHz <= 900 ? 0.7 : 0),
    attention_play:
      vScores.mew * 0.65 +
      vScores.trill * 0.45 +
      vScores.meow * 0.35 +
      (features.f0MedianHz > 620 ? 0.9 : 0) +
      (features.durationSec < 0.65 ? 0.6 : 0),
    content:
      vScores.purr * 0.95 +
      features.purrScore * 3.0 -
      (features.spectralCentroidHz > 1100 ? 2.0 : 0),
    lonely_isolation:
      vScores.yowl * 0.78 +
      vScores.meow * 0.32 +
      (features.contourShape === 'falling' ? 1.5 : 0) +
      (features.durationSec > 0.9 ? 1.1 : -0.4),
    annoyed:
      vScores.growl * 0.88 +
      (features.f0MedianHz > 60 && features.f0MedianHz < 250 ? 1.2 : 0) +
      (features.hnrDb < 6 && features.voicedRatio > 0.25 ? 0.7 : 0),
    defensive_fear:
      vScores.hiss * 0.95 +
      (features.voicedRatio < 0.26 ? 1.4 : -0.8) +
      (features.spectralFlatness > 0.25 ? 0.9 : 0),
    territorial_distress:
      vScores.yowl * 0.62 +
      vScores.growl * 0.42 +
      (features.contourShape === 'erratic' ? 1.3 : 0) +
      (features.f0RangeSemitones > 8 ? 0.8 : 0) +
      (features.rmsMeanDb > -18 && features.durationSec > 0.95 ? 0.8 : 0),
    hunting_chatter:
      vScores.chatter * 0.96 +
      (features.energyBurstCount >= 3 ? 1.6 : -2.0),
  };

  // Personalized cat profile calibration boost (MeowTalk-style individual lexicon)
  let personalizedMatchCount = 0;
  let bestCalibratedIntent: IntentId | undefined;
  let bestProtoSim = 0;

  if (calibrationPrototypes.length > 0) {
    const intentBoostAccum: Partial<Record<IntentId, number>> = {};
    for (const proto of calibrationPrototypes) {
      const sim = prototypeSimilarity(features, proto);
      if (sim > 0.56) {
        personalizedMatchCount++;
        const boost = (sim - 0.56) * 6.5;
        intentBoostAccum[proto.intentId] = Math.min(
          4.2,
          (intentBoostAccum[proto.intentId] ?? 0) + boost
        );
        if (sim > bestProtoSim) {
          bestProtoSim = sim;
          bestCalibratedIntent = proto.intentId;
        }
      }
    }
    for (const [intentId, boost] of Object.entries(intentBoostAccum) as [IntentId, number][]) {
      logits[intentId] += boost;
    }
  }

  const intents = softmaxProbabilities(logits, 1.1);
  const primaryIntent = intents[0];
  const temperament = computeTemperament(features, vocalizationType, primaryIntent.id);
  const evidence = buildEvidence(features, vocalizationType);

  return {
    vocalizationType,
    vocalizationLabel: vocalizationMeta.label,
    vocalizationPhoneticHint: vocalizationMeta.phoneticHint,
    primaryIntent,
    intents,
    temperament,
    evidence,
    bodyLanguage: INTENT_CATALOG[primaryIntent.id].bodyLanguage,
    features,
    personalizedMatchCount,
    calibratedIntentId: bestCalibratedIntent,
  };
}
