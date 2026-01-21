/**
 * Compute Semantic Diff
 *
 * Main entry point for computing diffs between observed and gold data.
 * STEP 3A: Enhanced with per-section scoring and worst section indicator.
 */

import { v4 as uuidv4 } from 'uuid';
import type {
  SemanticDiff,
  ObservedData,
  GoldData,
  ComputeDiffInput,
  DiffWeights,
  DEFAULT_DIFF_WEIGHTS,
} from './types';
import { compareSlots, computeSlotMatchScore } from './slotCompare';
import { compareQuestions, computeQuestionMatchScore } from './questionCompare';
import { comparePlans, computePlanMatchScore } from './planCompare';
import { compareAssumptions, computeAssumptionMatchScore } from './assumptionCompare';

export { DEFAULT_DIFF_WEIGHTS } from './types';

/**
 * STEP 3A: Enhanced semantic diff with per-section scores
 */
export interface EnhancedSemanticDiff extends SemanticDiff {
  // Per-section scores
  slotsScore?: number;
  questionsScore?: number;
  expectedStateDiffScore?: number;
  compilerScore?: number;
  toolCallsScore?: number;
  assumptionsScore?: number;
  routingScore?: number;
  // Worst section indicator
  worstSection?: string;
  worstSectionScore?: number;
}

/**
 * Compute a complete semantic diff between observed and gold data
 */
export function computeSemanticDiff(
  input: ComputeDiffInput,
  weights: DiffWeights = {
    slots: 0.5,
    questions: 0.25,
    plan: 0.15,
    assumptions: 0.1,
  }
): SemanticDiff {
  const { observed, gold } = input;

  // Get primary drafts for comparison
  const obsDraft = observed.contractDrafts[0];
  const goldDraft = gold.contractDrafts[0];

  // Compare slots
  const slotDiffs = obsDraft && goldDraft
    ? compareSlots(obsDraft.slotValues, goldDraft.slotValues)
    : [];

  // Compare clarifying questions (from draft openQuestions)
  const obsQuestions = obsDraft?.openQuestions || [];
  const goldQuestions = goldDraft?.openQuestions || [];
  const questionDiffs = compareQuestions(
    obsQuestions.map((q) => ({
      id: q.id,
      slot: q.slot,
      question: q.question,
      priority: q.priority,
    })),
    goldQuestions.map((q) => ({
      id: q.id,
      slot: q.slot,
      question: q.question,
      priority: q.priority,
    }))
  );

  // Compare action plans
  const planStepDiffs = comparePlans(observed.actionPlan, gold.actionPlan);

  // Compare assumptions
  const obsAssumptions = obsDraft?.assumptions || [];
  const goldAssumptions = goldDraft?.assumptions || [];
  const assumptionDiffs = compareAssumptions(obsAssumptions, goldAssumptions);

  // Compute scores
  const slotMatchScore = computeSlotMatchScore(slotDiffs);
  const questionMatchScore = computeQuestionMatchScore(questionDiffs);
  const planMatchScore = computePlanMatchScore(planStepDiffs);
  const assumptionMatchScore = computeAssumptionMatchScore(assumptionDiffs);

  // Compute weighted overall score
  const totalWeight = weights.slots + weights.questions + weights.plan + weights.assumptions;
  const overallScore = (
    slotMatchScore * weights.slots +
    questionMatchScore * weights.questions +
    planMatchScore * weights.plan +
    assumptionMatchScore * weights.assumptions
  ) / totalWeight;

  // Generate summary
  const summary = generateSummary({
    slotDiffs,
    questionDiffs,
    planStepDiffs,
    assumptionDiffs,
    slotMatchScore,
    questionMatchScore,
    planMatchScore,
    overallScore,
  });

  return {
    diffId: `diff_${uuidv4()}`,
    computedAt: new Date().toISOString(),
    slotDiffs,
    questionDiffs,
    planStepDiffs,
    assumptionDiffs,
    slotMatchScore,
    questionMatchScore,
    planMatchScore,
    overallScore,
    summary,
  };
}

