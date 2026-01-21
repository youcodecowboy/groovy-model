'use client';

import { useState, useCallback } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { GOLD_SECTIONS, getSectionLabel, type GoldSection } from '@/lib/eval/reasonCodes';

interface SectionPromotionProps {
  entryId: Id<'datasetEntries'>;
  observed: Record<string, unknown> | null;
  gold: Record<string, unknown> | null;
  goldCompleteness?: {
    sectionsPresent: string[];
    totalSections: number;
    completionPercent: number;
  };
  onPromote?: (section: GoldSection) => void;
}

/**
 * STEP 3A: Section-based promotion UI
 * Allows promoting individual sections from observed to gold
 */
export function SectionPromotion({
  entryId,
  observed,
  gold,
  goldCompleteness,
  onPromote,
}: SectionPromotionProps) {
  const [promotingSection, setPromotingSection] = useState<GoldSection | null>(null);

  const promoteSectionToGold = useMutation(api.datasetEntries.promoteSectionToGold);

  const handlePromote = useCallback(async (section: GoldSection) => {
    setPromotingSection(section);
    try {
      await promoteSectionToGold({
        id: entryId,
        section,
      });
      onPromote?.(section);
    } catch (error) {
      console.error('Failed to promote section:', error);
    } finally {
      setPromotingSection(null);
    }
  }, [entryId, promoteSectionToGold, onPromote]);

  // Check which sections have data in observed
  const getSectionStatus = (section: GoldSection): {
    hasObserved: boolean;
    hasGold: boolean;
    isPromoting: boolean;
  } => {
    const isPromoting = promotingSection === section;

    if (section === 'full') {
      return {
        hasObserved: !!observed,
        hasGold: goldCompleteness?.completionPercent === 100,
        isPromoting,
      };
    }

    // Map sections to observed/gold data keys
    const sectionToKey: Record<GoldSection, string[]> = {
      slots: ['contractDrafts', 'slots'],
      questions: ['clarifyingQuestions', 'questions'],
      expectedStateDiff: ['expectedStateDiff'],
      compilerOutput: ['compilerOutput'],
      toolCalls: ['actionPlan', 'toolCalls'],
      assumptions: ['contractDrafts', 'assumptions'],
      routing: ['routing'],
      full: [],
    };

    const keys = sectionToKey[section];
    const hasObserved = keys.some((key) => {
      const val = (observed as any)?.[key];
      if (Array.isArray(val)) return val.length > 0;
      return val !== undefined && val !== null;
    });
    const hasGold = goldCompleteness?.sectionsPresent?.includes(section) || false;

    return { hasObserved, hasGold, isPromoting };
  };

  const completionPercent = goldCompleteness?.completionPercent || 0;

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
      {/* Header with completion indicator */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-zinc-100">Promote to Gold</h3>
        <div className="flex items-center gap-2">
          <div className="w-24 h-2 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 transition-all"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
          <span className="text-xs text-zinc-400">{completionPercent}%</span>
        </div>
      </div>

      {/* Section grid */}
      <div className="grid grid-cols-2 gap-2">
        {GOLD_SECTIONS.filter((s) => s !== 'full').map((section) => {
          const { hasObserved, hasGold, isPromoting } = getSectionStatus(section);
          const canPromote = hasObserved && !hasGold;

          return (
            <div
              key={section}
              className={`
                p-2 rounded border transition-all
                ${hasGold
                  ? 'border-green-800 bg-green-900/20'
                  : hasObserved
                    ? 'border-zinc-700 bg-zinc-800/50'
                    : 'border-zinc-800 bg-zinc-900/50 opacity-50'}
              `}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-zinc-200">
                    {getSectionLabel(section)}
                  </div>
                  <div className="text-[10px] text-zinc-500">
                    {hasGold ? '✓ In gold' : hasObserved ? 'Has observed' : 'No data'}
                  </div>
                </div>
                {canPromote && (
                  <button
                    onClick={() => handlePromote(section)}
                    disabled={isPromoting}
                    className="px-2 py-1 text-[10px] bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                  >
                    {isPromoting ? '...' : 'Promote'}
                  </button>
                )}
                {hasGold && (
                  <span className="text-green-500 text-xs">✓</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Full promote button */}
      <div className="mt-4 pt-4 border-t border-zinc-800">
        <button
          onClick={() => handlePromote('full')}
          disabled={promotingSection === 'full' || !observed}
          className="w-full py-2 bg-blue-600 text-white rounded text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {promotingSection === 'full' ? 'Promoting...' : 'Promote All Sections'}
        </button>
        <p className="text-[10px] text-zinc-500 mt-1 text-center">
          Copies all observed data to gold at once
        </p>
      </div>
    </div>
  );
}

/**
 * Compact inline promotion buttons
 */
export function SectionPromotionInline({
  entryId,
  section,
  hasObserved,
  hasGold,
  onPromote,
}: {
  entryId: Id<'datasetEntries'>;
  section: GoldSection;
  hasObserved: boolean;
  hasGold: boolean;
  onPromote?: (section: GoldSection) => void;
}) {
  const [isPromoting, setIsPromoting] = useState(false);
  const promoteSectionToGold = useMutation(api.datasetEntries.promoteSectionToGold);

  const handlePromote = useCallback(async () => {
    setIsPromoting(true);
    try {
      await promoteSectionToGold({ id: entryId, section });
      onPromote?.(section);
    } catch (error) {
      console.error('Failed to promote section:', error);
    } finally {
      setIsPromoting(false);
    }
  }, [entryId, section, promoteSectionToGold, onPromote]);

  if (hasGold) {
    return <span className="text-green-500 text-xs">✓ gold</span>;
  }

  if (!hasObserved) {
    return <span className="text-zinc-500 text-xs">—</span>;
  }

  return (
    <button
      onClick={handlePromote}
      disabled={isPromoting}
      className="px-2 py-0.5 text-[10px] bg-blue-600/80 text-white rounded hover:bg-blue-600 disabled:opacity-50"
    >
      {isPromoting ? '...' : '→ Gold'}
    </button>
  );
}

/**
 * Gold completeness badge
 */
export function GoldCompletenessBadge({
  completeness,
}: {
  completeness?: {
    sectionsPresent: string[];
    totalSections: number;
    completionPercent: number;
  };
}) {
  if (!completeness) {
    return (
      <span className="px-2 py-0.5 text-[10px] bg-zinc-800 text-zinc-500 rounded">
        No gold
      </span>
    );
  }

  const { completionPercent, sectionsPresent, totalSections } = completeness;
  const color =
    completionPercent === 100
      ? 'bg-green-900/30 text-green-400'
      : completionPercent >= 50
        ? 'bg-yellow-900/30 text-yellow-400'
        : 'bg-red-900/30 text-red-400';

  return (
    <span
      className={`px-2 py-0.5 text-[10px] rounded ${color}`}
      title={`Gold sections: ${sectionsPresent.join(', ')}`}
    >
      {completionPercent}% ({sectionsPresent.length}/{totalSections})
    </span>
  );
}

export default SectionPromotion;
