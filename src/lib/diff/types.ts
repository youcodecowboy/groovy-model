/**
 * Semantic Diff Types
 *
 * Types for comparing observed vs gold data in dataset entries.
 * Used for deterministic evaluation without LLM scoring.
 */

/**
 * Match type for comparison results
 */
export type MatchType = 'exact' | 'semantic' | 'partial' | 'missing' | 'extra';

/**
 * Diff result for a single slot value
 */
export interface SlotDiff {
  /** The slot name being compared */
  slot: string;
  /** Value from observed data */
  observed: unknown | undefined;
  /** Value from gold data */
  gold: unknown | undefined;
  /** Type of match */
  match: MatchType;
  /** Human-readable reason for the match type */
  reason?: string;
}

/**
 * Diff result for a clarifying question
 */
export interface QuestionDiff {
  /** Question ID (from either observed or gold) */
  questionId: string;
  /** The slot this question is for */
  slot: string;
  /** Question text from observed data */
  observedQuestion?: string;
  /** Question text from gold data */
  goldQuestion?: string;
  /** Type of match */
  match: MatchType;
  /** Human-readable reason */
  reason?: string;
}

/**
 * Diff result for an action plan step
 */
export interface PlanStepDiff {
  /** Index of the step in the plan */
  stepIndex: number;
  /** Step from observed action plan */
  observedStep?: {
    toolName: string;
    parameters: Record<string, unknown>;
    description?: string;
  };
  /** Step from gold action plan */
  goldStep?: {
    toolName: string;
    parameters: Record<string, unknown>;
    description?: string;
  };
  /** Type of match */
  match: MatchType;
  /** Per-field diffs within the step */
  fieldDiffs: Array<{
    field: string;
    observed: unknown;
    gold: unknown;
  }>;
}

/**
 * Diff result for an assumption
 */
export interface AssumptionDiff {
  /** Assumption ID */
  assumptionId: string;
  /** Description from observed */
  observedDescription?: string;
  /** Description from gold */
  goldDescription?: string;
  /** Which slot this assumption is for */
  forSlot?: string;
  /** Type of match */
  match: MatchType;
}

/**
 * Complete semantic diff between observed and gold
 */
export interface SemanticDiff {
  /** Unique diff ID */
  diffId: string;
  /** When this diff was computed */
  computedAt: string;

  /** Per-slot comparison results */
  slotDiffs: SlotDiff[];
  /** Per-question comparison results */
  questionDiffs: QuestionDiff[];
  /** Per-plan-step comparison results */
  planStepDiffs: PlanStepDiff[];
  /** Per-assumption comparison results */
  assumptionDiffs: AssumptionDiff[];

  /** Score for slot matching (0-1) */
  slotMatchScore: number;
  /** Score for question matching (0-1) */
  questionMatchScore: number;
  /** Score for plan matching (0-1) */
  planMatchScore: number;
  /** Weighted overall score (0-1) */
  overallScore: number;

  /** Human-readable summary of the diff */
  summary: string;
}

/**
 * Input structure for observed data
 */
export interface ObservedData {
  contractDrafts: Array<{
    contractType: string;
    slotValues: Record<string, unknown>;
    assumptions: Array<{
      id: string;
      description: string;
      forSlot?: string;
      confidence: number;
    }>;
    openQuestions: Array<{
      id: string;
      slot: string;
      question: string;
      priority: 'blocking' | 'non_blocking';
    }>;
  }>;
  clarifyingQuestions?: Array<{
    id: string;
    slot: string;
    question: string;
  }>;
  actionPlan?: {
    tool_calls: Array<{
      call_id: string;
      tool_name: string;
      parameters: Record<string, unknown>;
      description?: string;
    }>;
  };
  expectedDiff?: {
    entityOperations: Array<{
      type: string;
      entityType: string;
      fields: Record<string, unknown>;
    }>;
  };
}

/**
 * Input structure for gold data (same shape as observed)
 */
export type GoldData = ObservedData;

/**
 * Input for computing a semantic diff
 */
export interface ComputeDiffInput {
  observed: ObservedData;
  gold: GoldData;
}

/**
 * Weights for computing the overall score
 */
export interface DiffWeights {
  slots: number;
  questions: number;
  plan: number;
  assumptions: number;
}

export const DEFAULT_DIFF_WEIGHTS: DiffWeights = {
  slots: 0.5,
  questions: 0.25,
  plan: 0.15,
  assumptions: 0.1,
};
