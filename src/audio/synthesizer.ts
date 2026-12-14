import type { DemoPreset, DemoPresetId } from './types';

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: 'trill',
    label: 'Greeting Trill',
    subtitle: 'Rising 440→740 Hz nasal chirp',
    expectedHint: 'Trill · Friendly Greeting',
  },
  {
    id: 'food_meow',
    label: 'Food Demand Meow',
    subtitle: 'Arched [iau] bowl request',
    expectedHint: 'Meow · Food Request',
  },
  {
    id: 'lonely_cry',
    label: 'Lonely Plaintive Cry',
    subtitle: '1.35s falling 680→350 Hz yowl',
    expectedHint: 'Yowl · Lonely / Seeking',
  },
  {
    id: 'purr',
    label: 'Contented Purr',
    subtitle: '26 Hz warm rhythmic pulse',
    expectedHint: 'Purr · Content & Relaxed',
  },
  {
    id: 'growl',
    label: 'Irritated Growl',
    subtitle: '145 Hz rough subharmonic warning',
    expectedHint: 'Growl · Boundary Warning',
  },
  {
    id: 'hiss',
    label: 'Defensive Hiss',
    subtitle: 'Broadband unvoiced friction',
    expectedHint: 'Hiss · Defensive Fear',
  },
  {
    id: 'chatter',
    label: 'Bird-Watching Chatter',
    subtitle: '6 staccato high-pitched chirps',
    expectedHint: 'Chatter · Hunting Focus',
  },
];

// Deterministic PRNG so synthesized samples and tests are 100% reproducible
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Simple biquad bandpass filter for formant shaping.
 */
function applyBandpass(
  signal: Float32Array,
  sampleRate: number,
  centerHz: number,
  q: number
): Float32Array {
  const out = new Float32Array(signal.length);
  const safeCenter = Math.min(centerHz, sampleRate * 0.45);
  const w0 = (2 * Math.PI * safeCenter) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const b0 = alpha;
  const b1 = 0;
  const b2 = -alpha;
  const a0 = 1 + alpha;
  const a1 = -2 * Math.cos(w0);
  const a2 = 1 - alpha;

  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;

  for (let i = 0; i < signal.length; i++) {
    const x0 = signal[i];
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    out[i] = y0;
  }
  return out;
}

function applyLowpass(signal: Float32Array, sampleRate: number, cutoffHz: number): Float32Array {
  const out = new Float32Array(signal.length);
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / sampleRate;
  const alpha = dt / (rc + dt);
  let y = 0;
  for (let i = 0; i < signal.length; i++) {
    y += alpha * (signal[i] - y);
    out[i] = y;
  }
  return out;
}

function normalizePeak(pcm: Float32Array, target = 0.85): Float32Array {
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const a = Math.abs(pcm[i]);
    if (a > peak) peak = a;
  }
  if (peak < 1e-6) return pcm;
  const gain = target / peak;
  for (let i = 0; i < pcm.length; i++) {
    pcm[i] *= gain;
  }
  return pcm;
}

function smoothEnvelope(u: number, attack = 0.1, release = 0.14): number {
  if (u < attack) return Math.sin((u / attack) * (Math.PI / 2));
  if (u > 1 - release) return Math.sin(((1 - u) / release) * (Math.PI / 2));
  return 1;
}

