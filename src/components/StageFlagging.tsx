'use client';

import { useState, useCallback } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import {
  REASON_CODES,
  getReasonCodesForStage,
  getReasonLabel,
  type ReasonCode,
  type FlagStatus,
} from '@/lib/eval/reasonCodes';

// Legacy type for backwards compat
export type FlagValue = 'good' | 'bad' | 'neutral';

export interface StageFlag {
  flag: FlagValue;
  annotation?: string;
  // STEP 3A: Enhanced fields
  status?: FlagStatus;
  reasons?: ReasonCode[];
  notes?: string;
  flaggedAt?: string;
  flaggedBy?: string;
}

export interface StageFlaggingProps {
  testRunId: Id<'testRuns'>;
  stage: string;
  stageName: string;
  currentFlag?: StageFlag;
  onFlagChange?: (stage: string, flag: StageFlag | null) => void;
  /** If true, shows the enhanced reason codes UI (STEP 3A) */
  showReasonCodes?: boolean;
}

const FLAG_STYLES: Record<FlagValue | 'warn', { bg: string; border: string; text: string; icon: string }> = {
  good: { bg: 'bg-green-100 dark:bg-green-900/30', border: 'border-green-500', text: 'text-green-600', icon: '✓' },
  bad: { bg: 'bg-red-100 dark:bg-red-900/30', border: 'border-red-500', text: 'text-red-600', icon: '✗' },
  neutral: { bg: 'bg-yellow-100 dark:bg-yellow-900/30', border: 'border-yellow-500', text: 'text-yellow-600', icon: '~' },
  warn: { bg: 'bg-orange-100 dark:bg-orange-900/30', border: 'border-orange-500', text: 'text-orange-600', icon: '⚠' },
};

