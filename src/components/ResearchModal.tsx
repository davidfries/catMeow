import { useEffect } from 'react';
import { BookOpen, FlaskConical, ShieldAlert, X } from 'lucide-react';

interface ResearchModalProps {
  onClose: () => void;
}

export function ResearchModal({ onClose }: ResearchModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Feline Bioacoustics and Research Behind MeowScope"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#141b24] p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-teal-400" />
            <h2 className="font-display text-lg font-bold text-white">
              Feline Bioacoustics &amp; Research Behind MeowScope
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs leading-relaxed text-slate-300 sm:text-sm">
          <div className="rounded-xl border border-slate-800 bg-[#0d1117]/80 p-4">
            <h3 className="font-display text-sm font-semibold text-amber-300">
              1. MeowTalk (Javier Sanchez / Akvelon, 2020)
            </h3>
            <p className="mt-1 text-slate-300">
              The popular Android/iOS app demonstrated a two-stage pipeline: first separating feline
              vocalizations from household noise, then mapping acoustic features to probabilistic
              intents while adapting to each individual cat’s household vocabulary via user feedback.
              MeowScope implements that same personalized feedback loop locally in your browser.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0d1117]/80 p-4">
            <h3 className="font-display text-sm font-semibold text-teal-300">
              2. Ntalampiras et al. (2019) — Automatic Classification of Cat Vocalizations
            </h3>
            <p className="mt-1 text-slate-300">
              In their CatMeows benchmark study (waiting for food, isolation, and brushing contexts),
              Stavros Ntalampiras and colleagues at the University of Milan showed that
              Mel-Frequency Cepstral Coefficients (MFCCs) combined with temporal modulation features
              capture context-specific timbre and vocal tract dynamics in domestic cats.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0d1117]/80 p-4">
            <h3 className="font-display text-sm font-semibold text-amber-300">
              3. Susanne Schötz (Lund University — Meowsic Project)
            </h3>
            <p className="mt-1 text-slate-300">
              Dr. Susanne Schötz’s phonetic studies on human–cat communication revealed how cats
              shape their fundamental frequency (<em>F₀</em> melody), duration, and harmonicity
              according to Biological Codes:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-400">
              <li>
                <strong className="text-slate-200">Rising / short / melodic calls</strong> (trills,
                high mews) signal friendly greeting, play, or positive requests.
              </li>
              <li>
                <strong className="text-slate-200">Falling / prolonged calls</strong> (long meows,
                yowls) convey isolation, complaint, or higher negative urgency.
              </li>
              <li>
                <strong className="text-slate-200">Low rough growls &amp; broadband hisses</strong>{' '}
                signal irritation, defensive fear, or territorial boundaries.
              </li>
            </ul>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-teal-500/25 bg-teal-500/5 p-3.5">
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" />
            <div>
              <strong className="text-teal-200">100% Client-Side Signal Processing:</strong> All
              YIN pitch tracking, FFT spectrograms, 26 Hz purr modulation, and 13-band MFCC
              extraction run directly in your browser — your recordings are never uploaded to third
              parties.
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <strong className="text-amber-200">Probabilistic &amp; Veterinary Note:</strong> Cat
              vocalizations are probabilistic and context-dependent. Always pair acoustic cues with
              ears, tail, and posture. Sudden, persistent crying or pain vocalizations warrant a
              checkup with a licensed veterinarian.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
