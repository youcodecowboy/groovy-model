/**
 * Action Plan Comparison
 *
 * Compare action plan steps between observed and gold.
 */

import type { PlanStepDiff, MatchType } from './types';

interface ToolCall {
  call_id?: string;
  tool_name: string;
  parameters: Record<string, unknown>;
  description?: string;
}

interface ActionPlan {
  tool_calls: ToolCall[];
}

/**
 * Compare action plans between observed and gold
 */
export function comparePlans(
  observed: ActionPlan | undefined,
  gold: ActionPlan | undefined
): PlanStepDiff[] {
  const diffs: PlanStepDiff[] = [];

  // Handle missing plans
  if (!observed && !gold) {
    return [];
  }

  const obsSteps = observed?.tool_calls || [];
  const goldSteps = gold?.tool_calls || [];

  // Use LCS-style alignment for best matching
  const maxLen = Math.max(obsSteps.length, goldSteps.length);

  for (let i = 0; i < maxLen; i++) {
    const obsStep = obsSteps[i];
    const goldStep = goldSteps[i];

    if (obsStep && goldStep) {
      // Both exist - compare them
      const { match, fieldDiffs } = compareToolCalls(obsStep, goldStep);
      diffs.push({
        stepIndex: i,
        observedStep: {
          toolName: obsStep.tool_name,
          parameters: obsStep.parameters,
          description: obsStep.description,
        },
        goldStep: {
          toolName: goldStep.tool_name,
          parameters: goldStep.parameters,
          description: goldStep.description,
        },
        match,
        fieldDiffs,
      });
    } else if (obsStep && !goldStep) {
      // Extra step in observed
      diffs.push({
        stepIndex: i,
        observedStep: {
          toolName: obsStep.tool_name,
          parameters: obsStep.parameters,
          description: obsStep.description,
        },
        goldStep: undefined,
        match: 'extra',
        fieldDiffs: [],
      });
    } else if (!obsStep && goldStep) {
      // Missing step in observed
      diffs.push({
        stepIndex: i,
        observedStep: undefined,
        goldStep: {
          toolName: goldStep.tool_name,
          parameters: goldStep.parameters,
          description: goldStep.description,
        },
        match: 'missing',
        fieldDiffs: [],
      });
    }
  }

  return diffs;
}

/**
 * Compare two tool calls
 */
function compareToolCalls(
  observed: ToolCall,
  gold: ToolCall
): { match: MatchType; fieldDiffs: Array<{ field: string; observed: unknown; gold: unknown }> } {
  const fieldDiffs: Array<{ field: string; observed: unknown; gold: unknown }> = [];

  // Compare tool name
  if (observed.tool_name !== gold.tool_name) {
    fieldDiffs.push({
      field: 'tool_name',
      observed: observed.tool_name,
      gold: gold.tool_name,
    });
  }

  // Compare parameters
  const allParams = new Set([
    ...Object.keys(observed.parameters),
    ...Object.keys(gold.parameters),
  ]);

  for (const param of allParams) {
    const obsValue = observed.parameters[param];
    const goldValue = gold.parameters[param];

    if (!deepEqual(obsValue, goldValue)) {
      fieldDiffs.push({
        field: `parameters.${param}`,
        observed: obsValue,
        gold: goldValue,
      });
    }
  }

  // Determine overall match
  let match: MatchType;
  if (fieldDiffs.length === 0) {
    match = 'exact';
  } else if (observed.tool_name === gold.tool_name) {
    // Same tool, some parameter differences
    const paramDiffCount = fieldDiffs.filter((d) => d.field.startsWith('parameters.')).length;
    const totalParams = allParams.size;
    const matchRatio = totalParams > 0 ? (totalParams - paramDiffCount) / totalParams : 1;

    if (matchRatio >= 0.8) {
      match = 'semantic';
    } else {
      match = 'partial';
    }
  } else {
    // Different tool names
    match = 'partial';
  }

  return { match, fieldDiffs };
}

/**
 * Deep equality check
 */
function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Compute match score from plan step diffs
 */
export function computePlanMatchScore(diffs: PlanStepDiff[]): number {
  if (diffs.length === 0) return 1;

  let score = 0;
  for (const diff of diffs) {
    switch (diff.match) {
      case 'exact':
        score += 1;
        break;
      case 'semantic':
        score += 0.8;
        break;
      case 'partial':
        score += 0.4;
        break;
      case 'missing':
      case 'extra':
        score += 0;
        break;
    }
  }

  return score / diffs.length;
}
