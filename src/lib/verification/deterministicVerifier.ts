/**
 * Deterministic Verifier
 *
 * Verifies that an ActionPlan correctly implements ContractDrafts
 * without using an LLM. This provides fast, consistent verification.
 */

import type { ContractDraft, ActionPlan } from '../contracts';
import type {
  DeterministicVerificationResult,
  VerifyDeterministicallyInput,
  SlotCheck,
  EntityCheck,
  AlignmentCheck,
} from './types';
import { CONTRACT_TYPE_TO_TOOLS, SLOT_TO_PARAMETER } from './types';
import { validateWithBundle, type PlanToolValidationResult, type ToolCall } from '../tools';

/**
 * Verify that an ActionPlan correctly implements the given ContractDrafts
 */
export function verifyDeterministically(
  input: VerifyDeterministicallyInput
): DeterministicVerificationResult {
  const { contractDrafts, actionPlan, expectedStateDiff, toolBundle } = input;

  const slotChecks: SlotCheck[] = [];
  const entityChecks: EntityCheck[] = [];
  const alignmentChecks: AlignmentCheck[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  let toolValidation: PlanToolValidationResult | undefined;

  // Check each draft
  for (const draft of contractDrafts) {
    // Check slot mappings
    const draftSlotChecks = verifySlotMappings(draft, actionPlan);
    slotChecks.push(...draftSlotChecks);

    // Check alignment
    const alignmentCheck = verifyDraftAlignment(draft, actionPlan);
    alignmentChecks.push(alignmentCheck);

    if (!alignmentCheck.aligned) {
      errors.push(`Draft ${draft.contractType} not implemented in plan`);
    }
  }

  // Check expected state diff if provided
  if (expectedStateDiff) {
    const diffChecks = verifyStateDiff(expectedStateDiff, actionPlan);
    entityChecks.push(...diffChecks);
  }

  // Validate tool calls against tool registry if toolBundle provided
  if (toolBundle && actionPlan.tool_calls.length > 0) {
    // Convert ActionPlan tool_calls to ToolCall format
    const toolCalls: ToolCall[] = actionPlan.tool_calls.map(tc => ({
      call_id: tc.call_id,
      tool_name: tc.tool_name,
      parameters: tc.parameters as Record<string, unknown>,
      description: tc.description,
      expected_result: tc.expected_result,
      sequence: tc.sequence,
      depends_on: tc.depends_on ?? [],
      idempotent: tc.idempotent,
      max_retries: tc.max_retries,
    }));

    toolValidation = validateWithBundle(toolCalls, toolBundle);

    // Add tool validation errors and warnings
    if (!toolValidation.valid) {
      errors.push(`Tool validation failed: ${toolValidation.summary}`);
    }

    if (toolValidation.unknownTools.length > 0) {
      errors.push(`Unknown tools used: ${toolValidation.unknownTools.join(', ')}`);
    }

    for (const missing of toolValidation.missingRequiredArgs) {
      warnings.push(`Missing required args for ${missing.tool}: ${missing.args.join(', ')}`);
    }
  }

  // Calculate overall alignment score
  const planAlignmentScore = calculateAlignmentScore(alignmentChecks, slotChecks, toolValidation);

  // Determine overall pass/fail
  const slotsPassed = slotChecks.filter((c) => c.passed).length;
  const slotsTotal = slotChecks.length;
  const alignmentsPassed = alignmentChecks.filter((c) => c.aligned).length;
  const alignmentsTotal = alignmentChecks.length;
  const toolsValid = !toolValidation || toolValidation.valid;

  const passed =
    errors.length === 0 &&
    toolsValid &&
    (slotsTotal === 0 || slotsPassed / slotsTotal >= 0.8) &&
    (alignmentsTotal === 0 || alignmentsPassed === alignmentsTotal);

  // Generate summary
  const summary = generateSummary({
    passed,
    slotsPassed,
    slotsTotal,
    alignmentsPassed,
    alignmentsTotal,
    planAlignmentScore,
    errors,
    warnings,
    toolValidation,
  });

  return {
    passed,
    slotChecks,
    entityChecks,
    alignmentChecks,
    toolValidation,
    planAlignmentScore,
    summary,
    warnings,
    errors,
  };
}

/**
 * Verify that slot values from a draft are present in the action plan
 */
function verifySlotMappings(draft: ContractDraft, actionPlan: ActionPlan): SlotCheck[] {
  const checks: SlotCheck[] = [];
  const expectedTools = CONTRACT_TYPE_TO_TOOLS[draft.contractType] || [];

  // Find tool calls that match this contract type
  const relevantCalls = actionPlan.tool_calls.filter((tc) =>
    expectedTools.includes(tc.tool_name)
  );

  if (relevantCalls.length === 0) {
    return checks;
  }

  // Check each slot value
  for (const [slotName, slotValue] of Object.entries(draft.slotValues)) {
    if (slotValue === undefined || slotValue === null) continue;

    const paramNames = SLOT_TO_PARAMETER[slotName] || [slotName];
    let found = false;
    let actualValue: unknown;
    let matchingCallId: string | undefined;

    // Look for the value in any of the relevant tool calls
    for (const call of relevantCalls) {
      for (const paramName of paramNames) {
        if (call.parameters[paramName] !== undefined) {
          actualValue = call.parameters[paramName];
          matchingCallId = call.call_id;

          // Check if values match
          if (valuesMatch(slotValue, actualValue)) {
            found = true;
            break;
          }
        }
      }
      if (found) break;
    }

    checks.push({
      slot: slotName,
      expected: slotValue,
      actual: actualValue,
      passed: found,
      reason: found ? undefined : `Slot "${slotName}" not found in tool parameters`,
      toolCallId: matchingCallId,
    });
  }

  return checks;
}

/**
 * Verify that a draft is implemented in the action plan
 */
function verifyDraftAlignment(draft: ContractDraft, actionPlan: ActionPlan): AlignmentCheck {
  const expectedTools = CONTRACT_TYPE_TO_TOOLS[draft.contractType] || [];
  const implementingCalls: string[] = [];

  // Find tool calls that implement this draft
  for (const call of actionPlan.tool_calls) {
    if (expectedTools.includes(call.tool_name)) {
      implementingCalls.push(call.call_id);
    }
  }

  const aligned = implementingCalls.length > 0;
  const alignmentScore = aligned ? calculateDraftAlignmentScore(draft, actionPlan, implementingCalls) : 0;

  return {
    contractType: draft.contractType,
    aligned,
    alignmentScore,
    details: aligned
      ? `Found ${implementingCalls.length} tool call(s) implementing ${draft.contractType}`
      : `No tool calls found for ${draft.contractType}`,
    implementingToolCalls: implementingCalls,
  };
}

/**
 * Calculate alignment score for a specific draft
 */
function calculateDraftAlignmentScore(
  draft: ContractDraft,
  actionPlan: ActionPlan,
  implementingCallIds: string[]
): number {
  const implementingCalls = actionPlan.tool_calls.filter((tc) =>
    implementingCallIds.includes(tc.call_id)
  );

  if (implementingCalls.length === 0) return 0;

  // Count how many slot values are present in the tool calls
  const slotEntries = Object.entries(draft.slotValues).filter(
    ([, v]) => v !== undefined && v !== null
  );

  if (slotEntries.length === 0) return 1;

  let matchedSlots = 0;
  for (const [slotName, slotValue] of slotEntries) {
    const paramNames = SLOT_TO_PARAMETER[slotName] || [slotName];

    for (const call of implementingCalls) {
      for (const paramName of paramNames) {
        if (valuesMatch(slotValue, call.parameters[paramName])) {
          matchedSlots++;
          break;
        }
      }
    }
  }

  return matchedSlots / slotEntries.length;
}

/**
 * Verify expected state diff operations are in the action plan
 */
function verifyStateDiff(
  expectedStateDiff: VerifyDeterministicallyInput['expectedStateDiff'],
  actionPlan: ActionPlan
): EntityCheck[] {
  const checks: EntityCheck[] = [];

  if (!expectedStateDiff?.operations) return checks;

  for (const op of expectedStateDiff.operations) {
    const opType = op.type as EntityCheck['operationType'];

    // Look for matching operation in expected_state_diff
    const planOps = actionPlan.expected_state_diff?.operations || [];
    const matchingOp = planOps.find(
      (planOp) =>
        planOp.entity_type === op.entity_type &&
        planOp.type === op.type
    );

    checks.push({
      entityType: op.entity_type,
      operationType: opType,
      passed: !!matchingOp,
      matchingToolCallId: matchingOp?.operation_id,
      reason: matchingOp
        ? undefined
        : `Expected ${op.type} operation on ${op.entity_type} not found`,
    });
  }

  return checks;
}

/**
 * Calculate overall alignment score
 */
function calculateAlignmentScore(
  alignmentChecks: AlignmentCheck[],
  slotChecks: SlotCheck[],
  toolValidation?: PlanToolValidationResult
): number {
  const hasAlignments = alignmentChecks.length > 0;
  const hasSlots = slotChecks.length > 0;
  const hasTools = toolValidation && toolValidation.totalCalls > 0;

  if (!hasAlignments && !hasSlots && !hasTools) {
    return 1;
  }

  let score = 0;
  let weight = 0;

  // Alignment contributes 40% (reduced from 60% to accommodate tools)
  if (hasAlignments) {
    const alignedCount = alignmentChecks.filter((c) => c.aligned).length;
    const avgAlignmentScore =
      alignmentChecks.reduce((sum, c) => sum + c.alignmentScore, 0) / alignmentChecks.length;
    score += (alignedCount / alignmentChecks.length) * 0.2 + avgAlignmentScore * 0.2;
    weight += 0.4;
  }

  // Slot checks contribute 30%
  if (hasSlots) {
    const passedCount = slotChecks.filter((c) => c.passed).length;
    score += (passedCount / slotChecks.length) * 0.3;
    weight += 0.3;
  }

  // Tool validation contributes 30%
  if (hasTools) {
    const toolScore = toolValidation.validCalls / toolValidation.totalCalls;
    score += toolScore * 0.3;
    weight += 0.3;
  }

  return weight > 0 ? score / weight : 1;
}

/**
 * Check if two values match (with some flexibility)
 */
function valuesMatch(expected: unknown, actual: unknown): boolean {
  // Both undefined/null
  if (expected == null && actual == null) return true;

  // One is undefined/null
  if (expected == null || actual == null) return false;

  // Exact match
  if (expected === actual) return true;

  // String comparison (case insensitive, trimmed)
  if (typeof expected === 'string' && typeof actual === 'string') {
    return expected.toLowerCase().trim() === actual.toLowerCase().trim();
  }

  // Array comparison (any overlap counts as match)
  if (Array.isArray(expected) && Array.isArray(actual)) {
    return expected.some((e) => actual.some((a) => valuesMatch(e, a)));
  }

  // Object comparison
  if (typeof expected === 'object' && typeof actual === 'object') {
    return JSON.stringify(expected) === JSON.stringify(actual);
  }

  // Number comparison
  if (typeof expected === 'number' && typeof actual === 'number') {
    return Math.abs(expected - actual) < 0.001;
  }

  // String contains
  if (typeof expected === 'string' && typeof actual === 'string') {
    return (
      actual.toLowerCase().includes(expected.toLowerCase()) ||
      expected.toLowerCase().includes(actual.toLowerCase())
    );
  }

  return false;
}

/**
 * Generate a human-readable summary
 */
function generateSummary(data: {
  passed: boolean;
  slotsPassed: number;
  slotsTotal: number;
  alignmentsPassed: number;
  alignmentsTotal: number;
  planAlignmentScore: number;
  errors: string[];
  warnings: string[];
  toolValidation?: PlanToolValidationResult;
}): string {
  const parts: string[] = [];

  if (data.passed) {
    parts.push(`Verification PASSED (${(data.planAlignmentScore * 100).toFixed(0)}% alignment)`);
  } else {
    parts.push(`Verification FAILED (${(data.planAlignmentScore * 100).toFixed(0)}% alignment)`);
  }

  if (data.slotsTotal > 0) {
    parts.push(`Slots: ${data.slotsPassed}/${data.slotsTotal} matched`);
  }

  if (data.alignmentsTotal > 0) {
    parts.push(`Drafts: ${data.alignmentsPassed}/${data.alignmentsTotal} aligned`);
  }

  if (data.toolValidation) {
    parts.push(`Tools: ${data.toolValidation.validCalls}/${data.toolValidation.totalCalls} valid`);
  }

  if (data.errors.length > 0) {
    parts.push(`Errors: ${data.errors.length}`);
  }

  if (data.warnings.length > 0) {
    parts.push(`Warnings: ${data.warnings.length}`);
  }

  return parts.join('. ') + '.';
}

/**
 * Quick check if a plan implements all drafts
 */
export function planImplementsAllDrafts(
  contractDrafts: ContractDraft[],
  actionPlan: ActionPlan
): boolean {
  const result = verifyDeterministically({ contractDrafts, actionPlan });
  return result.passed;
}

/**
 * Get a list of missing implementations
 */
export function getMissingImplementations(
  contractDrafts: ContractDraft[],
  actionPlan: ActionPlan
): string[] {
  const result = verifyDeterministically({ contractDrafts, actionPlan });
  return result.alignmentChecks
    .filter((c) => !c.aligned)
    .map((c) => c.contractType);
}
