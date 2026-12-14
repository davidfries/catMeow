import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { HistoryEntry } from '../audio/types';

interface HistoryPanelProps {
  entries: HistoryEntry[];
  activeCatId: string;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryPanel({
  entries,
  activeCatId,
  onDeleteEntry,
  onClearAll,
}: HistoryPanelProps) {
  const [scope, setScope] = useState<'active' | 'all'>('all');
  const activeCount = entries.filter((e) => e.catId === activeCatId).length;
  const shown =
    scope === 'active' ? entries.filter((e) => e.catId === activeCatId) : entries;

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-[#141b24]/95 p-5 shadow-xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-100">
            Vocalization Log
          </h2>
          <p className="text-xs text-slate-400">
            Recent meow analyses saved locally in your browser
          </p>
        </div>
        <div className="flex items-center gap-2">
          {entries.length > 0 && (
            <div className="flex rounded-lg border border-slate-700/80 bg-[#0d1117] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`rounded-md px-2 py-0.5 font-medium transition ${
                  scope === 'all'
                    ? 'bg-slate-800 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All ({entries.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('active')}
                className={`rounded-md px-2 py-0.5 font-medium transition ${
                  scope === 'active'
                    ? 'bg-slate-800 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Active Cat ({activeCount})
              </button>
            </div>
          )}
          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-300 transition hover:border-rose-500/40 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-slate-800 bg-[#0d1117]/70 p-4 text-center text-xs text-slate-400">
          {entries.length > 0 && scope === 'active'
            ? 'No vocalizations logged for the active cat yet. Switch to All to see other profiles.'
            : 'No vocalizations logged yet. Record a meow or run a synthesized sample above.'}
        </p>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {shown.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0d1117]/80 px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-100">
                    {item.primaryIntentLabel}
                  </span>
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                    {item.vocalizationLabel}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                    {item.catName}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-slate-400">
                  {item.sourceLabel} · {item.archetype} ·{' '}
                  {item.f0MedianHz > 0 ? `${item.f0MedianHz} Hz` : 'Unvoiced'} ·{' '}
                  {item.durationSec.toFixed(2)}s
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-mono-tech text-xs font-semibold text-teal-300">
                    {item.confidence.toFixed(0)}%
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {new Date(item.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteEntry(item.id)}
                  aria-label="Delete log entry"
                  className="rounded p-1 text-slate-500 transition hover:bg-slate-800 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