export function StageFlagging({ testRunId, stage, stageName, currentFlag, onFlagChange, showReasonCodes = true }: StageFlaggingProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [annotation, setAnnotation] = useState(currentFlag?.annotation || currentFlag?.notes || '');
  const [selectedReasons, setSelectedReasons] = useState<ReasonCode[]>(currentFlag?.reasons || []);
  const [showReasonDropdown, setShowReasonDropdown] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const updateStageFlag = useMutation(api.testRuns.updateStageFlag);
  const clearStageFlag = useMutation(api.testRuns.clearStageFlag);

  // Get applicable reason codes for this stage
  const applicableReasons = getReasonCodesForStage(stage);

  const handleFlagClick = useCallback(async (flag: FlagValue | 'warn') => {
    // For bad/warn flags, show reason code selector first
    if (showReasonCodes && (flag === 'bad' || flag === 'warn')) {
      setShowReasonDropdown(true);
      // Don't save yet - wait for reason codes
      return;
    }

    setIsSaving(true);
    try {
      await updateStageFlag({
        id: testRunId,
        stage,
        flag,
        status: flag,
        reasons: selectedReasons,
        notes: annotation.trim() || undefined,
        annotation: annotation.trim() || undefined,
      });
      onFlagChange?.(stage, {
        flag: flag as FlagValue,
        status: flag as FlagStatus,
        reasons: selectedReasons,
        notes: annotation.trim() || undefined,
        annotation: annotation.trim() || undefined,
      });
    } catch (error) {
      console.error('Failed to update flag:', error);
    } finally {
      setIsSaving(false);
    }
  }, [testRunId, stage, annotation, selectedReasons, updateStageFlag, onFlagChange, showReasonCodes]);

  const handleSaveWithReasons = useCallback(async (flag: 'bad' | 'warn') => {
    setIsSaving(true);
    try {
      await updateStageFlag({
        id: testRunId,
        stage,
        flag,
        status: flag,
        reasons: selectedReasons,
        notes: annotation.trim() || undefined,
        annotation: annotation.trim() || undefined,
      });
      onFlagChange?.(stage, {
        flag: flag as FlagValue,
        status: flag as FlagStatus,
        reasons: selectedReasons,
        notes: annotation.trim() || undefined,
        annotation: annotation.trim() || undefined,
      });
      setShowReasonDropdown(false);
    } catch (error) {
      console.error('Failed to update flag:', error);
    } finally {
      setIsSaving(false);
    }
  }, [testRunId, stage, annotation, selectedReasons, updateStageFlag, onFlagChange]);

  const handleClearFlag = useCallback(async () => {
    setIsSaving(true);
    try {
      await clearStageFlag({ id: testRunId, stage });
      setAnnotation('');
      setSelectedReasons([]);
      setShowReasonDropdown(false);
      onFlagChange?.(stage, null);
    } catch (error) {
      console.error('Failed to clear flag:', error);
    } finally {
      setIsSaving(false);
    }
  }, [testRunId, stage, clearStageFlag, onFlagChange]);

  const handleSaveAnnotation = useCallback(async () => {
    if (!currentFlag) return;
    setIsSaving(true);
    try {
      await updateStageFlag({
        id: testRunId,
        stage,
        flag: currentFlag.flag,
        status: currentFlag.status || currentFlag.flag,
        reasons: selectedReasons,
        notes: annotation.trim() || undefined,
        annotation: annotation.trim() || undefined,
      });
      onFlagChange?.(stage, {
        ...currentFlag,
        reasons: selectedReasons,
        notes: annotation.trim() || undefined,
        annotation: annotation.trim() || undefined,
      });
      setIsEditing(false);
    } catch (error) {
      console.error('Failed to save annotation:', error);
    } finally {
      setIsSaving(false);
    }
  }, [testRunId, stage, currentFlag, annotation, selectedReasons, updateStageFlag, onFlagChange]);

  const toggleReason = useCallback((reason: ReasonCode) => {
    setSelectedReasons((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]
    );
  }, []);

  const currentStatus = currentFlag?.status || currentFlag?.flag;

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        {/* Flag buttons - now includes warn */}
        <div className="flex items-center gap-1">
          {(['good', 'bad', 'warn', 'neutral'] as const).map((flag) => {
            const style = FLAG_STYLES[flag];
            const isActive = currentStatus === flag;
            return (
              <button
                key={flag}
                onClick={() => handleFlagClick(flag)}
                disabled={isSaving}
                className={`
                  px-2 py-1 text-xs rounded border transition-all
                  ${isActive ? `${style.bg} ${style.border} ${style.text}` : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-600 text-zinc-500'}
                  hover:opacity-80 disabled:opacity-50
                `}
                title={`Mark ${stageName} as ${flag}`}
              >
                {style.icon}
              </button>
            );
          })}
          {currentFlag && (
            <button
              onClick={handleClearFlag}
              disabled={isSaving}
              className="px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-800 text-zinc-400 hover:text-zinc-600 disabled:opacity-50"
              title="Clear flag"
            >
              ×
            </button>
          )}
        </div>

        {/* Show reason badges if present */}
        {currentFlag?.reasons && currentFlag.reasons.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            {currentFlag.reasons.slice(0, 2).map((reason) => (
              <span
                key={reason}
                className="px-1.5 py-0.5 text-[10px] bg-red-900/30 text-red-400 rounded"
                title={REASON_CODES[reason]?.description}
              >
                {getReasonLabel(reason)}
              </span>
            ))}
            {currentFlag.reasons.length > 2 && (
              <span className="text-[10px] text-zinc-500">+{currentFlag.reasons.length - 2}</span>
            )}
          </div>
        )}

        {/* Annotation */}
        {currentFlag && (
          <div className="flex items-center gap-1">
            {isEditing ? (
              <>
                <input
                  type="text"
                  value={annotation}
                  onChange={(e) => setAnnotation(e.target.value)}
                  placeholder="Add note..."
                  className="px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 w-32"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveAnnotation();
                    if (e.key === 'Escape') setIsEditing(false);
                  }}
                />
                <button
                  onClick={handleSaveAnnotation}
                  disabled={isSaving}
                  className="px-2 py-1 text-xs rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  Save
                </button>
              </>
            ) : (
              <button
                onClick={() => setIsEditing(true)}
                className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                title={currentFlag.annotation || currentFlag.notes || 'Add annotation'}
              >
                {currentFlag.annotation || currentFlag.notes ? (
                  <span className="italic max-w-[100px] truncate inline-block align-bottom">
                    &quot;{currentFlag.annotation || currentFlag.notes}&quot;
                  </span>
                ) : (
                  '+ note'
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* STEP 3A: Reason code dropdown for bad/warn flags */}
      {showReasonDropdown && (
        <div className="absolute top-full left-0 mt-1 z-50 w-72 p-3 bg-zinc-900 border border-zinc-700 rounded-lg shadow-xl">
          <div className="text-xs font-medium text-zinc-300 mb-2">Select reason(s) for flagging:</div>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {applicableReasons.map((reason) => (
              <label
                key={reason}
                className="flex items-start gap-2 p-1.5 rounded hover:bg-zinc-800 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedReasons.includes(reason)}
                  onChange={() => toggleReason(reason)}
                  className="mt-0.5"
                />
                <div>
                  <div className="text-xs text-zinc-200">{getReasonLabel(reason)}</div>
                  <div className="text-[10px] text-zinc-500">{REASON_CODES[reason]?.description}</div>
                </div>
              </label>
            ))}
          </div>
          <div className="mt-2 pt-2 border-t border-zinc-700">
            <input
              type="text"
              value={annotation}
              onChange={(e) => setAnnotation(e.target.value)}
              placeholder="Optional notes..."
              className="w-full px-2 py-1 text-xs rounded border border-zinc-700 bg-zinc-800 text-zinc-300 mb-2"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowReasonDropdown(false)}
                className="px-2 py-1 text-xs rounded bg-zinc-700 text-zinc-300 hover:bg-zinc-600"
              >
                Cancel
              </button>
              <button
                onClick={() => handleSaveWithReasons('bad')}
                disabled={isSaving}
                className="px-2 py-1 text-xs rounded bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
              >
                Mark Bad
              </button>
              <button
                onClick={() => handleSaveWithReasons('warn')}
                disabled={isSaving}
                className="px-2 py-1 text-xs rounded bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-50"
              >
                Mark Warn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Compact version for inline use in StageCard
export function StageFlagBadge({ flag }: { flag?: StageFlag }) {
  if (!flag) return null;
  const status = flag.status || flag.flag;
  const style = FLAG_STYLES[status as keyof typeof FLAG_STYLES] || FLAG_STYLES.neutral;
  const note = flag.notes || flag.annotation;

  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-xs rounded ${style.bg} ${style.text}`}>
      {style.icon}
      {/* STEP 3A: Show reason count if present */}
      {flag.reasons && flag.reasons.length > 0 && (
        <span className="text-[10px] opacity-75" title={flag.reasons.map(getReasonLabel).join(', ')}>
          ({flag.reasons.length})
        </span>
      )}
      {note && (
        <span className="max-w-[60px] truncate" title={note}>
          {note}
        </span>
      )}
    </span>
  );
}

// STEP 3A: Expanded badge showing all reason codes
export function StageFlagBadgeExpanded({ flag, stage }: { flag?: StageFlag; stage?: string }) {
  if (!flag) return null;
  const status = flag.status || flag.flag;
  const style = FLAG_STYLES[status as keyof typeof FLAG_STYLES] || FLAG_STYLES.neutral;
  const note = flag.notes || flag.annotation;

  return (
    <div className={`rounded p-2 ${style.bg}`}>
      <div className="flex items-center gap-2 mb-1">
        <span className={`font-medium ${style.text}`}>
          {style.icon} {status.charAt(0).toUpperCase() + status.slice(1)}
        </span>
        {stage && <span className="text-xs text-zinc-500">({stage})</span>}
        {flag.flaggedAt && (
          <span className="text-[10px] text-zinc-500">
            {new Date(flag.flaggedAt).toLocaleDateString()}
          </span>
        )}
      </div>
      {flag.reasons && flag.reasons.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-1">
          {flag.reasons.map((reason) => (
            <span
              key={reason}
              className="px-1.5 py-0.5 text-[10px] bg-zinc-800/50 text-zinc-300 rounded"
              title={REASON_CODES[reason]?.description}
            >
              {getReasonLabel(reason)}
            </span>
          ))}
        </div>
      )}
      {note && <div className="text-xs text-zinc-400 italic">&quot;{note}&quot;</div>}
    </div>
  );
}
