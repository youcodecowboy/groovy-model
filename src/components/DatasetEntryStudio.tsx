'use client';

import { useState, useCallback, useMemo } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { SectionPromotion, GoldCompletenessBadge } from './SectionPromotion';
import { QuestionsEditor, QuestionsCompare } from './QuestionsEditor';
import { GoldEditor } from './GoldEditor';
import { StageFlagBadgeExpanded } from './StageFlagging';
import { computeEnhancedSemanticDiff } from '@/lib/diff/computeDiff';
import { SlotDiffTable, SlotDiffSummary } from './SlotDiffTable';
import {
  REASON_CODES,
  getReasonLabel,
  type ReasonCode,
} from '@/lib/eval/reasonCodes';

type TabId = 'observed' | 'gold' | 'diff' | 'flags' | 'provenance';

interface DatasetEntry {
  _id: Id<'datasetEntries'>;
  inputText: string;
  domain: string;
  status: string;
  observed?: Record<string, unknown>;
  gold?: Record<string, unknown>;
  diff?: Record<string, unknown>;
  diffStatus?: string;
  needsDiff?: boolean;
  goldCompleteness?: {
    sectionsPresent: string[];
    totalSections: number;
    completionPercent: number;
  };
  provenance?: {
    runId?: Id<'testRuns'>;
    modelVersions?: unknown;
    toolsetIdUsed?: string;
    tokenCounts?: { total?: number; interpreter?: number; planner?: number };
    timestamps?: { runStartedAt?: string; runCompletedAt?: string; entryCreatedAt?: string };
    stageFlags?: Record<string, unknown>;
  };
  datasetLabels?: {
    reasonCodes: string[];
    tags: string[];
    notes?: string;
    labeledAt?: string;
    labeledBy?: string;
  };
  qualityScore?: number;
  tags: string[];
}

interface DatasetEntryStudioProps {
  entry: DatasetEntry;
  onRefresh?: () => void;
}

/**
 * STEP 3A: Dataset Entry Studio
 * Comprehensive view for editing and comparing dataset entries
 */
