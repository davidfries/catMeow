import { computeMagnitudeSpectrum, createHannWindow, fft, nextPowerOfTwo } from './fft';
import type { AcousticFeatures, ContourShape, PitchPoint, WaveformBar } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function hzToMel(hz: number): number {
  return 2595 * Math.log10(1 + hz / 700);
}

function melToHz(mel: number): number {
  return 700 * (Math.pow(10, mel / 2595) - 1);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = clamp((sorted.length - 1) * p, 0, sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  return percentile(s, 0.5);
}

interface MelFilterbank {
  filters: Float32Array[];
  numFilters: number;
}

function buildMelFilterbank(
  sampleRate: number,
  fftSize: number,
  numFilters = 26,
  lowHz = 80,
  highHzOverride?: number
): MelFilterbank {
  const numBins = (fftSize >> 1) + 1;
  const nyquist = sampleRate / 2;
  const highHz = Math.min(highHzOverride ?? 8000, nyquist - 20);
  const lowMel = hzToMel(lowHz);
  const highMel = hzToMel(Math.max(lowHz + 100, highHz));

  const melPoints = new Float32Array(numFilters + 2);
  for (let i = 0; i < numFilters + 2; i++) {
    melPoints[i] = lowMel + ((highMel - lowMel) * i) / (numFilters + 1);
  }

  const binIndices = new Float32Array(numFilters + 2);
  for (let i = 0; i < numFilters + 2; i++) {
    const hz = melToHz(melPoints[i]);
    binIndices[i] = clamp(Math.floor(((fftSize + 1) * hz) / sampleRate), 0, numBins - 1);
  }

  const filters: Float32Array[] = [];
  for (let m = 1; m <= numFilters; m++) {
    const f = new Float32Array(numBins);
    const left = binIndices[m - 1];
    const center = binIndices[m];
    const right = binIndices[m + 1];

    for (let k = Math.floor(left); k <= Math.ceil(center); k++) {
      if (center > left && k >= 0 && k < numBins) {
        f[k] = clamp((k - left) / (center - left), 0, 1);
      }
    }
    for (let k = Math.floor(center); k <= Math.ceil(right); k++) {
      if (right > center && k >= 0 && k < numBins) {
        f[k] = clamp((right - k) / (right - center), 0, 1);
      }
    }
    // Ensure at least one bin has weight if filter is narrow
    if (center >= 0 && center < numBins && f[Math.round(center)] === 0) {
      f[Math.round(center)] = 1;
    }
    filters.push(f);
  }

  return { filters, numFilters };
}

function computeMfccFromPower(
  powerSpec: Float32Array,
  filterbank: MelFilterbank,
  numCoeffs = 13
): number[] {
  const numFilters = filterbank.numFilters;
  const logMel = new Float32Array(numFilters);
  for (let m = 0; m < numFilters; m++) {
    const weights = filterbank.filters[m];
    let energy = 0;
    for (let k = 0; k < powerSpec.length; k++) {
      energy += powerSpec[k] * weights[k];
    }
    logMel[m] = Math.log(Math.max(1e-10, energy));
  }

  const coeffs = new Array<number>(numCoeffs).fill(0);
  const norm = Math.sqrt(2 / numFilters);
  for (let n = 0; n < numCoeffs; n++) {
    let sum = 0;
    for (let m = 0; m < numFilters; m++) {
      sum += logMel[m] * Math.cos((Math.PI * n * (m + 0.5)) / numFilters);
    }
    coeffs[n] = sum * (n === 0 ? Math.sqrt(1 / numFilters) : norm);
  }
  return coeffs;
}

interface YinPitchResult {
  f0Hz: number | null;
  confidence: number;
  hnrDb: number;
}

function estimateYinPitch(
  frame: Float32Array,
  sampleRate: number,
  minHz = 80,
  maxHz = 1850
): YinPitchResult {
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxLag = Math.min(Math.floor(frame.length / 2) - 2, Math.ceil(sampleRate / minHz));
  const windowLen = frame.length - maxLag - 1;
  if (windowLen < 32 || maxLag <= minLag) {
    return { f0Hz: null, confidence: 0, hnrDb: -5 };
  }

  // Compute mean-removed frame to avoid DC offset bias
  let mean = 0;
  for (let i = 0; i < frame.length; i++) mean += frame[i];
  mean /= frame.length;

  const x = new Float32Array(frame.length);
  let energy = 0;
  for (let i = 0; i < frame.length; i++) {
    const v = frame[i] - mean;
    x[i] = v;
    energy += v * v;
  }
  if (energy < 1e-8) {
    return { f0Hz: null, confidence: 0, hnrDb: -5 };
  }

  const diff = new Float32Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let sum = 0;
    for (let j = 0; j < windowLen; j++) {
      const d = x[j] - x[j + tau];
      sum += d * d;
    }
    diff[tau] = sum;
  }

  const cmnd = new Float32Array(maxLag + 1);
  cmnd[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    runningSum += diff[tau];
    cmnd[tau] = runningSum > 1e-12 ? (diff[tau] * tau) / runningSum : 1;
  }

  const absThreshold = 0.2;
  let bestTau = -1;
  for (let tau = minLag; tau <= maxLag; tau++) {
    if (cmnd[tau] < absThreshold) {
      while (tau + 1 <= maxLag && cmnd[tau + 1] < cmnd[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  if (bestTau === -1) {
    let minVal = Infinity;
    for (let tau = minLag; tau <= maxLag; tau++) {
      if (cmnd[tau] < minVal) {
        minVal = cmnd[tau];
        bestTau = tau;
      }
    }
  }

  if (bestTau <= 0) {
    return { f0Hz: null, confidence: 0, hnrDb: -5 };
  }

  const cmndMin = cmnd[bestTau];

  // Parabolic interpolation around bestTau
  let refinedTau = bestTau;
  if (bestTau > minLag && bestTau < maxLag) {
    const s0 = cmnd[bestTau - 1];
    const s1 = cmnd[bestTau];
    const s2 = cmnd[bestTau + 1];
    const denom = 2 * s1 - s2 - s0;
    if (Math.abs(denom) > 1e-9) {
      refinedTau = bestTau + clamp((s2 - s0) / (2 * denom), -0.5, 0.5);
    }
  }

  // Normalized autocorrelation at bestTau for physical HNR
  let acNum = 0;
  let e0 = 0;
  let e1 = 0;
  for (let j = 0; j < windowLen; j++) {
    const a = x[j];
    const b = x[j + bestTau];
    acNum += a * b;
    e0 += a * a;
    e1 += b * b;
  }
  const normAc = e0 > 1e-12 && e1 > 1e-12 ? clamp(acNum / Math.sqrt(e0 * e1), 0.01, 0.999) : 0.05;
  const hnrDb = clamp(10 * Math.log10(normAc / Math.max(0.001, 1 - normAc)), -10, 30);

  const confidence = clamp(1 - cmndMin, 0, 1);
  if (cmndMin > 0.36) {
    return { f0Hz: null, confidence, hnrDb };
  }

  const f0Hz = sampleRate / refinedTau;
  if (!Number.isFinite(f0Hz) || f0Hz < minHz || f0Hz > maxHz) {
    return { f0Hz: null, confidence: 0, hnrDb };
  }

  return { f0Hz, confidence, hnrDb };
}

function classifyContourShape(
  voicedPoints: { timeSec: number; f0Hz: number }[],
  medianHz: number,
  voicedRatio: number
): { shape: ContourShape; slopeStPerSec: number } {
  if (voicedRatio < 0.22 || voicedPoints.length < 3 || medianHz <= 0) {
    return { shape: 'unvoiced', slopeStPerSec: 0 };
  }

  const t0 = voicedPoints[0].timeSec;
  const times = voicedPoints.map((p) => p.timeSec - t0);
  const st = voicedPoints.map((p) => 12 * Math.log2(p.f0Hz / medianHz));

  const n = times.length;
  let meanT = 0;
  let meanSt = 0;
  for (let i = 0; i < n; i++) {
    meanT += times[i];
    meanSt += st[i];
  }
  meanT /= n;
  meanSt /= n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dt = times[i] - meanT;
    num += dt * (st[i] - meanSt);
    den += dt * dt;
  }
  const slope = den > 1e-6 ? num / den : 0;

  // Compare thirds to detect arched / u-shaped / erratic contours
  const third = Math.max(1, Math.floor(n / 3));
  const startMean = st.slice(0, third).reduce((a, b) => a + b, 0) / third;
  const midSlice = st.slice(third, Math.max(third + 1, n - third));
  const midMean = midSlice.reduce((a, b) => a + b, 0) / midSlice.length;
  const endSlice = st.slice(Math.max(0, n - third));
  const endMean = endSlice.reduce((a, b) => a + b, 0) / endSlice.length;

  const archPeak = midMean - Math.max(startMean, endMean);
  const spanSt = Math.max(...st) - Math.min(...st);

  // Measure frame-to-frame jitter to detect erratic shifts
  let jumpSum = 0;
  for (let i = 1; i < n; i++) {
    jumpSum += Math.abs(st[i] - st[i - 1]);
  }
  const avgJump = jumpSum / Math.max(1, n - 1);

  if (archPeak > 1.6 && midMean - startMean > 1.3 && midMean - endMean > 1.0) {
    return { shape: 'arched', slopeStPerSec: slope };
  }
  if (slope > 2.4 || endMean - startMean > 2.2) {
    return { shape: 'rising', slopeStPerSec: slope };
  }
  if (slope < -2.4 || endMean - startMean < -2.2) {
    return { shape: 'falling', slopeStPerSec: slope };
  }
  if (avgJump > 2.2 && spanSt > 6) {
    return { shape: 'erratic', slopeStPerSec: slope };
  }
  if (spanSt < 2.8 && Math.abs(slope) <= 2.4) {
    return { shape: 'flat', slopeStPerSec: slope };
  }
  if (archPeak > 1.1) {
    return { shape: 'arched', slopeStPerSec: slope };
  }
  return { shape: slope >= 0 ? 'rising' : 'falling', slopeStPerSec: slope };
}

function countEnergyBursts(rmsFrames: number[], hopSec: number): number {
  if (rmsFrames.length < 3) return rmsFrames.length > 0 ? 1 : 0;
  const peak = Math.max(...rmsFrames);
  if (peak < 1e-5) return 0;

  // Smooth lightly with 3-tap window
  const env = rmsFrames.map((_, i) => {
    const a = rmsFrames[Math.max(0, i - 1)];
    const b = rmsFrames[i];
    const c = rmsFrames[Math.min(rmsFrames.length - 1, i + 1)];
    return (a + 2 * b + c) / (4 * peak);
  });

  const minSpacingFrames = Math.max(2, Math.round(0.055 / Math.max(0.002, hopSec)));
  let bursts = 0;
  let inBurst = false;
  let lastPeakIdx = -minSpacingFrames;
  let localMinSincePeak = 0;

  for (let i = 0; i < env.length; i++) {
    const v = env[i];
    if (v < localMinSincePeak) localMinSincePeak = v;

    if (!inBurst && v >= 0.34 && i - lastPeakIdx >= minSpacingFrames && localMinSincePeak < 0.24) {
      bursts++;
      inBurst = true;
      lastPeakIdx = i;
      localMinSincePeak = v;
    } else if (inBurst && v < 0.2) {
      inBurst = false;
    }
  }

  return Math.max(1, bursts);
}

/**
 * Measure rhythmic amplitude modulation around 18-35 Hz (purr & trill pulse rate)
 * by sampling an RMS envelope at ~220 Hz and analyzing its spectrum.
 */
function computeModulationMetrics(
  activePcm: Float32Array,
  sampleRate: number,
  meanCentroidHz: number,
  voicedRatio: number,
  slopeStPerSec: number,
  hnrDb: number
): { purrScore: number; trillModulationScore: number } {
  const envRate = 220;
  const step = Math.max(16, Math.round(sampleRate / envRate));
  const win = Math.max(32, Math.round(sampleRate / 110));
  const numSamples = Math.floor((activePcm.length - win) / step);
  if (numSamples < 24) {
    return { purrScore: 0, trillModulationScore: 0 };
  }

  const env = new Float32Array(numSamples);
  let meanEnv = 0;
  for (let i = 0; i < numSamples; i++) {
    const start = i * step;
    let sumSq = 0;
    for (let j = 0; j < win; j++) {
      const s = activePcm[start + j];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / win);
    env[i] = rms;
    meanEnv += rms;
  }
  meanEnv /= numSamples;
  if (meanEnv < 1e-6) {
    return { purrScore: 0, trillModulationScore: 0 };
  }

  const fftSize = nextPowerOfTwo(Math.max(128, Math.min(1024, numSamples)));
  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const hann = createHannWindow(Math.min(numSamples, fftSize));
  const copyLen = Math.min(numSamples, fftSize);
  for (let i = 0; i < copyLen; i++) {
    re[i] = ((env[i] - meanEnv) / meanEnv) * hann[i];
  }
  fft(re, im);

  const actualEnvRate = sampleRate / step;
  const hzPerBin = actualEnvRate / fftSize;

  let band20to35 = 0;
  let totalModEnergy = 0;
  let peak20to35 = 0;

  const minBin = Math.max(1, Math.floor(3 / hzPerBin));
  const maxBin = Math.min((fftSize >> 1) - 1, Math.ceil(75 / hzPerBin));

  for (let k = minBin; k <= maxBin; k++) {
    const freq = k * hzPerBin;
    const p = re[k] * re[k] + im[k] * im[k];
    totalModEnergy += p;
    if (freq >= 18 && freq <= 36) {
      band20to35 += p;
      if (p > peak20to35) peak20to35 = p;
    }
  }

  const modRatio = totalModEnergy > 1e-9 ? clamp(band20to35 / totalModEnergy, 0, 1) : 0;

  // Low-frequency energy dominance helps distinguish purrs from bright trills
  const lowCentroidFactor = clamp((900 - meanCentroidHz) / 550, 0, 1);
  const purrScore = clamp(
    modRatio * 0.85 * lowCentroidFactor + (meanCentroidHz < 450 && modRatio > 0.25 ? 0.25 : 0),
    0,
    1
  );

  // Trill combines rhythmic 18-36 Hz modulation with rising melodic vocalization & high HNR
  const riseFactor = clamp((slopeStPerSec + 1) / 7, 0, 1);
  const tonalFactor = clamp((hnrDb + 2) / 14, 0, 1) * clamp(voicedRatio / 0.65, 0, 1);
  const trillModulationScore = clamp(
    modRatio * 0.75 + tonalFactor * riseFactor * 0.45,
    0,
    1
  );

  return { purrScore, trillModulationScore };
}

export function extractAcousticFeatures(
  rawPcm: Float32Array,
  sampleRate: number
): AcousticFeatures {
  const safeSr = Number.isFinite(sampleRate) && sampleRate >= 8000 ? sampleRate : 44100;
  const totalDurationSec = rawPcm.length / safeSr;

  if (rawPcm.length < 256) {
    return createEmptyFeatures(safeSr, totalDurationSec, 'Recording is too short to analyze.');
  }

  // Raw peak & frame RMS
  let rawPeak = 0;
  for (let i = 0; i < rawPcm.length; i++) {
    const a = Math.abs(rawPcm[i]);
    if (a > rawPeak) rawPeak = a;
  }

  let signalWarning: string | null = null;
  if (rawPeak < 0.004) {
    signalWarning = 'Audio is very quiet — move closer to your cat or check microphone gain.';
  } else if (rawPeak > 0.995) {
    signalWarning = 'Audio clipped slightly — try holding the mic a little farther away.';
  }

  const frameSize = nextPowerOfTwo(clamp(Math.round(safeSr * 0.046), 1024, 4096));
  const hopSize = clamp(Math.round(safeSr * 0.012), 256, 1024);
  const hopSec = hopSize / safeSr;

  const rawFrameRms: number[] = [];
  for (let start = 0; start + frameSize <= rawPcm.length; start += hopSize) {
    let sumSq = 0;
    for (let i = 0; i < frameSize; i++) {
      const s = rawPcm[start + i];
      sumSq += s * s;
    }
    rawFrameRms.push(Math.sqrt(sumSq / frameSize));
  }

  if (rawFrameRms.length === 0) {
    return createEmptyFeatures(safeSr, totalDurationSec, 'Audio clip is shorter than one analysis window.');
  }

  const sortedRms = [...rawFrameRms].sort((a, b) => a - b);
  const noiseFloor = percentile(sortedRms, 0.15);
  const activeThresh = Math.max(noiseFloor * 2.8, rawPeak * 0.06, 0.008);

  let firstActiveFrame = -1;
  let lastActiveFrame = -1;
  for (let i = 0; i < rawFrameRms.length; i++) {
    if (rawFrameRms[i] >= activeThresh) {
      if (firstActiveFrame === -1) firstActiveFrame = i;
      lastActiveFrame = i;
    }
  }

  if (firstActiveFrame === -1) {
    firstActiveFrame = 0;
    lastActiveFrame = rawFrameRms.length - 1;
    if (!signalWarning) {
      signalWarning = 'No distinct vocalization stood out above background noise.';
    }
  }

  const padSamples = Math.round(safeSr * 0.07);
  const activeStartSample = Math.max(0, firstActiveFrame * hopSize - padSamples);
  const activeEndSample = Math.min(
    rawPcm.length,
    lastActiveFrame * hopSize + frameSize + padSamples
  );

  const activeStartSec = activeStartSample / safeSr;
  const activeEndSec = activeEndSample / safeSr;
  const durationSec = Math.max(0.05, activeEndSec - activeStartSec);

  const rawActive = rawPcm.subarray(activeStartSample, activeEndSample);

  // Measure un-normalized active RMS dB
  let activePeak = 0;
  let activeSumSq = 0;
  for (let i = 0; i < rawActive.length; i++) {
    const s = rawActive[i];
    const a = Math.abs(s);
    if (a > activePeak) activePeak = a;
    activeSumSq += s * s;
  }
  const activeMeanRms = Math.sqrt(activeSumSq / Math.max(1, rawActive.length));
  const rmsPeakDb = clamp(20 * Math.log10(Math.max(1e-6, activePeak)), -80, 0);
  const rmsMeanDb = clamp(20 * Math.log10(Math.max(1e-6, activeMeanRms)), -80, 0);

  // Gently normalize active segment for consistent DSP thresholds
  const activePcm = new Float32Array(rawActive.length);
  const normGain = activePeak > 0.002 ? 0.85 / activePeak : 1;
  for (let i = 0; i < rawActive.length; i++) {
    activePcm[i] = rawActive[i] * normGain;
  }

  // Frame analysis across active segment
  const hann = createHannWindow(frameSize);
  const filterbank = buildMelFilterbank(safeSr, frameSize, 26, 80);
  const numBins = (frameSize >> 1) + 1;
  const hzPerBin = safeSr / frameSize;
  const specMaxHz = Math.min(5500, safeSr / 2);
  const specMaxBin = Math.min(numBins - 1, Math.ceil(specMaxHz / hzPerBin));
  const targetSpecBins = 96;

  const f0Contour: PitchPoint[] = [];
  const voicedPoints: { timeSec: number; f0Hz: number }[] = [];
  const hnrValues: number[] = [];
  const centroidValues: number[] = [];
  const flatnessValues: number[] = [];
  const zcrValues: number[] = [];
  const activeRmsFrames: number[] = [];
  const mfccAccum = new Array<number>(13).fill(0);
  const rawSpecCols: number[][] = [];
  let frameWeightTotal = 0;

  const numActiveFrames = Math.max(1, Math.floor((activePcm.length - frameSize) / hopSize) + 1);
  // If activePcm is slightly shorter than frameSize, pad one frame
  for (let fIdx = 0; fIdx < numActiveFrames; fIdx++) {
    const start = fIdx * hopSize;
    const frame = new Float32Array(frameSize);
    const copyLen = Math.min(frameSize, activePcm.length - start);
    if (copyLen > 0) {
      frame.set(activePcm.subarray(start, start + copyLen));
    }

    let sumSq = 0;
    let zc = 0;
    for (let i = 0; i < frameSize; i++) {
      const s = frame[i];
      sumSq += s * s;
      if (i > 0 && ((s >= 0 && frame[i - 1] < 0) || (s < 0 && frame[i - 1] >= 0))) {
        zc++;
      }
    }
    const frameRms = Math.sqrt(sumSq / frameSize);
    activeRmsFrames.push(frameRms);
    const isAudibleFrame = frameRms > 0.035;

    const mag = computeMagnitudeSpectrum(frame, hann, frameSize);
    const power = new Float32Array(numBins);
    let centroidWeightSum = 0;
    let weightedFreqSum = 0;
    let logPowerSum = 0;
    let powerSum = 0;
    let validFlatBins = 0;

    for (let k = 1; k < numBins; k++) {
      const m = mag[k];
      const p = m * m;
      power[k] = p;
      const freq = k * hzPerBin;
      if (freq <= 10000) {
        centroidWeightSum += p;
        weightedFreqSum += p * freq;
      }
      if (freq >= 80 && freq <= 8000) {
        logPowerSum += Math.log(Math.max(1e-12, p));
        powerSum += p;
        validFlatBins++;
      }
    }

    // Resample spectrogram column to 96 bins (0..5500 Hz)
    const specCol = new Array<number>(targetSpecBins);
    for (let b = 0; b < targetSpecBins; b++) {
      const binPos = (b / (targetSpecBins - 1)) * specMaxBin;
      const lo = Math.floor(binPos);
      const hi = Math.min(specMaxBin, Math.ceil(binPos));
      const frac = binPos - lo;
      const val = mag[lo] * (1 - frac) + mag[hi] * frac;
      // Convert magnitude to normalized dB [0..1]
      const db = 20 * Math.log10(Math.max(1e-5, val / (frameSize * 0.25)));
      specCol[b] = clamp((db + 65) / 65, 0, 1);
    }
    rawSpecCols.push(specCol);

    const timeSec = (start + frameSize * 0.5) / safeSr;
    const yin = isAudibleFrame
      ? estimateYinPitch(frame, safeSr, 80, 1850)
      : { f0Hz: null, confidence: 0, hnrDb: -5 };

    f0Contour.push({
      timeSec,
      f0Hz: yin.f0Hz,
      confidence: yin.confidence,
    });

    if (isAudibleFrame) {
      const weight = frameRms;
      frameWeightTotal += weight;

      const centroid = centroidWeightSum > 1e-10 ? weightedFreqSum / centroidWeightSum : 0;
      centroidValues.push(centroid);

      const arithMean = validFlatBins > 0 ? powerSum / validFlatBins : 1e-12;
      const geomMean = validFlatBins > 0 ? Math.exp(logPowerSum / validFlatBins) : 0;
      const flatness = arithMean > 1e-12 ? clamp(geomMean / arithMean, 0, 1) : 0;
      flatnessValues.push(flatness);

      zcrValues.push(zc / frameSize);
      hnrValues.push(yin.hnrDb);

      const mfcc = computeMfccFromPower(power, filterbank, 13);
      for (let c = 0; c < 13; c++) {
        mfccAccum[c] += mfcc[c] * weight;
      }

      if (yin.f0Hz !== null) {
        voicedPoints.push({ timeSec, f0Hz: yin.f0Hz });
      }
    }
  }

  // Downsample spectrogram to max 180 columns
  const maxSpecCols = 180;
  let spectrogram = rawSpecCols;
  if (rawSpecCols.length > maxSpecCols) {
    spectrogram = [];
    for (let c = 0; c < maxSpecCols; c++) {
      const idx = Math.floor((c / (maxSpecCols - 1)) * (rawSpecCols.length - 1));
      spectrogram.push(rawSpecCols[idx]);
    }
  }

  // Waveform bars (200 min/max pairs across active audio)
  const numBars = 200;
  const waveform: WaveformBar[] = [];
  for (let b = 0; b < numBars; b++) {
    const start = Math.floor((b * activePcm.length) / numBars);
    const end = Math.max(start + 1, Math.floor(((b + 1) * activePcm.length) / numBars));
    let mn = 1;
    let mx = -1;
    for (let i = start; i < end && i < activePcm.length; i++) {
      const s = activePcm[i];
      if (s < mn) mn = s;
      if (s > mx) mx = s;
    }
    if (mn > mx) {
      mn = 0;
      mx = 0;
    }
    waveform.push({ min: mn, max: mx });
  }

  const audibleCount = Math.max(1, centroidValues.length);
  const voicedRatio = clamp(voicedPoints.length / audibleCount, 0, 1);

  const f0Values = voicedPoints.map((p) => p.f0Hz);
  const f0Sorted = [...f0Values].sort((a, b) => a - b);
  const f0MeanHz = f0Values.length > 0 ? f0Values.reduce((a, b) => a + b, 0) / f0Values.length : 0;
  const f0MedianHz = f0Values.length > 0 ? percentile(f0Sorted, 0.5) : 0;
  const f0MinHz = f0Values.length > 0 ? percentile(f0Sorted, 0.1) : 0;
  const f0MaxHz = f0Values.length > 0 ? percentile(f0Sorted, 0.9) : 0;
  const f0RangeSemitones =
    f0MinHz > 0 && f0MaxHz > f0MinHz ? clamp(12 * Math.log2(f0MaxHz / f0MinHz), 0, 36) : 0;

  const { shape: contourShape, slopeStPerSec } = classifyContourShape(
    voicedPoints,
    f0MedianHz,
    voicedRatio
  );

  const hnrDb = hnrValues.length > 0 ? median(hnrValues) : 0;
  const spectralCentroidHz = centroidValues.length > 0 ? median(centroidValues) : 0;
  const spectralFlatness = flatnessValues.length > 0 ? median(flatnessValues) : 0;
  const zeroCrossingRate = zcrValues.length > 0 ? median(zcrValues) : 0;

  const mfccMean = mfccAccum.map((v) =>
    frameWeightTotal > 1e-9 ? v / frameWeightTotal : 0
  );

  const energyBurstCount = countEnergyBursts(activeRmsFrames, hopSec);
  const { purrScore, trillModulationScore } = computeModulationMetrics(
    activePcm,
    safeSr,
    spectralCentroidHz,
    voicedRatio,
    slopeStPerSec,
    hnrDb
  );

  // Estimate overall cat vocalization confidence
  const energyConfidence = clamp((rmsPeakDb + 55) / 35, 0, 1);
  const durationConfidence = durationSec >= 0.14 && durationSec <= 6 ? 1 : 0.65;
  const catVocalConfidence = clamp(energyConfidence * durationConfidence, 0.05, 0.99);

  return {
    sampleRate: safeSr,
    durationSec,
    totalDurationSec,
    activeStartSec,
    activeEndSec,
    f0MeanHz,
    f0MedianHz,
    f0MinHz,
    f0MaxHz,
    f0RangeSemitones,
    contourShape,
    contourSlopeStPerSec: slopeStPerSec,
    f0Contour,
    voicedRatio,
    hnrDb,
    spectralCentroidHz,
    spectralFlatness,
    zeroCrossingRate,
    rmsPeakDb,
    rmsMeanDb,
    energyBurstCount,
    trillModulationScore,
    purrScore,
    mfccMean,
    spectrogram,
    spectrogramMaxHz: specMaxHz,
    waveform,
    catVocalConfidence,
    signalWarning,
  };
}

function createEmptyFeatures(
  sampleRate: number,
  totalDurationSec: number,
  warning: string
): AcousticFeatures {
  return {
    sampleRate,
    durationSec: Math.max(0.05, totalDurationSec),
    totalDurationSec,
    activeStartSec: 0,
    activeEndSec: totalDurationSec,
    f0MeanHz: 0,
    f0MedianHz: 0,
    f0MinHz: 0,
    f0MaxHz: 0,
    f0RangeSemitones: 0,
    contourShape: 'unvoiced',
    contourSlopeStPerSec: 0,
    f0Contour: [],
    voicedRatio: 0,
    hnrDb: 0,
    spectralCentroidHz: 0,
    spectralFlatness: 0,
    zeroCrossingRate: 0,
    rmsPeakDb: -80,
    rmsMeanDb: -80,
    energyBurstCount: 0,
    trillModulationScore: 0,
    purrScore: 0,
    mfccMean: new Array(13).fill(0),
    spectrogram: [],
    spectrogramMaxHz: Math.min(5500, sampleRate / 2),
    waveform: Array.from({ length: 60 }, () => ({ min: 0, max: 0 })),
    catVocalConfidence: 0.05,
    signalWarning: warning,
  };
}
