import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  GraduationCap,
  HeartHandshake,
  Sparkles,
} from 'lucide-react';
import { INTENT_CATALOG } from '../audio/classifier';
import type { AnalysisResult, CatProfile, IntentId } from '../audio/types';

interface AnalysisDashboardProps {
  result: AnalysisResult;
  activeProfile: CatProfile;
  taughtIntentForCurrent: IntentId | null;
  onTeachIntent: (intentId: IntentId) => void;
}

export function AnalysisDashboard({
  result,
  activeProfile,
  taughtIntentForCurrent,
  onTeachIntent,
}: AnalysisDashboardProps) {
  const [selectedOtherIntent, setSelectedOtherIntent] = useState<IntentId>(
    result.intents[1]?.id ?? 'food_demand'
  );

  // Keep alternative intent selector aligned with the current clip's runner-up intent
  useEffect(() => {
    const fallback = result.intents[1]?.id ?? 'food_demand';
    setSelectedOtherIntent(fallback);
  }, [result.features, result.primaryIntent.id, result.intents]);

  const { features, temperament, primaryIntent, intents, evidence, bodyLanguage } = result;

  const valenceBadgeClass =
    temperament.valence >= 62
      ? 'border-teal-500/40 bg-teal-500/10 text-teal-300'
      : temperament.valence <= 40
      ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
      : 'border-amber-500/40 bg-amber-500/10 text-amber-300';

  const topIntents = intents.slice(0, 4);
  const maxMfccAbs = Math.max(1, ...features.mfccMean.slice(1).map((v) => Math.abs(v)));

  return (
    <div className="space-y-5">
      {/* Signal Warning */}
      {features.signalWarning && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 sm:text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{features.signalWarning}</span>
        </div>
      )}

      {/* Hero Translation Card + Calibration */}
      <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#161f2b] to-[#111822] p-5 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                {result.vocalizationLabel}
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${valenceBadgeClass}`}>
                {temperament.archetype}
              </span>
              {result.personalizedMatchCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-teal-400/40 bg-teal-400/15 px-2.5 py-0.5 text-xs font-medium text-teal-200">
                  <Sparkles className="h-3 w-3" />
                  Matched {result.personalizedMatchCount} {activeProfile.name} sample
                  {result.personalizedMatchCount > 1 ? 's' : ''}
                </span>
              )}
            </div>

            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {primaryIntent.label}
            </h2>
            <p className="text-base font-medium text-amber-200/95 sm:text-lg">
              {primaryIntent.shortPhrase}
            </p>
            <p className="text-xs text-slate-400">
              Phonetic signature: <span className="text-slate-300">{result.vocalizationPhoneticHint}</span>
            </p>
          </div>

          <div className="flex flex-col items-end rounded-xl border border-slate-700/70 bg-[#0d1117]/80 px-4 py-3 text-right">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Intent Confidence
            </span>
            <span className="font-mono-tech text-3xl font-bold text-amber-400">
              {primaryIntent.probability.toFixed(0)}%
            </span>
            <span className="text-[11px] text-slate-400">
              Signal quality {Math.round(features.catVocalConfidence * 100)}%
            </span>
          </div>
        </div>

        {/* Teach Your Cat (MeowTalk-style personalization loop) */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0d1117]/75 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <GraduationCap className="h-4 w-4 shrink-0 text-teal-400" />
            <span>
              Teach <strong className="text-slate-100">{activeProfile.name}</strong>’s personal
              vocabulary:
            </span>
            {taughtIntentForCurrent && (
              <span className="inline-flex items-center gap-1 rounded-md bg-teal-500/15 px-2 py-0.5 text-[11px] font-medium text-teal-300">
                <Check className="h-3 w-3" />
                Saved as {INTENT_CATALOG[taughtIntentForCurrent]?.label ?? taughtIntentForCurrent}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onTeachIntent(primaryIntent.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-500/15 px-2.5 py-1 text-xs font-medium text-teal-200 transition hover:bg-teal-500/25"
            >
              <Check className="h-3.5 w-3.5" />
              Spot on
            </button>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Correct intent label"
                value={selectedOtherIntent}
                onChange={(e) => setSelectedOtherIntent(e.target.value as IntentId)}
                className="rounded-lg border border-slate-700 bg-[#141b24] px-2 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                {(Object.keys(INTENT_CATALOG) as IntentId[]).map((id) => (
                  <option key={id} value={id}>
                    {INTENT_CATALOG[id].label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onTeachIntent(selectedOtherIntent)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-200"
              >
                Actually meant this
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Top Intents + Temperament Circumplex */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Ranked Probabilities */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#141b24]/95 p-5 shadow-xl lg:col-span-6">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">
            Approximate Meaning Probabilities
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Ranked acoustic intent likelihoods across feline behavioral contexts
          </p>

          <div className="mt-4 space-y-3.5">
            {topIntents.map((intent, idx) => (
              <div key={intent.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className={idx === 0 ? 'font-semibold text-white' : 'text-slate-300'}>
                    {intent.label}
                  </span>
                  <span className="font-mono-tech text-xs text-amber-300">
                    {intent.probability.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-800/90">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      idx === 0
                        ? 'bg-gradient-to-r from-amber-500 to-teal-400'
                        : idx === 1
                        ? 'bg-amber-500/70'
                        : 'bg-slate-600'
                    }`}
                    style={{ width: `${Math.max(3, intent.probability)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-slate-800 bg-[#0d1117]/75 p-3.5">
            <p className="text-xs leading-relaxed text-slate-300">{temperament.summary}</p>
          </div>
        </div>

        {/* Temperament Circumplex */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#141b24]/95 p-5 shadow-xl lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">
                Temperament Circumplex
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Valence (friendliness) × Arousal (energy) &amp; Assertiveness
              </p>
            </div>
            <HeartHandshake className="h-4 w-4 text-teal-400" />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-12 sm:items-center">
            <div className="sm:col-span-7">
              <svg viewBox="0 0 220 180" className="w-full rounded-xl border border-slate-800 bg-[#0d1117]">
                {/* Quadrant tints */}
                <rect x="20" y="15" width="90" height="75" fill="rgba(251, 113, 133, 0.06)" />
                <rect x="110" y="15" width="90" height="75" fill="rgba(45, 212, 191, 0.08)" />
                <rect x="20" y="90" width="90" height="75" fill="rgba(148, 163, 184, 0.05)" />
                <rect x="110" y="90" width="90" height="75" fill="rgba(245, 158, 11, 0.06)" />

                {/* Axes */}
                <line x1="20" y1="90" x2="200" y2="90" stroke="#334155" strokeDasharray="3 3" />
                <line x1="110" y1="15" x2="110" y2="165" stroke="#334155" strokeDasharray="3 3" />

                {/* Quadrant Labels */}
                <text x="26" y="27" fill="#fda4af" fontSize="8" fontFamily="Inter, sans-serif">
                  Defensive / Alert
                </text>
                <text x="194" y="27" textAnchor="end" fill="#5eead4" fontSize="8" fontFamily="Inter, sans-serif">
                  Playful / Excited
                </text>
                <text x="26" y="159" fill="#94a3b8" fontSize="8" fontFamily="Inter, sans-serif">
                  Lonely / Subdued
                </text>
                <text x="194" y="159" textAnchor="end" fill="#fcd34d" fontSize="8" fontFamily="Inter, sans-serif">
                  Calm / Content
                </text>

                {/* Marker */}
                {(() => {
                  const cx = 20 + (temperament.valence / 100) * 180;
                  const cy = 165 - (temperament.arousal / 100) * 150;
                  return (
                    <g>
                      <circle cx={cx} cy={cy} r="13" fill="rgba(245, 158, 11, 0.22)" />
                      <circle cx={cx} cy={cy} r="5.5" fill="#f59e0b" stroke="#fff" strokeWidth="1.5" />
                    </g>
                  );
                })()}
              </svg>
            </div>

            <div className="space-y-3 sm:col-span-5">
              <MetricMeter label="Valence (Positive)" value={temperament.valence} color="bg-teal-400" />
              <MetricMeter label="Arousal (Energy)" value={temperament.arousal} color="bg-amber-400" />
              <MetricMeter
                label="Assertiveness"
                value={temperament.assertiveness}
                color="bg-orange-400"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Acoustic Telemetry + Evidence & Body Language */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Bioacoustic Telemetry */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#141b24]/95 p-5 shadow-xl lg:col-span-6">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">
            Bioacoustic Telemetry
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <TelemetryBox
              label="Median F₀ Pitch"
              value={features.f0MedianHz > 0 ? `${Math.round(features.f0MedianHz)} Hz` : 'Unvoiced'}
            />
            <TelemetryBox
              label="Contour Slope"
              value={`${features.contourSlopeStPerSec >= 0 ? '+' : ''}${features.contourSlopeStPerSec.toFixed(1)} st/s`}
            />
            <TelemetryBox label="Active Duration" value={`${features.durationSec.toFixed(2)} s`} />
            <TelemetryBox label="Harmonicity (HNR)" value={`${features.hnrDb.toFixed(1)} dB`} />
            <TelemetryBox
              label="Spectral Center"
              value={`${Math.round(features.spectralCentroidHz)} Hz`}
            />
            <TelemetryBox
              label="Voicing / Bursts"
              value={`${Math.round(features.voicedRatio * 100)}% · ${features.energyBurstCount}x`}
            />
          </div>

          {/* 12-band MFCC profile (C1..C12) */}
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>Mel-Frequency Cepstral Profile (MFCC 1–12)</span>
              <span className="font-mono-tech">Timbre Fingerprint</span>
            </div>
            <div className="flex h-14 items-center gap-1 rounded-xl border border-slate-800 bg-[#0d1117] px-2.5 py-2">
              {features.mfccMean.slice(1, 13).map((coeff, i) => {
                const normH = Math.max(12, Math.round((Math.abs(coeff) / maxMfccAbs) * 100));
                return (
                  <div key={i} className="flex h-full flex-1 flex-col items-center justify-end">
                    <div
                      title={`MFCC ${i + 1}: ${coeff.toFixed(2)}`}
                      className={`w-full rounded-sm ${coeff >= 0 ? 'bg-teal-400/80' : 'bg-amber-400/75'}`}
                      style={{ height: `${normH}%` }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Evidence & Body Language Checklist */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#141b24]/95 p-5 shadow-xl lg:col-span-6">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">
            Acoustic Evidence &amp; Body Language Check
          </h3>

          <div className="mt-3 space-y-2">
            {evidence.map((item) => (
              <div
                key={item.metric}
                className="rounded-xl border border-slate-800/90 bg-[#0d1117]/75 px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-200">{item.metric}</span>
                  <span className="font-mono-tech text-amber-300">{item.value}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{item.interpretation}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-xl border border-teal-500/25 bg-teal-500/5 p-3.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-teal-300">
              <Eye className="h-3.5 w-3.5" />
              Confirm with Visual Body Language
            </div>
            <ul className="space-y-1 text-xs text-slate-300">
              <li>
                <strong className="text-slate-100">Ears:</strong> {bodyLanguage.ears}
              </li>
              <li>
                <strong className="text-slate-100">Tail:</strong> {bodyLanguage.tail}
              </li>
              <li>
                <strong className="text-slate-100">Eyes &amp; Posture:</strong>{' '}
                {bodyLanguage.eyesPosture}
              </li>
            </ul>
            {bodyLanguage.careNote && (
              <p className="mt-2 border-t border-teal-500/20 pt-2 text-[11px] text-amber-200/90">
                {bodyLanguage.careNote}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricMeter({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono-tech text-slate-100">{value}/100</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function TelemetryBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#0d1117]/80 px-3 py-2.5">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="mt-0.5 font-mono-tech text-sm font-semibold text-slate-100">{value}</div>
    </div>
  );
}
