import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Waves } from 'lucide-react';
import type { AcousticFeatures } from '../audio/types';

interface AcousticCanvasProps {
  features: AcousticFeatures | null;
  audioUrl: string | null;
  isRecording: boolean;
  liveBins: Uint8Array | null;
}

function infernoColor(v: number): [number, number, number] {
  // Smooth 5-stop bioacoustic colormap (obsidian -> violet -> crimson -> amber -> cream)
  const stops: [number, [number, number, number]][] = [
    [0.0, [13, 17, 23]],
    [0.25, [48, 22, 84]],
    [0.5, [154, 42, 76]],
    [0.78, [245, 148, 22]],
    [1.0, [254, 240, 178]],
  ];
  const clamped = Math.max(0, Math.min(1, v));
  for (let i = 1; i < stops.length; i++) {
    const [p1, c1] = stops[i - 1];
    const [p2, c2] = stops[i];
    if (clamped <= p2) {
      const t = (clamped - p1) / (p2 - p1);
      return [
        Math.round(c1[0] + (c2[0] - c1[0]) * t),
        Math.round(c1[1] + (c2[1] - c1[1]) * t),
        Math.round(c1[2] + (c2[2] - c1[2]) * t),
      ];
    }
  }
  return [254, 240, 178];
}

export function AcousticCanvas({
  features,
  audioUrl,
  isRecording,
  liveBins,
}: AcousticCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [viewMode, setViewMode] = useState<'spectrogram' | 'waveform'>('spectrogram');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playProgress, setPlayProgress] = useState(0);
  const [canvasResizeTick, setCanvasResizeTick] = useState(0);

  useEffect(() => {
    setIsPlaying(false);
    setPlayProgress(0);
  }, [audioUrl]);

  // Pause playback cleanly if recording starts
  useEffect(() => {
    if (isRecording && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
  }, [isRecording]);

  // Redraw canvas crisply on container resize
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      setCanvasResizeTick((t) => t + 1);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Playback progress animation synced to trimmed active vocalization window
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    let raf: number | null = null;
    const stopRaf = () => {
      if (raf !== null) {
        cancelAnimationFrame(raf);
        raf = null;
      }
    };

    const tick = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        if (features && features.activeEndSec > features.activeStartSec) {
          const activeDur = Math.max(0.05, features.activeEndSec - features.activeStartSec);
          setPlayProgress((audio.currentTime - features.activeStartSec) / activeDur);
        } else {
          setPlayProgress(audio.currentTime / audio.duration);
        }
      }
      if (!audio.paused && !audio.ended) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = null;
      }
    };

    const onPlay = () => {
      setIsPlaying(true);
      stopRaf();
      raf = requestAnimationFrame(tick);
    };
    const onPause = () => {
      setIsPlaying(false);
      stopRaf();
    };
    const onEnded = () => {
      setIsPlaying(false);
      setPlayProgress(0);
      stopRaf();
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    return () => {
      stopRaf();
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, [audioUrl, features]);

  // Draw Spectrogram / Waveform / Live Spectrum
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || 720;
    const height = canvas.clientHeight || 220;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0b0f15';
    ctx.fillRect(0, 0, width, height);

    const padLeft = 42;
    const padRight = 12;
    const padTop = 12;
    const padBottom = 24;
    const plotW = Math.max(40, width - padLeft - padRight);
    const plotH = Math.max(40, height - padTop - padBottom);

    // Live recording spectrum visualizer
    if (isRecording && liveBins) {
      const bars = 64;
      const barW = plotW / bars;
      for (let i = 0; i < bars; i++) {
        const binIdx = Math.floor((i / bars) * Math.min(liveBins.length, 180));
        const val = liveBins[binIdx] / 255;
        const barH = Math.max(2, val * plotH);
        const [r, g, b] = infernoColor(0.2 + val * 0.8);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(
          padLeft + i * barW + 1,
          padTop + plotH - barH,
          Math.max(2, barW - 2),
          barH
        );
      }

      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px JetBrains Mono, monospace';
      ctx.fillText('LIVE', 8, padTop + 12);
      ctx.fillText('0 kHz', padLeft, height - 6);
      ctx.fillText('Live Mic Spectrum', padLeft + plotW / 2 - 50, height - 6);
      ctx.restore();
      return;
    }

    if (!features || features.spectrogram.length === 0) {
      ctx.strokeStyle = 'rgba(148,163,184,0.12)';
      ctx.beginPath();
      ctx.moveTo(padLeft, padTop + plotH / 2);
      ctx.lineTo(padLeft + plotW, padTop + plotH / 2);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'Record a meow, drop an audio file, or pick a synthesized sample above.',
        width / 2,
        height / 2 + 4
      );
      ctx.restore();
      return;
    }

    if (viewMode === 'spectrogram') {
      const cols = features.spectrogram.length;
      const bins = features.spectrogram[0].length;
      const colW = plotW / cols;
      const binH = plotH / bins;

      for (let c = 0; c < cols; c++) {
        const col = features.spectrogram[c];
        const x = padLeft + c * colW;
        for (let b = 0; b < bins; b++) {
          const [r, g, bl] = infernoColor(col[b]);
          ctx.fillStyle = `rgb(${r},${g},${bl})`;
          const y = padTop + plotH - (b + 1) * binH;
          ctx.fillRect(x, y, Math.ceil(colW) + 0.5, Math.ceil(binH) + 0.5);
        }
      }

      // Draw F0 pitch contour overlay (mapped onto 0..spectrogramMaxHz)
      const maxHz = features.spectrogramMaxHz || 5500;
      const contour = features.f0Contour;
      if (contour.length > 0) {
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#2dd4bf';
        ctx.shadowColor = 'rgba(45, 212, 191, 0.75)';
        ctx.shadowBlur = 6;

        let drawing = false;
        let runLen = 0;
        let lastX = 0;
        let lastY = 0;
        ctx.beginPath();
        for (let i = 0; i < contour.length; i++) {
          const pt = contour[i];
          if (pt.f0Hz === null || pt.f0Hz > maxHz) {
            if (drawing && runLen === 1) {
              ctx.lineTo(lastX + 0.5, lastY);
            }
            drawing = false;
            runLen = 0;
            continue;
          }
          const normX = Math.max(0, Math.min(1, pt.timeSec / Math.max(0.05, features.durationSec)));
          const x = padLeft + normX * plotW;
          const y = padTop + plotH - (pt.f0Hz / maxHz) * plotH;
          if (!drawing) {
            ctx.moveTo(x, y);
            drawing = true;
            runLen = 1;
          } else {
            ctx.lineTo(x, y);
            runLen++;
          }
          lastX = x;
          lastY = y;
        }
        if (drawing && runLen === 1) {
          ctx.lineTo(lastX + 0.5, lastY);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // Frequency Y-axis ticks
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      const ticksKhz = [0, 1, 2, 3, 4, 5];
      for (const khz of ticksKhz) {
        const y = padTop + plotH - ((khz * 1000) / maxHz) * plotH;
        if (y >= padTop && y <= padTop + plotH + 4) {
          ctx.fillText(`${khz}k`, padLeft - 6, y + 3);
          ctx.strokeStyle = 'rgba(148,163,184,0.12)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(padLeft, y);
          ctx.lineTo(padLeft + plotW, y);
          ctx.stroke();
        }
      }
    } else {
      // Waveform view
      const bars = features.waveform;
      const barW = plotW / Math.max(1, bars.length);
      const midY = padTop + plotH / 2;

      ctx.strokeStyle = 'rgba(148,163,184,0.16)';
      ctx.beginPath();
      ctx.moveTo(padLeft, midY);
      ctx.lineTo(padLeft + plotW, midY);
      ctx.stroke();

      for (let i = 0; i < bars.length; i++) {
        const x = padLeft + i * barW;
        const yTop = midY - bars[i].max * (plotH * 0.46);
        const yBot = midY - bars[i].min * (plotH * 0.46);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(x, yTop, Math.max(1.5, barW - 0.8), Math.max(2, yBot - yTop));
      }

      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('+1.0', padLeft - 6, padTop + 10);
      ctx.fillText('0.0', padLeft - 6, midY + 3);
      ctx.fillText('-1.0', padLeft - 6, padTop + plotH);
    }

    // Time X-axis labels
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('0.00s', padLeft, height - 6);
    ctx.textAlign = 'center';
    ctx.fillText(`${(features.durationSec / 2).toFixed(2)}s`, padLeft + plotW / 2, height - 6);
    ctx.textAlign = 'right';
    ctx.fillText(`${features.durationSec.toFixed(2)}s`, padLeft + plotW, height - 6);

    // Playhead scrubber
    if (playProgress > 0 && playProgress < 1) {
      const px = padLeft + playProgress * plotW;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, padTop);
      ctx.lineTo(px, padTop + plotH);
      ctx.stroke();
    }

    ctx.restore();
  }, [features, viewMode, isRecording, liveBins, playProgress, canvasResizeTick]);

  const togglePlayback = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().catch(() => {
        setIsPlaying(false);
      });
    } else {
      audio.pause();
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-[#141b24]/95 p-4 shadow-xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Waves className="h-4 w-4 text-teal-400" />
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Acoustic Spectrogram &amp; F₀ Pitch Contour
          </h2>
          {features && !isRecording && (
            <span className="hidden items-center gap-1.5 rounded-full bg-teal-500/10 px-2 py-0.5 text-[11px] text-teal-300 sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
              Cyan line = Fundamental Pitch (F₀)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {audioUrl && <audio ref={audioRef} src={audioUrl} className="hidden" />}
          {audioUrl && !isRecording && (
            <button
              type="button"
              onClick={togglePlayback}
              className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Play Clip</span>
                </>
              )}
            </button>
          )}

          <div className="flex rounded-lg border border-slate-700/80 bg-[#0d1117] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('spectrogram')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === 'spectrogram'
                  ? 'bg-slate-800 text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Spectrogram
            </button>
            <button
              type="button"
              onClick={() => setViewMode('waveform')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === 'waveform'
                  ? 'bg-slate-800 text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Waveform
            </button>
          </div>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        className="h-52 w-full rounded-xl border border-slate-800/80 bg-[#0b0f15] sm:h-56"
      />
    </div>
  );
}
