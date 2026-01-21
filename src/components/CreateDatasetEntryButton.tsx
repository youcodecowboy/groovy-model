'use client';

import { useState, useCallback } from 'react';
import { useMutation } from 'convex/react';
import { useRouter } from 'next/navigation';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';

interface CreateDatasetEntryButtonProps {
  testRunId: Id<'testRuns'>;
  testNumber?: number;
  /** If true, shows as a full button. Otherwise inline. */
  variant?: 'button' | 'inline';
  /** Callback after creation */
  onCreated?: (entryId: Id<'datasetEntries'>) => void;
  /** If true, navigates to the new entry after creation */
  navigateAfter?: boolean;
}

/**
 * STEP 3A: Button to create a dataset entry from a test run
 * Calls createWithObserved with full provenance
 */
export function CreateDatasetEntryButton({
  testRunId,
  testNumber,
  variant = 'button',
  onCreated,
  navigateAfter = true,
}: CreateDatasetEntryButtonProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [showDialog, setShowDialog] = useState(false);
  const [tags, setTags] = useState('');
  const [difficulty, setDifficulty] = useState<string>('medium');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();
  const createWithObserved = useMutation(api.datasetEntries.createWithObserved);

  const handleCreate = useCallback(async () => {
    setIsCreating(true);
    setError(null);
    try {
      const entryId = await createWithObserved({
        sourceRunId: testRunId,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        difficulty: difficulty || undefined,
        notes: notes.trim() || undefined,
      });

      setShowDialog(false);
      onCreated?.(entryId);

      if (navigateAfter) {
        router.push(`/dataset/${entryId}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create entry');
    } finally {
      setIsCreating(false);
    }
  }, [testRunId, tags, difficulty, notes, createWithObserved, onCreated, navigateAfter, router]);

  const handleQuickCreate = useCallback(async () => {
    setIsCreating(true);
    setError(null);
    try {
      const entryId = await createWithObserved({
        sourceRunId: testRunId,
      });

      onCreated?.(entryId);

      if (navigateAfter) {
        router.push(`/dataset/${entryId}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create entry');
    } finally {
      setIsCreating(false);
    }
  }, [testRunId, createWithObserved, onCreated, navigateAfter, router]);

  if (variant === 'inline') {
    return (
      <button
        onClick={handleQuickCreate}
        disabled={isCreating}
        className="text-xs text-blue-400 hover:text-blue-300 disabled:opacity-50"
      >
        {isCreating ? 'Creating...' : '+ Dataset Entry'}
      </button>
    );
  }

  return (
    <>
      <button
        onClick={() => setShowDialog(true)}
        disabled={isCreating}
        className="px-4 py-2 bg-purple-600 text-white rounded text-sm font-medium hover:bg-purple-700 disabled:opacity-50 flex items-center gap-2"
      >
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
        Create Dataset Entry
      </button>

      {/* Dialog */}
      {showDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-zinc-900 rounded-lg border border-zinc-700 shadow-xl w-full max-w-md mx-4">
            <div className="p-4 border-b border-zinc-800">
              <h3 className="text-lg font-semibold text-zinc-100">
                Create Dataset Entry
              </h3>
              <p className="text-xs text-zinc-500 mt-1">
                From Test Run #{testNumber || '?'}
              </p>
            </div>

            <div className="p-4 space-y-4">
              {error && (
                <div className="p-3 bg-red-900/20 border border-red-800 rounded text-sm text-red-400">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="task, fashion, complex..."
                  className="w-full px-3 py-2 bg-zinc-800 rounded text-sm text-zinc-200 border border-zinc-700 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-800 rounded text-sm text-zinc-200 border border-zinc-700 focus:border-blue-600 focus:outline-none"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  Notes (optional)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any notes about this entry..."
                  rows={2}
                  className="w-full px-3 py-2 bg-zinc-800 rounded text-sm text-zinc-200 border border-zinc-700 focus:border-blue-600 focus:outline-none resize-none"
                />
              </div>

              <div className="p-3 bg-zinc-800/50 rounded text-xs text-zinc-400">
                <strong className="text-zinc-300">What will be captured:</strong>
                <ul className="mt-1 space-y-1 list-disc list-inside">
                  <li>All observed outputs (slots, questions, plan, etc.)</li>
                  <li>Stage flags from this run</li>
                  <li>Provenance (model versions, tokens, timestamps)</li>
                  <li>Toolset used</li>
                </ul>
              </div>
            </div>

            <div className="p-4 border-t border-zinc-800 flex justify-end gap-3">
              <button
                onClick={() => setShowDialog(false)}
                className="px-4 py-2 bg-zinc-700 text-white rounded text-sm hover:bg-zinc-600"
              >
                Cancel
              </button>
              <button
                onClick={handleCreate}
                disabled={isCreating}
                className="px-4 py-2 bg-purple-600 text-white rounded text-sm font-medium hover:bg-purple-700 disabled:opacity-50"
              >
                {isCreating ? 'Creating...' : 'Create Entry'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Compact version showing existing dataset entries for a run
 */
export function DatasetEntriesForRun({
  entries,
}: {
  entries: Array<{ _id: Id<'datasetEntries'>; status: string; qualityScore?: number }>;
}) {
  const router = useRouter();

  if (entries.length === 0) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-zinc-500">Dataset:</span>
      {entries.map((entry) => (
        <button
          key={entry._id}
          onClick={() => router.push(`/dataset/${entry._id}`)}
          className={`px-2 py-0.5 text-[10px] rounded ${
            entry.status === 'curated'
              ? 'bg-green-900/30 text-green-400'
              : 'bg-zinc-800 text-zinc-400'
          }`}
          title={`Status: ${entry.status}, Score: ${entry.qualityScore ?? 'N/A'}`}
        >
          {entry.status === 'curated' ? '✓' : '○'}
          {entry.qualityScore !== undefined && ` ${Math.round(entry.qualityScore * 100)}%`}
        </button>
      ))}
    </div>
  );
}

export default CreateDatasetEntryButton;
