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

  it('supports 8000 Hz audio accurately and caps spectrogramMaxHz at Nyquist', () => {
    const sampleRate = 8000;
    const len = Math.floor(0.6 * sampleRate);
    const pcm = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      pcm[i] =
        0.65 * Math.sin(2 * Math.PI * 500 * t) +
        0.3 * Math.sin(2 * Math.PI * 1000 * t);
    }
    const features = extractAcousticFeatures(pcm, sampleRate);
    expect(features.sampleRate).toBe(8000);
    expect(features.spectrogramMaxHz).toBe(4000);
    expect(features.f0MedianHz).toBeGreaterThan(485);
    expect(features.f0MedianHz).toBeLessThan(515);
  });

  it('counts the first energy burst even when a clip starts loud without leading silence', () => {
    const sampleRate = 44100;
    const dur = 0.45;
    const len = Math.floor(dur * sampleRate);
    const pcm = new Float32Array(len);
    // 3 bursts starting immediately at t=0.0s (no leading silence)
    const burstStarts = [0.0, 0.16, 0.32];
    const burstLen = Math.floor(0.065 * sampleRate);
    for (const startSec of burstStarts) {
      const startIdx = Math.floor(startSec * sampleRate);
      for (let j = 0; j < burstLen && startIdx + j < len; j++) {
        const t = j / sampleRate;
        pcm[startIdx + j] = 0.8 * Math.sin(2 * Math.PI * 1000 * t);
      }
    }
    const features = extractAcousticFeatures(pcm, sampleRate);
    expect(features.energyBurstCount).toBe(3);
  });

  it('does not label an unvoiced purr with hiss evidence text', () => {
    const { pcm, sampleRate } = synthesizeDemoCatAudio('purr');
    const features = extractAcousticFeatures(pcm, sampleRate);
    const lowVoicingPurr = { ...features, voicedRatio: 0.1, f0MedianHz: 0 };
    const result = classifyMeow(lowVoicingPurr);
    expect(result.vocalizationType).toBe('purr');
    const voicingEvidence = result.evidence.find((e) => e.metric === 'Voicing Ratio');
    expect(voicingEvidence).toBeDefined();
    expect(voicingEvidence?.interpretation.toLowerCase()).not.toContain('hiss');
  });
});

describe('Worker routing & storage resilience', () => {
  it('handles /api/health methods, unknown /api/* 404s, and non-GET asset 404s safely', async () => {
    const workerPath: string = '../../../worker/index.js';
    const workerModule = (await import(/* @vite-ignore */ workerPath)) as {
      default: {
        fetch: (
          request: Request,
          env: { ASSETS?: { fetch: (req: Request) => Promise<Response> } }
        ) => Promise<Response>;
      };
    };
    const worker = workerModule.default;

    const fakeAssets = {
      fetch: async (req: Request) => {
        const u = new URL(req.url);
        if (u.pathname === '/index.html') {
          return new Response('<html>SPA</html>', { status: 200 });
        }
        return new Response('Not Found', { status: 404 });
      },
    };

    const healthGet = await worker.fetch(new Request('https://example.com/api/health'), {
      ASSETS: fakeAssets,
    });
    expect(healthGet.status).toBe(200);
    const body = (await healthGet.json()) as { ok: boolean };
    expect(body.ok).toBe(true);

    const healthHead = await worker.fetch(
      new Request('https://example.com/api/health', { method: 'HEAD' }),
      { ASSETS: fakeAssets }
    );
    expect(healthHead.status).toBe(200);
    expect(await healthHead.text()).toBe('');

    const healthPost = await worker.fetch(
      new Request('https://example.com/api/health', { method: 'POST' }),
      { ASSETS: fakeAssets }
    );
    expect(healthPost.status).toBe(405);

    const unknownApi = await worker.fetch(new Request('https://example.com/api/does-not-exist'), {
      ASSETS: fakeAssets,
    });
    expect(unknownApi.status).toBe(404);
    expect(unknownApi.headers.get('content-type')).toContain('application/json');

    const spaRoute = await worker.fetch(new Request('https://example.com/cat/mochi'), {
      ASSETS: fakeAssets,
    });
    expect(spaRoute.status).toBe(200);
    expect(await spaRoute.text()).toContain('SPA');

    const postUnknown = await worker.fetch(
      new Request('https://example.com/unknown', { method: 'POST', body: 'hi' }),
      { ASSETS: fakeAssets }
    );
    expect(postUnknown.status).toBe(404);
  });

  it('sanitizes corrupted localStorage profiles and history without crashing', async () => {
    const store = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
      },
    });

    try {
      const { loadHistory, loadProfiles } = await import('../../storage/profiles');

      // Malformed profile missing prototypes + invalid intentId prototype
      store.set(
        'meowscope.profiles.v1',
        JSON.stringify([
          { id: 'bad_no_name' },
          {
            id: 'cat_ok',
            name: 'Mochi',
            prototypes: [
              { id: 'p_bad', intentId: 'nonexistent_intent', mfccMean: [] },
              {
                id: 'p_good',
                intentId: 'greeting',
                createdAt: '2026-01-01T00:00:00Z',
                mfccMean: [1, 2, 3],
                f0MedianHz: 500,
                durationSec: 0.5,
                contourSlopeStPerSec: 4,
                spectralCentroidHz: 1100,
              },
            ],
          },
        ])
      );
      const profiles = loadProfiles();
      expect(profiles).toHaveLength(1);
      expect(profiles[0].name).toBe('Mochi');
      expect(profiles[0].prototypes).toHaveLength(1);
      expect(profiles[0].prototypes[0].id).toBe('p_good');

      // Malformed history items are dropped cleanly
      store.set(
        'meowscope.history.v1',
        JSON.stringify([
          { id: 'broken' },
          {
            id: 'h1',
            timestamp: '2026-01-01T00:00:00Z',
            catId: 'cat_ok',
            catName: 'Mochi',
            sourceLabel: 'Test',
            vocalizationType: 'trill',
            vocalizationLabel: 'Trill',
            primaryIntentId: 'greeting',
            primaryIntentLabel: 'Friendly Greeting',
            shortPhrase: 'Hi',
            confidence: 80,
            valence: 80,
            arousal: 60,
            assertiveness: 40,
            archetype: 'Warm',
            f0MedianHz: 520,
            durationSec: 0.5,
            contourShape: 'rising',
          },
        ])
      );
      const history = loadHistory();
      expect(history).toHaveLength(1);
      expect(history[0].id).toBe('h1');
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
