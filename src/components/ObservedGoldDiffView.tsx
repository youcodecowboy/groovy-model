'use client';

import { useState, useCallback, useMemo } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { SlotDiffTable, SlotDiffSummary } from './SlotDiffTable';
import { computeSemanticDiff } from '@/lib/diff';
import type { ObservedData, GoldData, SemanticDiff } from '@/lib/diff/types';
import type { Id } from '../../convex/_generated/dataModel';

type ViewMode = 'side-by-side' | 'unified' | 'slots';

interface ObservedGoldDiffViewProps {
  entryId: Id<'datasetEntries'>;
  observed?: ObservedData;
  gold?: GoldData;
  diff?: SemanticDiff;
  onGoldEdit?: () => void;
}

/**
 * View for comparing observed vs gold data with diff visualization
 */
export function ObservedGoldDiffView({
  entryId,
  observed,
  gold,
  diff: existingDiff,
  onGoldEdit,
}: ObservedGoldDiffViewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('slots');
  const [isApproving, setIsApproving] = useState(false);

  const approveObservedAsGold = useMutation(api.datasetEntries.approveObservedAsGold);
  const storeDiff = useMutation(api.datasetEntries.storeDiff);

  // Compute diff if not provided
  const diff = useMemo(() => {
    if (existingDiff) return existingDiff;
    if (!observed || !gold) return null;
    return computeSemanticDiff({ observed, gold });
  }, [existingDiff, observed, gold]);

  // Handle approving observed as gold
  const handleApproveAsGold = useCallback(async () => {
    if (!observed) return;

    setIsApproving(true);
    try {
      await approveObservedAsGold({ id: entryId });
    } catch (error) {
      console.error('Failed to approve as gold:', error);
    } finally {
      setIsApproving(false);
    }
  }, [approveObservedAsGold, entryId, observed]);

  // Handle computing and storing diff
  const handleComputeDiff = useCallback(async () => {
    if (!observed || !gold) return;

    const computedDiff = computeSemanticDiff({ observed, gold });
    await storeDiff({ id: entryId, diff: computedDiff });
  }, [observed, gold, entryId, storeDiff]);

  // Score color
  const getScoreColor = (score: number) => {
    if (score >= 0.9) return 'text-green-400';
    if (score >= 0.7) return 'text-blue-400';
    if (score >= 0.5) return 'text-yellow-400';
    return 'text-red-400';
  };

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800">
      {/* Header */}
      <div className="p-4 border-b border-zinc-800">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Observed vs Gold Comparison
            </h3>
            {diff && (
              <div className="flex items-center gap-4 mt-1">
                <span className={`text-lg font-bold ${getScoreColor(diff.overallScore)}`}>
                  {(diff.overallScore * 100).toFixed(0)}%
                </span>
                <span className="text-xs text-zinc-400">{diff.summary}</span>
              </div>
            )}
          </div>

          {/* View Mode Tabs */}
          <div className="flex gap-1">
            {(['slots', 'side-by-side', 'unified'] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1 text-xs rounded transition-colors ${
                  viewMode === mode
                    ? 'bg-blue-600 text-white'
                    : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                }`}
              >
                {mode === 'side-by-side' ? 'Side by Side' : mode.charAt(0).toUpperCase() + mode.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {!observed && !gold && (
          <div className="text-center py-8 text-zinc-500">
            No observed or gold data available
          </div>
        )}

        {viewMode === 'slots' && diff && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-medium text-zinc-400 uppercase">Slot Differences</h4>
                <SlotDiffSummary diffs={diff.slotDiffs} />
              </div>
              <SlotDiffTable diffs={diff.slotDiffs} />
            </div>

            {diff.questionDiffs.length > 0 && (
              <div>
                <h4 className="text-xs font-medium text-zinc-400 uppercase mb-2">
                  Question Differences ({diff.questionDiffs.length})
                </h4>
                <div className="space-y-2">
                  {diff.questionDiffs.map((qd) => (
                    <div
                      key={qd.questionId}
                      className="p-2 bg-zinc-800/50 rounded text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-zinc-500">Slot: {qd.slot}</span>
                        <MatchBadge match={qd.match} />
                      </div>
                      {qd.observedQuestion && (
                        <div className="mt-1">
                          <span className="text-zinc-500">Obs: </span>
                          <span className="text-zinc-300">{qd.observedQuestion}</span>
                        </div>
                      )}
                      {qd.goldQuestion && (
                        <div className="mt-1">
                          <span className="text-zinc-500">Gold: </span>
                          <span className="text-amber-300">{qd.goldQuestion}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {diff.planStepDiffs.length > 0 && (
              <div>
                <h4 className="text-xs font-medium text-zinc-400 uppercase mb-2">
                  Plan Step Differences ({diff.planStepDiffs.length})
                </h4>
                <div className="space-y-2">
                  {diff.planStepDiffs.map((pd) => (
                    <div
                      key={pd.stepIndex}
                      className="p-2 bg-zinc-800/50 rounded text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-zinc-500">Step {pd.stepIndex + 1}</span>
                        <MatchBadge match={pd.match} />
                      </div>
                      {pd.observedStep && (
                        <div className="mt-1 font-mono text-blue-400">
                          {pd.observedStep.toolName}
                        </div>
                      )}
                      {pd.goldStep && (
                        <div className="mt-1 font-mono text-amber-400">
                          → {pd.goldStep.toolName}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {viewMode === 'side-by-side' && (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h4 className="text-xs font-medium text-zinc-400 uppercase mb-2">Observed</h4>
              <pre className="p-3 bg-zinc-800 rounded text-xs overflow-auto max-h-96">
                {JSON.stringify(observed, null, 2)}
              </pre>
            </div>
            <div>
              <h4 className="text-xs font-medium text-amber-400 uppercase mb-2">Gold</h4>
              <pre className="p-3 bg-zinc-800 rounded text-xs overflow-auto max-h-96">
                {JSON.stringify(gold, null, 2)}
              </pre>
            </div>
          </div>
        )}

        {viewMode === 'unified' && diff && (
          <div>
            <h4 className="text-xs font-medium text-zinc-400 uppercase mb-2">Diff Summary</h4>
            <pre className="p-3 bg-zinc-800 rounded text-xs overflow-auto max-h-96">
              {JSON.stringify(diff, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="p-4 border-t border-zinc-800 flex items-center gap-3">
        {observed && !gold && (
          <button
            onClick={handleApproveAsGold}
            disabled={isApproving}
            className="px-4 py-2 bg-green-600 text-white rounded text-sm hover:bg-green-700 disabled:opacity-50"
          >
            {isApproving ? 'Approving...' : 'Approve Observed as Gold'}
          </button>
        )}

        {observed && gold && !existingDiff && (
          <button
            onClick={handleComputeDiff}
            className="px-4 py-2 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
          >
            Compute Diff
          </button>
        )}

        {gold && onGoldEdit && (
          <button
            onClick={onGoldEdit}
            className="px-4 py-2 bg-zinc-700 text-white rounded text-sm hover:bg-zinc-600"
          >
            Edit Gold
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Simple match badge for inline use
 */
function MatchBadge({ match }: { match: string }) {
  const styles: Record<string, string> = {
    exact: 'bg-green-900/50 text-green-300',
    semantic: 'bg-blue-900/50 text-blue-300',
    partial: 'bg-yellow-900/50 text-yellow-300',
    missing: 'bg-red-900/50 text-red-300',
    extra: 'bg-orange-900/50 text-orange-300',
  };

  return (
    <span className={`px-1.5 py-0.5 rounded text-xs ${styles[match] || 'bg-zinc-700'}`}>
      {match}
    </span>
  );
}

export default ObservedGoldDiffView;
