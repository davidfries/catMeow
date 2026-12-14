/**
 * Browser Web Audio API helpers for microphone capture, Auto-Meow VAD, and audio file decoding.
 */

export async function decodeAudioFile(
  file: File
): Promise<{ pcm: Float32Array; sampleRate: number }> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const sampleRate = audioBuffer.sampleRate;
    const channels = audioBuffer.numberOfChannels;
    const length = audioBuffer.length;
    const mono = new Float32Array(length);

    if (channels === 1) {
      mono.set(audioBuffer.getChannelData(0));
    } else {
      for (let ch = 0; ch < channels; ch++) {
        const chData = audioBuffer.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          mono[i] += chData[i] / channels;
        }
      }
    }
    return { pcm: mono, sampleRate };
  } finally {
    await ctx.close();
  }
}

export interface MicCaptureCallbacks {
  onLevel?: (rms: number) => void;
  onFrequencyData?: (bins: Uint8Array) => void;
  onAutoMeowCaptured?: (pcm: Float32Array, sampleRate: number) => void;
  onError?: (message: string) => void;
}

export class MicrophoneCapture {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private muteGain: GainNode | null = null;

  private chunks: Float32Array[] = [];
  private sampleRate = 44100;
  private running = false;
  private autoDetect = false;

  // VAD state for Auto-Meow mode
  private vadRing: Float32Array[] = [];
  private vadActiveChunks: Float32Array[] = [];
  private vadSpeaking = false;
  private vadSilenceMs = 0;
  private vadSpeechMs = 0;
  private vadTotalMs = 0;
  private noiseFloor = 0.012;
  private rafId: number | null = null;

  private callbacks: MicCaptureCallbacks;

  constructor(callbacks: MicCaptureCallbacks) {
    this.callbacks = callbacks;
  }

  public setAutoDetect(enabled: boolean): void {
    this.autoDetect = enabled;
    this.chunks = [];
    this.resetVad();
  }

  public isRunning(): boolean {
    return this.running;
  }

  private resetVad(): void {
    this.vadRing = [];
    this.vadActiveChunks = [];
    this.vadSpeaking = false;
    this.vadSilenceMs = 0;
    this.vadSpeechMs = 0;
    this.vadTotalMs = 0;
  }

  public async start(autoDetect = false): Promise<number> {
    if (this.running) return this.sampleRate;
    this.autoDetect = autoDetect;
    this.chunks = [];
    this.resetVad();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        'Microphone API is not available in this browser or requires HTTPS.'
      );
    }

    try {
      // Disable browser voice-DSP so high-pitched cat meows, trills, and hisses are preserved intact
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      this.sampleRate = this.ctx.sampleRate;

      this.source = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.72;

      this.processor = this.ctx.createScriptProcessor(2048, 1, 1);
      this.muteGain = this.ctx.createGain();
      this.muteGain.gain.value = 0;

      this.processor.onaudioprocess = (ev) => {
        if (!this.running) return;
        const input = ev.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        copy.set(input);

        // Compute chunk RMS
        let sumSq = 0;
        for (let i = 0; i < copy.length; i++) {
          sumSq += copy[i] * copy[i];
        }
        const rms = Math.sqrt(sumSq / copy.length);
        this.callbacks.onLevel?.(rms);

        if (this.autoDetect) {
          this.processVadChunk(copy, rms);
        } else {
          this.chunks.push(copy);
        }
      };

      this.source.connect(this.analyser);
      this.source.connect(this.processor);
      this.processor.connect(this.muteGain);
      this.muteGain.connect(this.ctx.destination);

      this.running = true;
      this.pumpVisualizer();
      return this.sampleRate;
    } catch (err) {
      await this.stop();
      throw err;
    }
  }

  private processVadChunk(chunk: Float32Array, rms: number): void {
    const chunkMs = (chunk.length / this.sampleRate) * 1000;

    if (!this.vadSpeaking) {
      // Keep ~200ms pre-roll ring buffer
      this.vadRing.push(chunk);
      if (this.vadRing.length > 5) this.vadRing.shift();

      // Adaptive noise floor tracking during quiet intervals
      this.noiseFloor = this.noiseFloor * 0.94 + Math.min(rms, 0.08) * 0.06;
      const triggerThresh = Math.max(0.02, this.noiseFloor * 3.1);

      if (rms >= triggerThresh) {
        this.vadSpeaking = true;
        this.vadActiveChunks = [...this.vadRing];
        this.vadSpeechMs = chunkMs;
        this.vadTotalMs = chunkMs;
        this.vadSilenceMs = 0;
      }
    } else {
      this.vadActiveChunks.push(chunk);
      this.vadTotalMs += chunkMs;
      const holdThresh = Math.max(0.012, this.noiseFloor * 2.1);

      if (rms >= holdThresh) {
        this.vadSpeechMs += chunkMs;
        this.vadSilenceMs = 0;
      } else {
        this.vadSilenceMs += chunkMs;
      }

      // Trigger analysis after 360ms pause, 3.8s speech, or 5.0s total buffered burst
      if (
        (this.vadSilenceMs >= 360 && this.vadSpeechMs >= 160) ||
        this.vadSpeechMs >= 3800 ||
        (this.vadTotalMs >= 5000 && this.vadSpeechMs >= 160)
      ) {
        const merged = mergeChunks(this.vadActiveChunks);
        this.resetVad();
        this.callbacks.onAutoMeowCaptured?.(merged, this.sampleRate);
      } else if (
        (this.vadSilenceMs >= 420 && this.vadSpeechMs < 160) ||
        this.vadTotalMs >= 5000
      ) {
        // Ignore brief click/knock or prolonged sub-threshold noise
        this.resetVad();
      }
    }
  }

  private pumpVisualizer = (): void => {
    if (!this.running || !this.analyser) return;
    const freqBins = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(freqBins);
    this.callbacks.onFrequencyData?.(freqBins);
    this.rafId = requestAnimationFrame(this.pumpVisualizer);
  };

  public async stop(): Promise<{ pcm: Float32Array; sampleRate: number }> {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const pcm = mergeChunks(this.chunks);
    const sr = this.sampleRate;

    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    if (this.muteGain) {
      this.muteGain.disconnect();
      this.muteGain = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.ctx) {
      await this.ctx.close();
      this.ctx = null;
    }

    return { pcm, sampleRate: sr };
  }
}

function mergeChunks(chunks: Float32Array[]): Float32Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}