/**
 * STEP 3A: Compute enhanced semantic diff with per-section scores
 */
export function computeEnhancedSemanticDiff(
  input: ComputeDiffInput,
  weights: DiffWeights = {
    slots: 0.5,
    questions: 0.25,
    plan: 0.15,
    assumptions: 0.1,
  }
): EnhancedSemanticDiff {
  // Get base diff
  const baseDiff = computeSemanticDiff(input, weights);
  const { observed, gold } = input;

  // STEP 3A: Compute per-section scores
  const sectionScores: Record<string, number> = {
    slots: baseDiff.slotMatchScore,
    questions: baseDiff.questionMatchScore,
    assumptions: computeAssumptionMatchScore(baseDiff.assumptionDiffs),
  };

  // Compare tool calls separately if available
  const obsToolCalls = (observed as any).toolCalls || observed.actionPlan?.tool_calls || [];
  const goldToolCalls = (gold as any).toolCalls || gold.actionPlan?.tool_calls || [];
  if (obsToolCalls.length > 0 || goldToolCalls.length > 0) {
    sectionScores.toolCalls = baseDiff.planMatchScore; // Use plan score as proxy
  }

  // Compare expectedStateDiff if available
  const obsStateDiff = (observed as any).expectedStateDiff;
  const goldStateDiff = (gold as any).expectedStateDiff;
  if (obsStateDiff || goldStateDiff) {
    // Simple comparison - exact match = 1, both missing = 1, one missing = 0, otherwise compare operations
    if (!obsStateDiff && !goldStateDiff) {
      sectionScores.expectedStateDiff = 1;
    } else if (!obsStateDiff || !goldStateDiff) {
      sectionScores.expectedStateDiff = 0;
    } else {
      // Compare operations count as rough proxy
      const obsOps = obsStateDiff.operations?.length || 0;
      const goldOps = goldStateDiff.operations?.length || 0;
      sectionScores.expectedStateDiff = obsOps === goldOps ? 0.8 : Math.min(obsOps, goldOps) / Math.max(obsOps, goldOps, 1);
    }
  }

  // Compare compiler output if available
  const obsCompiler = (observed as any).compilerOutput;
  const goldCompiler = (gold as any).compilerOutput;
  if (obsCompiler || goldCompiler) {
    if (!obsCompiler && !goldCompiler) {
      sectionScores.compilerOutput = 1;
    } else if (!obsCompiler || !goldCompiler) {
      sectionScores.compilerOutput = 0;
    } else {
      // Compare tool_calls count as rough proxy
      const obsCalls = obsCompiler.tool_calls?.length || 0;
      const goldCalls = goldCompiler.tool_calls?.length || 0;
      sectionScores.compilerOutput = obsCalls === goldCalls ? 0.8 : Math.min(obsCalls, goldCalls) / Math.max(obsCalls, goldCalls, 1);
    }
  }

  // Compare routing if available
  const obsRouting = (observed as any).routing;
  const goldRouting = (gold as any).routing;
  if (obsRouting || goldRouting) {
    if (!obsRouting && !goldRouting) {
      sectionScores.routing = 1;
    } else if (!obsRouting || !goldRouting) {
      sectionScores.routing = 0;
    } else {
      // Compare domain
      sectionScores.routing = obsRouting.domain === goldRouting.domain ? 1 : 0;
    }
  }

  // Find worst section
  let worstSection = 'slots';
  let worstSectionScore = 1;
  for (const [section, score] of Object.entries(sectionScores)) {
    if (score < worstSectionScore) {
      worstSection = section;
      worstSectionScore = score;
    }
  }

  return {
    ...baseDiff,
    // Per-section scores
    slotsScore: sectionScores.slots,
    questionsScore: sectionScores.questions,
    expectedStateDiffScore: sectionScores.expectedStateDiff,
    compilerScore: sectionScores.compilerOutput,
    toolCallsScore: sectionScores.toolCalls,
    assumptionsScore: sectionScores.assumptions,
    routingScore: sectionScores.routing,
    // Worst section indicator
    worstSection,
    worstSectionScore,
  };
}

