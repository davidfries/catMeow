import { useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Mic,
  Play,
  Radio,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import { DEMO_PRESETS } from '../audio/synthesizer';
import type { DemoPresetId } from '../audio/types';

interface CaptureStudioProps {
  isRecording: boolean;
  autoDetect: boolean;
  recordingSeconds: number;
  liveLevel: number;
  activeSourceLabel: string | null;
  micError: string | null;
  isBusy: boolean;
  onToggleRecord: () => void;
  onToggleAutoDetect: (enabled: boolean) => void;
  onUploadFile: (file: File) => void;
  onSelectDemo: (presetId: DemoPresetId) => void;
}

export function CaptureStudio({
  isRecording,
  autoDetect,
  recordingSeconds,
  liveLevel,
  activeSourceLabel,
  micError,
  isBusy,
  onToggleRecord,
  onToggleAutoDetect,
  onUploadFile,
  onSelectDemo,
}: CaptureStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const levelPct = Math.min(100, Math.round(liveLevel * 420));

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-[#141b24]/95 p-4 shadow-xl sm:p-5">
      <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
        {/* Left: Live Microphone Capture */}
        <div className="flex flex-col gap-3 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Live Acoustic Capture
            </span>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={autoDetect}
                onChange={(e) => onToggleAutoDetect(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-800 accent-teal-400"
              />
              <span className="flex items-center gap-1">
                <Radio className="h-3.5 w-3.5 text-teal-400" />
                Auto-Detect Meows
              </span>
            </label>
          </div>

          <div className="flex items-center gap-4 rounded-xl border border-slate-800 bg-[#0d1117]/80 p-3.5">
            <div className="relative flex shrink-0 items-center justify-center">
              {isRecording && (
                <span className="animate-pulse-ring absolute inset-0 rounded-full bg-rose-500/35" />
              )}
              <button
                type="button"
                disabled={isBusy}
                onClick={onToggleRecord}
                className={`relative flex h-14 w-14 items-center justify-center rounded-full font-medium shadow-lg transition focus:outline-none focus:ring-2 focus:ring-amber-400/60 ${
                  isRecording
                    ? 'bg-rose-500 text-white hover:bg-rose-400'
                    : 'bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950 hover:from-amber-400 hover:to-orange-400'
                }`}
                aria-label={isRecording ? 'Stop recording' : 'Start microphone recording'}
              >
                {isRecording ? (
                  <Square className="h-5 w-5 fill-current" />
                ) : (
                  <Mic className="h-6 w-6" />
                )}
              </button>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-100">
                  {isRecording
                    ? autoDetect
                      ? 'Listening for cat meows…'
                      : 'Recording microphone…'
                    : 'Tap Mic to Record Cat'}
                </p>
                <span className="font-mono-tech text-xs text-amber-300">
                  {isRecording ? formatTimer(recordingSeconds) : '44.1 kHz'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {isRecording
                  ? autoDetect
                    ? 'Automatically analyzes each vocal burst after a brief pause.'
                    : 'Tap Stop when your cat finishes meowing.'
                  : 'Raw acoustic mode (browser speech suppression disabled).'}
              </p>

              {/* Level Meter */}
              <div className="mt-2.5 flex items-center gap-2">
                <Activity className="h-3.5 w-3.5 text-slate-500" />
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all duration-75 ${
                      levelPct > 78
                        ? 'bg-rose-400'
                        : levelPct > 35
                        ? 'bg-teal-400'
                        : 'bg-amber-400'
                    }`}
                    style={{ width: `${isRecording ? Math.max(4, levelPct) : 0}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {micError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{micError}</span>
            </div>
          )}
        </div>

        {/* Center: Audio File Dropzone */}
        <div className="lg:col-span-3">
          <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
            Upload Audio Clip
          </span>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isBusy) setIsDragging(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setIsDragging(false);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (isBusy) return;
              const file = e.dataTransfer.files?.[0];
              if (file) onUploadFile(file);
            }}
            onClick={() => {
              if (!isBusy) fileInputRef.current?.click();
            }}
            role="button"
            tabIndex={isBusy ? -1 : 0}
            aria-disabled={isBusy}
            onKeyDown={(e) => {
              if (!isBusy && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex h-[106px] flex-col items-center justify-center rounded-xl border border-dashed px-3 text-center transition ${
              isBusy
                ? 'cursor-not-allowed border-slate-800 bg-[#0d1117]/40 opacity-60'
                : isDragging
                ? 'cursor-pointer border-amber-400 bg-amber-500/10'
                : 'cursor-pointer border-slate-700 bg-[#0d1117]/60 hover:border-amber-500/50 hover:bg-[#0d1117]'
            }`}
          >
            <Upload className="mb-1.5 h-5 w-5 text-amber-400" />
            <p className="text-xs font-medium text-slate-200">
              Drop or browse audio file
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              WAV, MP3, M4A, OGG, WebM
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadFile(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Right: Synthesized Bioacoustic Test Samples */}
        <div className="lg:col-span-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Volume2 className="h-3.5 w-3.5 text-amber-400" />
              Try Synthesized Cat Presets
            </span>
            {activeSourceLabel && (
              <span className="truncate text-[11px] text-teal-300">
                Active: {activeSourceLabel}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DEMO_PRESETS.map((preset) => {
              const isActive = activeSourceLabel === preset.label;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onSelectDemo(preset.id)}
                  title={`${preset.subtitle} — ${preset.expectedHint}`}
                  className={`group flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                      : 'border-slate-700/80 bg-[#0d1117]/80 text-slate-300 hover:border-amber-500/40 hover:text-white'
                  }`}
                >
                  <Play className="h-3 w-3 text-amber-400 transition group-hover:scale-110" />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
