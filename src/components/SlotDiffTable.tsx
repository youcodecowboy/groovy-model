'use client';

import type { SlotDiff, MatchType } from '@/lib/diff/types';

interface SlotDiffTableProps {
  diffs: SlotDiff[];
  showEmpty?: boolean;
}

/**
 * Table showing slot-by-slot comparison between observed and gold
 */
export function SlotDiffTable({ diffs, showEmpty = false }: SlotDiffTableProps) {
  const filteredDiffs = showEmpty
    ? diffs
    : diffs.filter((d) => d.observed !== undefined || d.gold !== undefined);

  if (filteredDiffs.length === 0) {
    return (
      <div className="text-sm text-zinc-500 italic">
        No slot differences to display
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-zinc-700">
            <th className="text-left py-2 px-3 text-zinc-400 font-medium">Slot</th>
            <th className="text-left py-2 px-3 text-zinc-400 font-medium">Observed</th>
            <th className="text-left py-2 px-3 text-zinc-400 font-medium">Gold</th>
            <th className="text-center py-2 px-3 text-zinc-400 font-medium">Match</th>
          </tr>
        </thead>
        <tbody>
          {filteredDiffs.map((diff, idx) => (
            <tr
              key={diff.slot}
              className={`border-b border-zinc-800 ${idx % 2 === 0 ? 'bg-zinc-900/50' : ''}`}
            >
              <td className="py-2 px-3 font-mono text-xs text-zinc-300">
                {diff.slot}
              </td>
              <td className="py-2 px-3">
                <ValueDisplay value={diff.observed} />
              </td>
              <td className="py-2 px-3">
                <ValueDisplay value={diff.gold} />
              </td>
              <td className="py-2 px-3 text-center">
                <MatchBadge match={diff.match} reason={diff.reason} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Display a value in a readable format
 */
function ValueDisplay({ value }: { value: unknown }) {
  if (value === undefined || value === null) {
    return <span className="text-zinc-600 italic">—</span>;
  }

  if (typeof value === 'string') {
    return <span className="text-zinc-200">{value}</span>;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return <span className="text-blue-400">{String(value)}</span>;
  }

  if (Array.isArray(value)) {
    return (
      <span className="text-emerald-400 font-mono text-xs">
        [{value.length} items]
      </span>
    );
  }

  if (typeof value === 'object') {
    return (
      <span className="text-amber-400 font-mono text-xs">
        {'{...}'}
      </span>
    );
  }

  return <span className="text-zinc-400">{String(value)}</span>;
}

/**
 * Badge showing match type with color coding
 */
function MatchBadge({ match, reason }: { match: MatchType; reason?: string }) {
  const styles: Record<MatchType, string> = {
    exact: 'bg-green-900/50 text-green-300 border-green-700',
    semantic: 'bg-blue-900/50 text-blue-300 border-blue-700',
    partial: 'bg-yellow-900/50 text-yellow-300 border-yellow-700',
    missing: 'bg-red-900/50 text-red-300 border-red-700',
    extra: 'bg-orange-900/50 text-orange-300 border-orange-700',
  };

  const labels: Record<MatchType, string> = {
    exact: 'Exact',
    semantic: 'Semantic',
    partial: 'Partial',
    missing: 'Missing',
    extra: 'Extra',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs border ${styles[match]}`}
      title={reason}
    >
      {labels[match]}
    </span>
  );
}

/**
 * Summary stats for slot diffs
 */
export function SlotDiffSummary({ diffs }: { diffs: SlotDiff[] }) {
  const counts = {
    exact: diffs.filter((d) => d.match === 'exact').length,
    semantic: diffs.filter((d) => d.match === 'semantic').length,
    partial: diffs.filter((d) => d.match === 'partial').length,
    missing: diffs.filter((d) => d.match === 'missing').length,
    extra: diffs.filter((d) => d.match === 'extra').length,
  };

  return (
    <div className="flex gap-4 text-xs">
      {counts.exact > 0 && (
        <span className="text-green-400">{counts.exact} exact</span>
      )}
      {counts.semantic > 0 && (
        <span className="text-blue-400">{counts.semantic} semantic</span>
      )}
      {counts.partial > 0 && (
        <span className="text-yellow-400">{counts.partial} partial</span>
      )}
      {counts.missing > 0 && (
        <span className="text-red-400">{counts.missing} missing</span>
      )}
      {counts.extra > 0 && (
        <span className="text-orange-400">{counts.extra} extra</span>
      )}
    </div>
  );
}

export default SlotDiffTable;