/**
 * Generate a human-readable summary of the diff
 */
function generateSummary(data: {
  slotDiffs: SemanticDiff['slotDiffs'];
  questionDiffs: SemanticDiff['questionDiffs'];
  planStepDiffs: SemanticDiff['planStepDiffs'];
  assumptionDiffs: SemanticDiff['assumptionDiffs'];
  slotMatchScore: number;
  questionMatchScore: number;
  planMatchScore: number;
  overallScore: number;
}): string {
  const parts: string[] = [];

  // Overall score
  const scorePercent = (data.overallScore * 100).toFixed(0);
  if (data.overallScore >= 0.9) {
    parts.push(`Excellent match (${scorePercent}%)`);
  } else if (data.overallScore >= 0.7) {
    parts.push(`Good match (${scorePercent}%)`);
  } else if (data.overallScore >= 0.5) {
    parts.push(`Partial match (${scorePercent}%)`);
  } else {
    parts.push(`Poor match (${scorePercent}%)`);
  }

  // Slot summary
  const exactSlots = data.slotDiffs.filter((d) => d.match === 'exact').length;
  const missingSlots = data.slotDiffs.filter((d) => d.match === 'missing').length;
  const extraSlots = data.slotDiffs.filter((d) => d.match === 'extra').length;

  if (missingSlots > 0 || extraSlots > 0) {
    const slotIssues: string[] = [];
    if (missingSlots > 0) slotIssues.push(`${missingSlots} missing`);
    if (extraSlots > 0) slotIssues.push(`${extraSlots} extra`);
    parts.push(`Slots: ${exactSlots}/${data.slotDiffs.length} exact (${slotIssues.join(', ')})`);
  } else {
    parts.push(`Slots: ${exactSlots}/${data.slotDiffs.length} exact`);
  }

  // Question summary
  if (data.questionDiffs.length > 0) {
    const exactQ = data.questionDiffs.filter((d) => d.match === 'exact').length;
    const missingQ = data.questionDiffs.filter((d) => d.match === 'missing').length;
    parts.push(`Questions: ${exactQ}/${data.questionDiffs.length} match${missingQ > 0 ? `, ${missingQ} missing` : ''}`);
  }

  // Plan summary
  if (data.planStepDiffs.length > 0) {
    const exactP = data.planStepDiffs.filter((d) => d.match === 'exact').length;
    const missingP = data.planStepDiffs.filter((d) => d.match === 'missing').length;
    parts.push(`Plan steps: ${exactP}/${data.planStepDiffs.length} match${missingP > 0 ? `, ${missingP} missing` : ''}`);
  }

  return parts.join('. ') + '.';
}

/**
 * Quick comparison to check if two data sets match exactly
 */
export function isExactMatch(observed: ObservedData, gold: GoldData): boolean {
  const diff = computeSemanticDiff({ observed, gold });
  return diff.overallScore === 1;
}

/**
 * Get the primary differences (for quick display)
 */
export function getPrimaryDifferences(diff: SemanticDiff): string[] {
  const issues: string[] = [];

  // Missing slots
  const missingSlots = diff.slotDiffs.filter((d) => d.match === 'missing');
  for (const slot of missingSlots) {
    issues.push(`Missing slot "${slot.slot}"`);
  }

  // Extra slots
  const extraSlots = diff.slotDiffs.filter((d) => d.match === 'extra');
  for (const slot of extraSlots) {
    issues.push(`Extra slot "${slot.slot}"`);
  }

  // Missing questions
  const missingQuestions = diff.questionDiffs.filter((d) => d.match === 'missing');
  for (const q of missingQuestions) {
    issues.push(`Missing question for slot "${q.slot}"`);
  }

  // Missing plan steps
  const missingSteps = diff.planStepDiffs.filter((d) => d.match === 'missing');
  for (const step of missingSteps) {
    issues.push(`Missing plan step ${step.stepIndex + 1}: ${step.goldStep?.toolName}`);
  }

  return issues;
}
