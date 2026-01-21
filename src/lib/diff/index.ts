/**
 * Diff Module
 *
 * Deterministic comparison of observed vs gold data for dataset curation.
 */

// Types
export type {
  MatchType,
  SlotDiff,
  QuestionDiff,
  PlanStepDiff,
  AssumptionDiff,
  SemanticDiff,
  ObservedData,
  GoldData,
  ComputeDiffInput,
  DiffWeights,
} from './types';

export { DEFAULT_DIFF_WEIGHTS } from './types';

// Main computation
export {
  computeSemanticDiff,
  isExactMatch,
  getPrimaryDifferences,
} from './computeDiff';

// Individual comparisons
export { compareSlots, computeSlotMatchScore } from './slotCompare';
export { compareQuestions, computeQuestionMatchScore } from './questionCompare';
export { comparePlans, computePlanMatchScore } from './planCompare';
export { compareAssumptions, computeAssumptionMatchScore } from './assumptionCompare';
