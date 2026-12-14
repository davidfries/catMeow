/**
 * Pure TypeScript radix-2 Cooley-Tukey FFT and spectral helpers.
 */

export function nextPowerOfTwo(n: number): number {
  if (!Number.isFinite(n) || n <= 1) return 1;
  let p = 1;
  while (p < n && p < 0x40000000) p <<= 1;
  return p;
}

export function createHannWindow(size: number): Float32Array {
  const win = new Float32Array(size);
  if (size <= 1) {
    win.fill(1);
    return win;
  }
  const denom = size - 1;
  for (let i = 0; i < size; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / denom));
  }
  return win;
}

/**
 * In-place iterative radix-2 Cooley-Tukey FFT.
 * `re` and `im` must have identical power-of-two lengths.
 */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  if (n <= 1) return;

  // Bit-reversal permutation
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  // Butterfly stages
  for (let len = 2; len <= n; len <<= 1) {
    const halfLen = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wStepRe = Math.cos(angle);
    const wStepIm = Math.sin(angle);

    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < halfLen; k++) {
        const evenIdx = i + k;
        const oddIdx = evenIdx + halfLen;

        const oddRe = re[oddIdx] * wRe - im[oddIdx] * wIm;
        const oddIm = re[oddIdx] * wIm + im[oddIdx] * wRe;

        re[oddIdx] = re[evenIdx] - oddRe;
        im[oddIdx] = im[evenIdx] - oddIm;
        re[evenIdx] += oddRe;
        im[evenIdx] += oddIm;

        const nextWRe = wRe * wStepRe - wIm * wStepIm;
        wIm = wRe * wStepIm + wIm * wStepRe;
        wRe = nextWRe;
      }
    }
  }
}

/**
 * Compute single-sided magnitude spectrum (bins 0 .. fftSize/2).
 */
export function computeMagnitudeSpectrum(
  frame: Float32Array,
  window: Float32Array,
  fftSize: number
): Float32Array {
  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const len = Math.min(frame.length, fftSize);
  for (let i = 0; i < len; i++) {
    re[i] = frame[i] * window[i];
  }
  fft(re, im);

  const bins = (fftSize >> 1) + 1;
  const mag = new Float32Array(bins);
  for (let k = 0; k < bins; k++) {
    mag[k] = Math.hypot(re[k], im[k]);
  }
  return mag;
}
