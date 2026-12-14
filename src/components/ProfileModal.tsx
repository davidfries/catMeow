import { useEffect, useState } from 'react';
import { Cat, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { INTENT_CATALOG } from '../audio/classifier';
import type { CatProfile, IntentId } from '../audio/types';

interface ProfileModalProps {
  profiles: CatProfile[];
  activeProfileId: string;
  onClose: () => void;
  onSelectProfile: (id: string) => void;
  onAddProfile: (name: string, breed?: string, notes?: string) => void;
  onDeleteProfile: (id: string) => void;
  onResetCalibration: (id: string) => void;
}

export function ProfileModal({
  profiles,
  activeProfileId,
  onClose,
  onSelectProfile,
  onAddProfile,
  onDeleteProfile,
  onResetCalibration,
}: ProfileModalProps) {
  const [name, setName] = useState('');
  const [breed, setBreed] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddProfile(name, breed, notes);
    setName('');
    setBreed('');
    setNotes('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cat Profiles and Personalized Vocabulary"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#141b24] p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Cat className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-lg font-bold text-white">
              Cat Profiles &amp; Personalized Vocabulary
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

        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          Every cat develops a unique household vocabulary. Use “Spot on” or “Actually meant this”
          on any analyzed clip to teach that cat’s MFCC &amp; pitch fingerprint.
        </p>

        {/* Existing Profiles */}
        <div className="mt-4 space-y-2.5">
          {profiles.map((profile) => {
            const isActive = profile.id === activeProfileId;
            const counts = profile.prototypes.reduce<Partial<Record<IntentId, number>>>(
              (acc, p) => {
                acc[p.intentId] = (acc[p.intentId] ?? 0) + 1;
                return acc;
              },
              {}
            );

            return (
              <div
                key={profile.id}
                className={`rounded-xl border p-3.5 transition ${
                  isActive
                    ? 'border-amber-500/50 bg-amber-500/10'
                    : 'border-slate-800 bg-[#0d1117]/80'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectProfile(profile.id)}
                        className="font-display text-sm font-semibold text-white hover:text-amber-300"
                      >
                        {profile.name}
                      </button>
                      {isActive && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          Active
                        </span>
                      )}
                      {profile.breed && (
                        <span className="text-xs text-slate-400">· {profile.breed}</span>
                      )}
                    </div>
                    {profile.notes && (
                      <p className="mt-0.5 text-xs text-slate-400">{profile.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectProfile(profile.id)}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:border-amber-400"
                      >
                        Select
                      </button>
                    )}
                    {profile.prototypes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onResetCalibration(profile.id)}
                        title="Clear taught samples"
                        className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-300 hover:border-amber-500/40"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset ({profile.prototypes.length})
                      </button>
                    )}
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProfile(profile.id)}
                        title="Delete profile"
                        className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {profile.prototypes.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {(Object.entries(counts) as [IntentId, number][]).map(([id, n]) => (
                      <span
                        key={id}
                        className="rounded-md border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[11px] text-teal-200"
                      >
                        {INTENT_CATALOG[id]?.label ?? id}: {n}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add Profile Form */}
        <form
          onSubmit={handleSubmit}
          className="mt-5 space-y-3 rounded-xl border border-slate-800 bg-[#0d1117]/80 p-4"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Add Another Cat
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Cat name (e.g. Mochi)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#141b24] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Breed / age (optional)"
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#141b24] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <input
            type="text"
            placeholder="Personality notes (optional, e.g. talkative Siamese)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-[#141b24] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            Create Cat Profile
          </button>
        </form>
      </div>
    </div>
  );
}