export function synthesizeDemoCatAudio(
  preset: DemoPresetId,
  sampleRate = 44100
): { pcm: Float32Array; sampleRate: number } {
  const rng = createRng(
    preset.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
  );

  if (preset === 'trill') {
    const dur = 0.54;
    const len = Math.floor(dur * sampleRate);
    const raw = new Float32Array(len);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const t = i / sampleRate;
      const f0 = 430 + 320 * Math.pow(u, 0.85);
      phase += (2 * Math.PI * f0) / sampleRate;
      const glottal =
        Math.sin(phase) * 0.72 +
        Math.sin(2 * phase) * 0.28 +
        Math.sin(3 * phase) * 0.1;
      const trillAm = 0.65 + 0.35 * Math.sin(2 * Math.PI * 26 * t);
      raw[i] = glottal * trillAm * smoothEnvelope(u, 0.12, 0.18);
    }
    const shaped = applyBandpass(raw, sampleRate, 920, 1.3);
    const mixed = new Float32Array(len);
    for (let i = 0; i < len; i++) mixed[i] = raw[i] * 0.55 + shaped[i] * 0.65;
    return { pcm: normalizePeak(mixed, 0.82), sampleRate };
  }

  if (preset === 'food_meow') {
    const dur = 0.76;
    const len = Math.floor(dur * sampleRate);
    const raw = new Float32Array(len);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      // Classic [iau] arch: 480 Hz -> 820 Hz -> 520 Hz
      const f0 = 480 + 340 * Math.sin(Math.PI * Math.pow(u, 0.88));
      phase += (2 * Math.PI * f0) / sampleRate;
      const glottal =
        Math.sin(phase) * 0.6 +
        Math.sin(2 * phase) * 0.36 +
        Math.sin(3 * phase) * 0.2 +
        Math.sin(4 * phase) * 0.1;
      raw[i] = glottal * smoothEnvelope(u, 0.1, 0.16);
    }
    const f1 = applyBandpass(raw, sampleRate, 1150, 2.2);
    const f2 = applyBandpass(raw, sampleRate, 2100, 3.0);
    const mixed = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      mixed[i] = raw[i] * 0.45 + f1[i] * 0.65 + f2[i] * 0.35;
    }
    return { pcm: normalizePeak(mixed, 0.85), sampleRate };
  }

  if (preset === 'lonely_cry') {
    const dur = 1.35;
    const len = Math.floor(dur * sampleRate);
    const raw = new Float32Array(len);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const t = i / sampleRate;
      // Plaintive falling yowl 690 -> 340 Hz with slight sorrowful vibrato
      const f0 = 690 - 350 * Math.pow(u, 0.75) + 12 * Math.sin(2 * Math.PI * 5.5 * t);
      phase += (2 * Math.PI * f0) / sampleRate;
      const glottal =
        Math.sin(phase) * 0.62 +
        Math.sin(2 * phase) * 0.32 +
        Math.sin(3 * phase) * 0.16;
      raw[i] = glottal * smoothEnvelope(u, 0.08, 0.15);
    }
    const f1 = applyBandpass(raw, sampleRate, 950, 2.0);
    const mixed = new Float32Array(len);
    for (let i = 0; i < len; i++) mixed[i] = raw[i] * 0.5 + f1[i] * 0.65;
    return { pcm: normalizePeak(mixed, 0.84), sampleRate };
  }

  if (preset === 'purr') {
    const dur = 1.5;
    const len = Math.floor(dur * sampleRate);
    const raw = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const t = i / sampleRate;
      // 26 Hz rhythmic laryngeal pulse + soft warm murmur
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 26 * t), 2.4);
      const warmCarrier =
        Math.sin(2 * Math.PI * 104 * t) * 0.5 +
        Math.sin(2 * Math.PI * 156 * t) * 0.3 +
        (rng() * 2 - 1) * 0.35;
      raw[i] = warmCarrier * pulse * smoothEnvelope(u, 0.12, 0.15);
    }
    const low = applyLowpass(raw, sampleRate, 380);
    return { pcm: normalizePeak(low, 0.75), sampleRate };
  }

  if (preset === 'growl') {
    const dur = 1.15;
    const len = Math.floor(dur * sampleRate);
    const raw = new Float32Array(len);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const t = i / sampleRate;
      const f0 = 148 - 18 * u + 4 * Math.sin(2 * Math.PI * 14 * t);
      phase += (2 * Math.PI * f0) / sampleRate;
      // Rough subharmonic & harmonic fold vibration + breath grit
      const voiced =
        Math.sin(phase) * 0.55 +
        Math.sin(0.5 * phase) * 0.35 +
        Math.sin(2 * phase) * 0.3 +
        Math.sin(3 * phase) * 0.18;
      const grit = (rng() * 2 - 1) * 0.25;
      raw[i] = (voiced + grit) * smoothEnvelope(u, 0.1, 0.15);
    }
    const shaped = applyBandpass(raw, sampleRate, 360, 1.1);
    const mixed = new Float32Array(len);
    for (let i = 0; i < len; i++) mixed[i] = raw[i] * 0.45 + shaped[i] * 0.65;
    return { pcm: normalizePeak(mixed, 0.85), sampleRate };
  }

  if (preset === 'hiss') {
    const dur = 0.62;
    const len = Math.floor(dur * sampleRate);
    const noise = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      // Sharp explosive onset followed by turbulent decay
      const env = u < 0.08 ? u / 0.08 : Math.pow(1 - (u - 0.08) / 0.92, 0.65);
      noise[i] = (rng() * 2 - 1) * env;
    }
    const bandMid = applyBandpass(noise, sampleRate, 2800, 1.1);
    const bandHigh = applyBandpass(noise, sampleRate, 4600, 1.3);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      out[i] = bandMid[i] * 0.65 + bandHigh[i] * 0.55;
    }
    return { pcm: normalizePeak(out, 0.82), sampleRate };
  }

  // chatter: 6 rapid staccato high-pitched chirps
  const dur = 0.95;
  const len = Math.floor(dur * sampleRate);
  const out = new Float32Array(len);
  const chirpStarts = [0.05, 0.19, 0.33, 0.49, 0.63, 0.78];
  const chirpDur = 0.075;
  for (let c = 0; c < chirpStarts.length; c++) {
    const startIdx = Math.floor(chirpStarts[c] * sampleRate);
    const chirpLen = Math.floor(chirpDur * sampleRate);
    let phase = 0;
    for (let j = 0; j < chirpLen && startIdx + j < len; j++) {
      const u = j / chirpLen;
      const baseHz = 960 + (c % 3) * 110;
      const f0 = baseHz + 180 * Math.sin(Math.PI * u);
      phase += (2 * Math.PI * f0) / sampleRate;
      const tone =
        Math.sin(phase) * 0.65 +
        Math.sin(2 * phase) * 0.25 +
        (rng() * 2 - 1) * 0.08;
      out[startIdx + j] = tone * smoothEnvelope(u, 0.15, 0.25);
    }
  }
  return { pcm: normalizePeak(out, 0.82), sampleRate };
}

/**
 * Encode mono Float32Array PCM [-1..1] into a standard 16-bit WAV Blob.
 */
export function encodeWavBlob(pcm: Float32Array, sampleRate: number): Blob {
  const numSamples = pcm.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  const sr = Math.max(1, Math.round(sampleRate));
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