export function DatasetEntryStudio({ entry, onRefresh }: DatasetEntryStudioProps) {
  const [activeTab, setActiveTab] = useState<TabId>('observed');
  const [isComputingDiff, setIsComputingDiff] = useState(false);

  const storeDiffWithSections = useMutation(api.datasetEntries.storeDiffWithSections);
  const updateDatasetLabels = useMutation(api.datasetEntries.updateDatasetLabels);

  // Compute diff on demand
  const handleComputeDiff = useCallback(async () => {
    if (!entry.observed || !entry.gold) return;

    setIsComputingDiff(true);
    try {
      const diff = computeEnhancedSemanticDiff({
        observed: entry.observed as any,
        gold: entry.gold as any,
      });

      await storeDiffWithSections({
        id: entry._id,
        diff: {
          diffId: diff.diffId,
          computedAt: diff.computedAt,
          slotDiffs: diff.slotDiffs,
          questionDiffs: diff.questionDiffs,
          planStepDiffs: diff.planStepDiffs,
          assumptionDiffs: diff.assumptionDiffs,
          slotMatchScore: diff.slotMatchScore,
          questionMatchScore: diff.questionMatchScore,
          planMatchScore: diff.planMatchScore,
          overallScore: diff.overallScore,
          summary: diff.summary,
          slotsScore: diff.slotsScore,
          questionsScore: diff.questionsScore,
          expectedStateDiffScore: diff.expectedStateDiffScore,
          compilerScore: diff.compilerScore,
          toolCallsScore: diff.toolCallsScore,
          assumptionsScore: diff.assumptionsScore,
          routingScore: diff.routingScore,
          worstSection: diff.worstSection,
          worstSectionScore: diff.worstSectionScore,
        },
      });

      onRefresh?.();
    } catch (error) {
      console.error('Failed to compute diff:', error);
    } finally {
      setIsComputingDiff(false);
    }
  }, [entry._id, entry.observed, entry.gold, storeDiffWithSections, onRefresh]);

  const tabs: { id: TabId; label: string; badge?: string }[] = [
    { id: 'observed', label: 'Observed', badge: entry.observed ? '✓' : undefined },
    { id: 'gold', label: 'Gold', badge: entry.goldCompleteness ? `${entry.goldCompleteness.completionPercent}%` : undefined },
    { id: 'diff', label: 'Diff', badge: entry.diff ? `${Math.round((entry.diff.overallScore as number) * 100)}%` : entry.diffStatus },
    { id: 'flags', label: 'Flags/Labels' },
    { id: 'provenance', label: 'Provenance' },
  ];

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800 overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-zinc-800">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100 truncate max-w-xl">
              {entry.inputText}
            </h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="px-2 py-0.5 text-xs bg-zinc-800 text-zinc-400 rounded">
                {entry.domain}
              </span>
              <span
                className={`px-2 py-0.5 text-xs rounded ${
                  entry.status === 'curated'
                    ? 'bg-green-900/30 text-green-400'
                    : entry.status === 'draft'
                      ? 'bg-yellow-900/30 text-yellow-400'
                      : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {entry.status}
              </span>
              <GoldCompletenessBadge completeness={entry.goldCompleteness} />
            </div>
          </div>
          {entry.qualityScore !== undefined && (
            <div className="text-right">
              <div className="text-2xl font-bold text-zinc-100">
                {Math.round(entry.qualityScore * 100)}%
              </div>
              <div className="text-xs text-zinc-500">Quality Score</div>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-800">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`
              px-4 py-2 text-sm font-medium transition-colors
              ${activeTab === tab.id
                ? 'text-blue-400 border-b-2 border-blue-400 bg-zinc-800/50'
                : 'text-zinc-400 hover:text-zinc-200'}
            `}
          >
            {tab.label}
            {tab.badge && (
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] bg-zinc-700 rounded">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="p-4">
        {activeTab === 'observed' && (
          <ObservedTab observed={entry.observed} />
        )}

        {activeTab === 'gold' && (
          <GoldTab
            entryId={entry._id}
            observed={entry.observed}
            gold={entry.gold}
            goldCompleteness={entry.goldCompleteness}
            onRefresh={onRefresh}
          />
        )}

        {activeTab === 'diff' && (
          <DiffTab
            diff={entry.diff}
            diffStatus={entry.diffStatus}
            needsDiff={entry.needsDiff}
            hasObserved={!!entry.observed}
            hasGold={!!entry.gold}
            isComputing={isComputingDiff}
            onComputeDiff={handleComputeDiff}
          />
        )}

        {activeTab === 'flags' && (
          <FlagsTab
            entryId={entry._id}
            provenance={entry.provenance}
            datasetLabels={entry.datasetLabels}
            tags={entry.tags}
            onRefresh={onRefresh}
          />
        )}

        {activeTab === 'provenance' && (
          <ProvenanceTab provenance={entry.provenance} />
        )}
      </div>
    </div>
  );
}

// ============ Tab Components ============

function ObservedTab({ observed }: { observed?: Record<string, unknown> }) {
  if (!observed) {
    return (
      <div className="text-center py-8 text-zinc-500">
        No observed data captured
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Slots */}
      {!!observed.contractDrafts && (
        <Section title="Contract Drafts / Slots">
          <pre className="text-xs text-zinc-300 bg-zinc-800/50 rounded p-3 overflow-auto max-h-64">
            {JSON.stringify(observed.contractDrafts, null, 2)}
          </pre>
        </Section>
      )}

      {/* Questions */}
      {!!observed.clarifyingQuestions && (observed.clarifyingQuestions as unknown[]).length > 0 && (
        <Section title="Clarifying Questions">
          <pre className="text-xs text-zinc-300 bg-zinc-800/50 rounded p-3 overflow-auto max-h-48">
            {JSON.stringify(observed.clarifyingQuestions, null, 2)}
          </pre>
        </Section>
      )}

      {/* Expected State Diff */}
      {!!observed.expectedStateDiff && (
        <Section title="Expected State Diff">
          <pre className="text-xs text-zinc-300 bg-zinc-800/50 rounded p-3 overflow-auto max-h-48">
            {JSON.stringify(observed.expectedStateDiff, null, 2)}
          </pre>
        </Section>
      )}

      {/* Compiler Output */}
      {!!observed.compilerOutput && (
        <Section title="Compiler Output">
          <pre className="text-xs text-zinc-300 bg-zinc-800/50 rounded p-3 overflow-auto max-h-48">
            {JSON.stringify(observed.compilerOutput, null, 2)}
          </pre>
        </Section>
      )}

      {/* Action Plan */}
      {!!observed.actionPlan && (
        <Section title="Action Plan">
          <pre className="text-xs text-zinc-300 bg-zinc-800/50 rounded p-3 overflow-auto max-h-48">
            {JSON.stringify(observed.actionPlan, null, 2)}
          </pre>
        </Section>
      )}
    </div>
  );
}

function GoldTab({
  entryId,
  observed,
  gold,
  goldCompleteness,
  onRefresh,
}: {
  entryId: Id<'datasetEntries'>;
  observed?: Record<string, unknown>;
  gold?: Record<string, unknown>;
  goldCompleteness?: DatasetEntry['goldCompleteness'];
  onRefresh?: () => void;
}) {
  const [editMode, setEditMode] = useState<'questions' | 'full' | null>(null);

  return (
    <div className="space-y-4">
      {/* Section Promotion Panel */}
      <SectionPromotion
        entryId={entryId}
        observed={observed || null}
        gold={gold || null}
        goldCompleteness={goldCompleteness}
        onPromote={() => onRefresh?.()}
      />

      {/* Edit Actions */}
      <div className="flex gap-2">
        <button
          onClick={() => setEditMode('questions')}
          className="px-3 py-1.5 text-xs bg-zinc-800 text-zinc-300 rounded hover:bg-zinc-700"
        >
          Edit Questions
        </button>
        <button
          onClick={() => setEditMode('full')}
          className="px-3 py-1.5 text-xs bg-zinc-800 text-zinc-300 rounded hover:bg-zinc-700"
        >
          Edit Full Gold
        </button>
      </div>

      {/* Edit Modals */}
      {editMode === 'questions' && (
        <QuestionsEditor
          entryId={entryId}
          observedQuestions={(observed?.clarifyingQuestions || observed?.questions) as any}
          goldQuestions={(gold?.clarifyingQuestions || gold?.questions) as any}
          onSave={() => {
            setEditMode(null);
            onRefresh?.();
          }}
          onCancel={() => setEditMode(null)}
        />
      )}

      {editMode === 'full' && (
        <GoldEditor
          entryId={entryId}
          initialGold={gold as any}
          onSave={() => {
            setEditMode(null);
            onRefresh?.();
          }}
          onCancel={() => setEditMode(null)}
        />
      )}

      {/* Gold Preview */}
      {!editMode && gold && (
        <Section title="Current Gold Data">
          <pre className="text-xs text-zinc-300 bg-zinc-800/50 rounded p-3 overflow-auto max-h-96">
            {JSON.stringify(gold, null, 2)}
          </pre>
        </Section>
      )}
    </div>
  );
}

function DiffTab({
  diff,
  diffStatus,
  needsDiff,
  hasObserved,
  hasGold,
  isComputing,
  onComputeDiff,
}: {
  diff?: Record<string, unknown>;
  diffStatus?: string;
  needsDiff?: boolean;
  hasObserved: boolean;
  hasGold: boolean;
  isComputing: boolean;
  onComputeDiff: () => void;
}) {
  if (!hasObserved || !hasGold) {
    return (
      <div className="text-center py-8 text-zinc-500">
        <p>Need both observed and gold data to compute diff</p>
        <p className="text-xs mt-1">
          Observed: {hasObserved ? '✓' : '✗'} | Gold: {hasGold ? '✓' : '✗'}
        </p>
      </div>
    );
  }

  const showComputeButton = !diff || needsDiff || diffStatus === 'stale';

  return (
    <div className="space-y-4">
      {/* Diff Status & Actions */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`px-2 py-0.5 text-xs rounded ${
              diffStatus === 'fresh'
                ? 'bg-green-900/30 text-green-400'
                : diffStatus === 'stale'
                  ? 'bg-yellow-900/30 text-yellow-400'
                  : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {diffStatus || 'missing'}
          </span>
          {!!diff?.computedAt && (
            <span className="text-xs text-zinc-500">
              Computed: {new Date(diff.computedAt as string).toLocaleString()}
            </span>
          )}
        </div>
        {showComputeButton && (
          <button
            onClick={onComputeDiff}
            disabled={isComputing}
            className="px-3 py-1.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {isComputing ? 'Computing...' : 'Compute Diff'}
          </button>
        )}
      </div>

      {/* Diff Results */}
      {diff && (
        <>
          {/* Score Summary */}
          <div className="grid grid-cols-4 gap-3">
            <ScoreCard label="Overall" score={diff.overallScore as number} />
            <ScoreCard label="Slots" score={diff.slotsScore as number || diff.slotMatchScore as number} />
            <ScoreCard label="Questions" score={diff.questionsScore as number || diff.questionMatchScore as number} />
            <ScoreCard label="Plan" score={diff.planMatchScore as number} />
          </div>

          {/* Worst Section Indicator */}
          {!!diff.worstSection && (
            <div className="p-3 bg-red-900/20 border border-red-800 rounded">
              <span className="text-xs text-red-400">
                ⚠ Worst section: <strong>{String(diff.worstSection)}</strong> ({Math.round((diff.worstSectionScore as number) * 100)}%)
              </span>
            </div>
          )}

          {/* Summary */}
          <div className="p-3 bg-zinc-800/50 rounded">
            <div className="text-xs text-zinc-400">{String(diff.summary || '')}</div>
          </div>

          {/* Slot Diffs */}
          {diff.slotDiffs && (diff.slotDiffs as unknown[]).length > 0 && (
            <Section title="Slot Differences">
              <SlotDiffSummary diffs={diff.slotDiffs as any} />
              <SlotDiffTable diffs={diff.slotDiffs as any} />
            </Section>
          )}
        </>
      )}
    </div>
  );
}

function FlagsTab({
  entryId,
  provenance,
  datasetLabels,
  tags,
  onRefresh,
}: {
  entryId: Id<'datasetEntries'>;
  provenance?: DatasetEntry['provenance'];
  datasetLabels?: DatasetEntry['datasetLabels'];
  tags: string[];
  onRefresh?: () => void;
}) {
  const [selectedReasons, setSelectedReasons] = useState<ReasonCode[]>(
    (datasetLabels?.reasonCodes || []) as ReasonCode[]
  );
  const [labelTags, setLabelTags] = useState(datasetLabels?.tags?.join(', ') || tags.join(', '));
  const [notes, setNotes] = useState(datasetLabels?.notes || '');
  const [isSaving, setIsSaving] = useState(false);

  const updateLabels = useMutation(api.datasetEntries.updateDatasetLabels);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateLabels({
        id: entryId,
        reasonCodes: selectedReasons,
        tags: labelTags.split(',').map((t) => t.trim()).filter(Boolean),
        notes: notes.trim() || undefined,
      });
      onRefresh?.();
    } catch (error) {
      console.error('Failed to save labels:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const stageFlags = provenance?.stageFlags as Record<string, any> | undefined;

  return (
    <div className="space-y-4">
      {/* Stage Flags from Source Run */}
      {stageFlags && Object.keys(stageFlags).length > 0 && (
        <Section title="Stage Flags (from source run)">
          <div className="space-y-2">
            {Object.entries(stageFlags).map(([stage, flag]) => (
              <StageFlagBadgeExpanded key={stage} flag={flag} stage={stage} />
            ))}
          </div>
        </Section>
      )}

      {/* Dataset-level Labels */}
      <Section title="Dataset Labels">
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1">
              Reason Codes
            </label>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(REASON_CODES) as ReasonCode[]).map((code) => (
                <label
                  key={code}
                  className={`flex items-center gap-1 px-2 py-1 text-xs rounded cursor-pointer ${
                    selectedReasons.includes(code)
                      ? 'bg-red-900/30 text-red-400 border border-red-800'
                      : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedReasons.includes(code)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedReasons([...selectedReasons, code]);
                      } else {
                        setSelectedReasons(selectedReasons.filter((r) => r !== code));
                      }
                    }}
                    className="sr-only"
                  />
                  {getReasonLabel(code)}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1">
              Tags (comma-separated)
            </label>
            <input
              type="text"
              value={labelTags}
              onChange={(e) => setLabelTags(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-800 rounded text-sm text-zinc-200 border border-zinc-700 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1">
              Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 bg-zinc-800 rounded text-sm text-zinc-200 border border-zinc-700 focus:border-blue-600 focus:outline-none resize-none"
            />
          </div>

          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-4 py-2 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Labels'}
          </button>
        </div>
      </Section>
    </div>
  );
}

function ProvenanceTab({ provenance }: { provenance?: DatasetEntry['provenance'] }) {
  if (!provenance) {
    return (
      <div className="text-center py-8 text-zinc-500">
        No provenance data available
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Source Run */}
      {!!provenance.runId && (
        <Section title="Source Run">
          <a
            href={`/test/${provenance.runId}`}
            className="text-blue-400 hover:text-blue-300 text-sm"
          >
            View Source Test Run →
          </a>
        </Section>
      )}

      {/* Toolset */}
      {!!provenance.toolsetIdUsed && (
        <Section title="Toolset Used">
          <span className="text-sm text-zinc-300">{String(provenance.toolsetIdUsed)}</span>
        </Section>
      )}

      {/* Token Counts */}
      {!!provenance.tokenCounts && (() => {
        const tc = provenance.tokenCounts as { total?: number; interpreter?: number; planner?: number };
        return (
          <Section title="Token Counts">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-zinc-800/50 rounded">
                <div className="text-lg font-bold text-zinc-100">
                  {tc.total?.toLocaleString() || '—'}
                </div>
                <div className="text-xs text-zinc-500">Total</div>
              </div>
              <div className="p-3 bg-zinc-800/50 rounded">
                <div className="text-lg font-bold text-zinc-100">
                  {tc.interpreter?.toLocaleString() || '—'}
                </div>
                <div className="text-xs text-zinc-500">Interpreter</div>
              </div>
              <div className="p-3 bg-zinc-800/50 rounded">
                <div className="text-lg font-bold text-zinc-100">
                  {tc.planner?.toLocaleString() || '—'}
                </div>
                <div className="text-xs text-zinc-500">Planner</div>
              </div>
            </div>
          </Section>
        );
      })()}

      {/* Timestamps */}
      {!!provenance.timestamps && (() => {
        const ts = provenance.timestamps as { runStartedAt?: string; runCompletedAt?: string; entryCreatedAt?: string };
        return (
          <Section title="Timestamps">
            <div className="space-y-1 text-sm text-zinc-300">
              {ts.runStartedAt && (
                <div>
                  Run Started: {new Date(ts.runStartedAt).toLocaleString()}
                </div>
              )}
              {ts.runCompletedAt && (
                <div>
                  Run Completed: {new Date(ts.runCompletedAt).toLocaleString()}
                </div>
              )}
              {ts.entryCreatedAt && (
                <div>
                  Entry Created: {new Date(ts.entryCreatedAt).toLocaleString()}
                </div>
              )}
            </div>
          </Section>
        );
      })()}

      {/* Model Versions */}
      {!!provenance.modelVersions && (
        <Section title="Model Versions">
          <pre className="text-xs text-zinc-300 bg-zinc-800/50 rounded p-3 overflow-auto">
            {JSON.stringify(provenance.modelVersions, null, 2)}
          </pre>
        </Section>
      )}
    </div>
  );
}

// ============ Helper Components ============

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="text-xs font-medium text-zinc-400 uppercase mb-2">{title}</h4>
      {children}
    </div>
  );
}

function ScoreCard({ label, score }: { label: string; score?: number }) {
  const scorePercent = score !== undefined ? Math.round(score * 100) : null;
  const color =
    scorePercent === null
      ? 'text-zinc-500'
      : scorePercent >= 90
        ? 'text-green-400'
        : scorePercent >= 70
          ? 'text-yellow-400'
          : 'text-red-400';

  return (
    <div className="p-3 bg-zinc-800/50 rounded text-center">
      <div className={`text-xl font-bold ${color}`}>
        {scorePercent !== null ? `${scorePercent}%` : '—'}
      </div>
      <div className="text-xs text-zinc-500">{label}</div>
    </div>
  );
}

export default DatasetEntryStudio;
