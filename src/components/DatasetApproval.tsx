'use client';

import { useState, useCallback } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';

export type ApprovalStatus = 'pending' | 'approved_for_dataset' | 'rejected' | 'needs_review';

export interface DatasetApprovalProps {
  testRunId: Id<'testRuns'>;
  currentStatus?: ApprovalStatus;
  currentNote?: string;
  onStatusChange?: (status: ApprovalStatus) => void;
  showCreateEntry?: boolean;
}

const STATUS_STYLES: Record<ApprovalStatus, { bg: string; text: string; label: string }> = {
  pending: { bg: 'bg-zinc-100 dark:bg-zinc-800', text: 'text-zinc-500', label: 'Pending' },
  approved_for_dataset: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-600', label: 'Approved' },
  rejected: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-600', label: 'Rejected' },
  needs_review: { bg: 'bg-yellow-100 dark:bg-yellow-900/30', text: 'text-yellow-600', label: 'Needs Review' },
};

export function DatasetApproval({
  testRunId,
  currentStatus = 'pending',
  currentNote,
  onStatusChange,
  showCreateEntry = true,
}: DatasetApprovalProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [note, setNote] = useState(currentNote || '');
  const [isSaving, setIsSaving] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<string>('');
  const [isCreatingEntry, setIsCreatingEntry] = useState(false);

  const updateApprovalStatus = useMutation(api.testRuns.updateApprovalStatus);
  const createDatasetEntry = useMutation(api.datasetEntries.createFromTestRun);

  const handleStatusChange = useCallback(async (status: ApprovalStatus) => {
    setIsSaving(true);
    try {
      await updateApprovalStatus({
        id: testRunId,
        approvalStatus: status,
        approvalNote: note.trim() || undefined,
        approvedBy: 'user', // In a real app, get from auth
      });
      onStatusChange?.(status);
    } catch (error) {
      console.error('Failed to update approval status:', error);
    } finally {
      setIsSaving(false);
    }
  }, [testRunId, note, updateApprovalStatus, onStatusChange]);

  const handleCreateDatasetEntry = useCallback(async () => {
    setIsCreatingEntry(true);
    try {
      await createDatasetEntry({
        sourceRunId: testRunId,
        tags: tags.length > 0 ? tags : undefined,
        difficulty: difficulty || undefined,
      });
      alert('Dataset entry created successfully!');
    } catch (error) {
      console.error('Failed to create dataset entry:', error);
      alert('Failed to create dataset entry: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsCreatingEntry(false);
    }
  }, [testRunId, tags, difficulty, createDatasetEntry]);

  const handleAddTag = useCallback((tag: string) => {
    if (tag && !tags.includes(tag)) {
      setTags([...tags, tag]);
    }
  }, [tags]);

  const handleRemoveTag = useCallback((tag: string) => {
    setTags(tags.filter((t) => t !== tag));
  }, [tags]);

  const statusStyle = STATUS_STYLES[currentStatus];

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800 overflow-hidden">
      {/* Header */}
      <div
        className="flex items-center justify-between p-4 cursor-pointer hover:bg-zinc-800/50"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3">
          <span className="text-lg">📊</span>
          <div>
            <h3 className="font-semibold text-zinc-100">Dataset Curation</h3>
            <p className="text-xs text-zinc-400">
              Approve this run for the training dataset
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className={`px-2 py-1 text-xs rounded ${statusStyle.bg} ${statusStyle.text}`}>
            {statusStyle.label}
          </span>
          <span className="text-zinc-400">{isExpanded ? '▼' : '▶'}</span>
        </div>
      </div>

      {/* Expanded content */}
      {isExpanded && (
        <div className="border-t border-zinc-800 p-4 space-y-4">
          {/* Approval buttons */}
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-2">
              Approval Status
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => handleStatusChange('approved_for_dataset')}
                disabled={isSaving}
                className={`
                  px-3 py-1.5 text-sm rounded border transition-all
                  ${currentStatus === 'approved_for_dataset'
                    ? 'bg-green-600 border-green-600 text-white'
                    : 'border-green-600 text-green-500 hover:bg-green-600/20'
                  }
                  disabled:opacity-50
                `}
              >
                ✓ Approve
              </button>
              <button
                onClick={() => handleStatusChange('needs_review')}
                disabled={isSaving}
                className={`
                  px-3 py-1.5 text-sm rounded border transition-all
                  ${currentStatus === 'needs_review'
                    ? 'bg-yellow-600 border-yellow-600 text-white'
                    : 'border-yellow-600 text-yellow-500 hover:bg-yellow-600/20'
                  }
                  disabled:opacity-50
                `}
              >
                ? Review
              </button>
              <button
                onClick={() => handleStatusChange('rejected')}
                disabled={isSaving}
                className={`
                  px-3 py-1.5 text-sm rounded border transition-all
                  ${currentStatus === 'rejected'
                    ? 'bg-red-600 border-red-600 text-white'
                    : 'border-red-600 text-red-500 hover:bg-red-600/20'
                  }
                  disabled:opacity-50
                `}
              >
                ✗ Reject
              </button>
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-2">
              Note
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add a note about this approval decision..."
              className="w-full px-3 py-2 text-sm rounded border border-zinc-700 bg-zinc-800 text-zinc-200 placeholder-zinc-500"
            />
          </div>

          {/* Create dataset entry section */}
          {showCreateEntry && currentStatus === 'approved_for_dataset' && (
            <div className="border-t border-zinc-700 pt-4 mt-4">
              <h4 className="text-sm font-medium text-zinc-300 mb-3">
                Create Dataset Entry
              </h4>

              {/* Tags */}
              <div className="mb-3">
                <label className="block text-xs font-medium text-zinc-400 mb-2">
                  Tags
                </label>
                <div className="flex flex-wrap gap-1 mb-2">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded bg-blue-900/30 text-blue-400"
                    >
                      {tag}
                      <button
                        onClick={() => handleRemoveTag(tag)}
                        className="hover:text-blue-300"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Add tag (press Enter)"
                  className="w-full px-3 py-1.5 text-sm rounded border border-zinc-700 bg-zinc-800 text-zinc-200 placeholder-zinc-500"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleAddTag((e.target as HTMLInputElement).value.trim());
                      (e.target as HTMLInputElement).value = '';
                    }
                  }}
                />
              </div>

              {/* Difficulty */}
              <div className="mb-3">
                <label className="block text-xs font-medium text-zinc-400 mb-2">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm rounded border border-zinc-700 bg-zinc-800 text-zinc-200"
                >
                  <option value="">Select difficulty...</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>

              {/* Create button */}
              <button
                onClick={handleCreateDatasetEntry}
                disabled={isCreatingEntry}
                className="w-full px-4 py-2 text-sm font-medium rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {isCreatingEntry ? 'Creating...' : 'Create Dataset Entry'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Compact badge for display in lists
export function ApprovalStatusBadge({ status }: { status?: ApprovalStatus }) {
  if (!status || status === 'pending') return null;
  const style = STATUS_STYLES[status];
  return (
    <span className={`px-2 py-0.5 text-xs rounded ${style.bg} ${style.text}`}>
      {style.label}
    </span>
  );
}
