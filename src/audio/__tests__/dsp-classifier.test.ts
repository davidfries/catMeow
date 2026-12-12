import { describe, expect, it } from 'vitest';
import { classifyMeow } from '../classifier';
import { extractAcousticFeatures } from '../dsp';
import { computeMagnitudeSpectrum, createHannWindow } from '../fft';
import { synthesizeDemoCatAudio } from '../synthesizer';
import type { CalibrationPrototype, DemoPresetId, IntentId, VocalizationType } from '../types';

describe('FFT & YIN pitch tracking', () => {
  it('identifies the exact peak bin of a 440 Hz sine wave', () => {
    const sampleRate = 44100;
    const fftSize = 2048;
    const frame = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
      frame[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate);
    }
    const mag = computeMagnitudeSpectrum(frame, createHannWindow(fftSize), fftSize);

    let peakBin = 0;
    let peakVal = -1;
    for (let k = 1; k < mag.length; k++) {
      if (mag[k] > peakVal) {
        peakVal = mag[k];
        peakBin = k;
      }
    }
    const peakHz = (peakBin * sampleRate) / fftSize;
    expect(Math.abs(peakHz - 440)).toBeLessThan(25);
  });

  it('tracks a 500 Hz harmonic feline-like tone within +/- 3%', () => {
    const sampleRate = 44100;
    const len = Math.floor(0.6 * sampleRate);
    const pcm = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      pcm[i] =
        0.65 * Math.sin(2 * Math.PI * 500 * t) +
        0.3 * Math.sin(2 * Math.PI * 1000 * t) +
        0.15 * Math.sin(2 * Math.PI * 1500 * t);
    }
    const features = extractAcousticFeatures(pcm, sampleRate);
    expect(features.f0MedianHz).toBeGreaterThan(485);
    expect(features.f0MedianHz).toBeLessThan(515);
    expect(features.voicedRatio).toBeGreaterThan(0.8);
    expect(features.hnrDb).toBeGreaterThan(12);
  });
});

describe('Bioacoustic pipeline across 7 feline vocalization archetypes', () => {
  const cases: {
    preset: DemoPresetId;
    expectedVocal: VocalizationType;
    expectedIntents: IntentId[];
    valenceRange: [number, number];
  }[] = [
    {
      preset: 'trill',
      expectedVocal: 'trill',
      expectedIntents: ['greeting', 'attention_play'],
      valenceRange: [65, 100],
    },
    {
      preset: 'food_meow',
      expectedVocal: 'meow',
      expectedIntents: ['food_demand', 'attention_play'],
      valenceRange: [45, 90],
    },
    {
      preset: 'lonely_cry',
      expectedVocal: 'yowl',
      expectedIntents: ['lonely_isolation', 'territorial_distress'],
      valenceRange: [5, 45],
    },
    {
      preset: 'purr',
      expectedVocal: 'purr',
      expectedIntents: ['content'],
      valenceRange: [70, 100],
    },
    {
      preset: 'growl',
      expectedVocal: 'growl',
      expectedIntents: ['annoyed', 'territorial_distress'],
      valenceRange: [4, 38],
    },
    {
      preset: 'hiss',
      expectedVocal: 'hiss',
      expectedIntents: ['defensive_fear'],
      valenceRange: [4, 35],
    },
    {
      preset: 'chatter',
      expectedVocal: 'chatter',
      expectedIntents: ['hunting_chatter'],
      valenceRange: [50, 95],
    },
  ];

  for (const testCase of cases) {
    it(`classifies synthesized ${testCase.preset} accurately`, () => {
      const { pcm, sampleRate } = synthesizeDemoCatAudio(testCase.preset);
      const features = extractAcousticFeatures(pcm, sampleRate);
      const result = classifyMeow(features);

      expect(result.vocalizationType).toBe(testCase.expectedVocal);
      expect(testCase.expectedIntents).toContain(result.primaryIntent.id);
      expect(result.temperament.valence).toBeGreaterThanOrEqual(testCase.valenceRange[0]);
      expect(result.temperament.valence).toBeLessThanOrEqual(testCase.valenceRange[1]);

      const probSum = result.intents.reduce((s, x) => s + x.probability, 0);
      expect(probSum).toBeGreaterThan(99);
      expect(probSum).toBeLessThan(101);
    });
  }
});

describe('Personalization & edge-case resilience', () => {
  it('boosts the taught intent probability when cat calibration prototypes match', () => {
    const { pcm, sampleRate } = synthesizeDemoCatAudio('food_meow');
    const features = extractAcousticFeatures(pcm, sampleRate);
    const baseline = classifyMeow(features);
    const baselineAttention =
      baseline.intents.find((i) => i.id === 'attention_play')?.probability ?? 0;

    const proto: CalibrationPrototype = {
      id: 'p1',
      intentId: 'attention_play',
      createdAt: new Date().toISOString(),
      mfccMean: [...features.mfccMean],
      f0MedianHz: features.f0MedianHz,
      durationSec: features.durationSec,
      contourSlopeStPerSec: features.contourSlopeStPerSec,
      spectralCentroidHz: features.spectralCentroidHz,
    };

    const calibrated = classifyMeow(features, [proto, { ...proto, id: 'p2' }]);
    const calibratedAttention =
      calibrated.intents.find((i) => i.id === 'attention_play')?.probability ?? 0;

    expect(calibrated.personalizedMatchCount).toBe(2);
    expect(calibratedAttention).toBeGreaterThan(baselineAttention);
  });

  it('handles pure silence without NaN or Infinity and surfaces a signal warning', () => {
    const silence = new Float32Array(22050);
    const features = extractAcousticFeatures(silence, 44100);
    const result = classifyMeow(features);

    expect(features.signalWarning).toBeTruthy();
    expect(Number.isFinite(features.f0MedianHz)).toBe(true);
    expect(Number.isFinite(features.hnrDb)).toBe(true);
    expect(Number.isFinite(features.spectralCentroidHz)).toBe(true);
    expect(Number.isFinite(result.primaryIntent.probability)).toBe(true);
    for (const c of features.mfccMean) {
      expect(Number.isFinite(c)).toBe(true);
    }
  });
});
