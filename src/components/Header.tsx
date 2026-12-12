import { BookOpen, Cat, History, Plus, Sparkles } from 'lucide-react';
import type { CatProfile } from '../audio/types';

interface HeaderProps {
  profiles: CatProfile[];
  activeProfile: CatProfile;
  onSelectProfile: (id: string) => void;
  onOpenProfileModal: () => void;
  onOpenResearch: () => void;
  historyCount: number;
  showHistory: boolean;
  onToggleHistory: () => void;
}

export function Header({
  profiles,
  activeProfile,
  onSelectProfile,
  onOpenProfileModal,
  onOpenResearch,
  historyCount,
  showHistory,
  onToggleHistory,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0d1117]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-gradient-to-br from-amber-500/20 to-teal-500/10 shadow-inner">
            <svg
              viewBox="0 0 64 64"
              className="h-7 w-7"
              aria-hidden="true"
            >
              <path
                d="M14 24 L20 10 L29 19 Q32 18 35 19 L44 10 L50 24 Q53 33 49 43 Q43 52 32 52 Q21 52 15 43 Q11 33 14 24 Z"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              <path
                d="M21 36 L25 36 L28 28 L32 43 L36 31 L39 36 L43 36"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-lg font-bold tracking-tight text-slate-100 sm:text-xl">
                MeowScope
              </h1>
              <span className="hidden rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-teal-300 sm:inline-block">
                Bioacoustic DSP
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Cat Meow Temperament &amp; Meaning Analyzer
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Cat Profile Selector */}
          <div className="flex items-center rounded-lg border border-slate-700/70 bg-[#141b24] p-1">
            <Cat className="ml-2 mr-1.5 h-4 w-4 text-amber-400" />
            <select
              aria-label="Active cat profile"
              value={activeProfile.id}
              onChange={(e) => onSelectProfile(e.target.value)}
              className="bg-transparent pr-2 text-xs font-medium text-slate-200 focus:outline-none sm:text-sm"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#141b24] text-slate-100">
                  {p.name}
                  {p.prototypes.length > 0 ? ` (${p.prototypes.length} taught)` : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onOpenProfileModal}
              title="Manage cat profiles & personalized calibration"
              className="ml-1 flex items-center gap-1 rounded-md bg-slate-800/90 px-2 py-1 text-xs font-medium text-amber-300 transition hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Profiles</span>
            </button>
          </div>

          {/* History Toggle */}
          <button
            type="button"
            onClick={onToggleHistory}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition sm:text-sm ${
              showHistory
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                : 'border-slate-700/70 bg-[#141b24] text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            <History className="h-4 w-4" />
            <span className="hidden sm:inline">Log</span>
            <span className="rounded-full bg-slate-800 px-1.5 py-0.5 font-mono-tech text-[11px] text-slate-300">
              {historyCount}
            </span>
          </button>

          {/* Research Modal Button */}
          <button
            type="button"
            onClick={onOpenResearch}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#141b24] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-teal-500/40 hover:text-teal-200 sm:text-sm"
          >
            <BookOpen className="h-4 w-4 text-teal-400" />
            <span className="hidden md:inline">Science &amp; Paper</span>
            <Sparkles className="h-3 w-3 text-amber-400 md:hidden" />
          </button>
        </div>
      </div>
    </header>
  );
}
