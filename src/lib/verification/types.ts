/**
 * Deterministic Verification Types
 *
 * Types for verifying that an ActionPlan correctly implements ContractDrafts.
 */

import type { ContractDraft, ActionPlan } from '../contracts';
import type { ToolInjectionBundle, PlanToolValidationResult } from '../tools';
import type { ExpectedStateDiff, StateDiffOperation } from '../stateDiff';

/**
 * Result of a slot verification check
 */
export interface SlotCheck {
  /** The slot name being checked */
  slot: string;
  /** Expected value from ContractDraft */
  expected: unknown;
  /** Actual value in ActionPlan tool call */
  actual: unknown;
  /** Whether the check passed */
  passed: boolean;
  /** Reason for failure if not passed */
  reason?: string;
  /** Which tool call this was found in */
  toolCallId?: string;
}

/**
 * Result of an entity operation check
 */
export interface EntityCheck {
  /** Type of entity being operated on */
  entityType: string;
  /** Type of operation */
  operationType: 'create' | 'update' | 'delete' | 'link' | 'other';
  /** Whether a matching tool call was found */
  passed: boolean;
  /** Matching tool call ID if found */
  matchingToolCallId?: string;
  /** Reason for failure if not passed */
  reason?: string;
}

/**
 * Result of checking alignment between draft and plan
 */
export interface AlignmentCheck {
  /** Contract type from draft */
  contractType: string;
  /** Whether a matching tool call sequence was found */
  aligned: boolean;
  /** Score from 0-1 indicating alignment quality */
  alignmentScore: number;
  /** Details about the alignment */
  details: string;
  /** Tool call IDs that implement this draft */
  implementingToolCalls: string[];
}

/**
 * Complete result of deterministic verification
 */
export interface DeterministicVerificationResult {
  /** Overall pass/fail */
  passed: boolean;

  /** Individual slot checks */
  slotChecks: SlotCheck[];

  /** Entity operation checks */
  entityChecks: EntityCheck[];

  /** Alignment checks for each draft */
  alignmentChecks: AlignmentCheck[];

  /** Tool validation results (if toolBundle was provided) */
  toolValidation?: PlanToolValidationResult;

  /** Overall plan alignment score (0-1) */
  planAlignmentScore: number;

  /** Human-readable summary */
  summary: string;

  /** Warnings that don't cause failure */
  warnings: string[];

  /** Critical issues that caused failure */
  errors: string[];
}

/**
 * Input for deterministic verification
 */
export interface VerifyDeterministicallyInput {
  /** The contract drafts that should be implemented */
  contractDrafts: ContractDraft[];

  /** The action plan to verify */
  actionPlan: ActionPlan;

  /** Optional expected state diff to verify against */
  expectedStateDiff?: {
    operations: Array<{
      type: string;
      entity_type: string;
      entity_id?: string;
      fields?: Record<string, unknown>;
    }>;
  };

  /** Optional tool bundle for validating tool calls */
  toolBundle?: ToolInjectionBundle;
}

/**
 * Mapping from contract type to expected tool calls
 */
export const CONTRACT_TYPE_TO_TOOLS: Record<string, string[]> = {
  task_intent: ['create_task'],
  workflow_intent: ['create_workflow', 'create_task_batch'],
  project_intent: ['create_project', 'create_workflow'],
  campaign_intent: ['create_campaign', 'create_project'],
  update_intent: ['update_entity', 'update_status', 'update_priority'],
  assignment_intent: ['assign_owner', 'assign_team', 'bulk_assign'],
  scheduling_intent: ['set_due_date', 'set_timeline', 'reschedule'],
  policy_intent: ['set_qc_hold', 'set_approval_rule', 'set_routing'],
  link_intent: ['link_entities', 'unlink_entities'],
  archive_intent: ['archive_entity', 'restore_entity'],
};

/**
 * Mapping from slot names to tool parameter names
 */
export const SLOT_TO_PARAMETER: Record<string, string[]> = {
  action_description: ['name', 'description'],
  assignee: ['assignee', 'user_id'],
  due_date: ['due_date'],
  priority: ['priority'],
  parent_workflow: ['workflow_id'],
  workflow_name: ['name'],
  target_entity_type: ['entity_type'],
  target_entity_id: ['entity_id'],
  fields_to_update: ['fields'],
  start_date: ['start_date'],
  end_date: ['end_date'],
};

/**
 * Diff coverage check result
 */
export interface DiffCoverageCheck {
  /** Operation being checked */
  operation_id: string;
  /** Operation type */
  operation_type: StateDiffOperation['type'];
  /** Whether a tool call covers this operation */
  covered: boolean;
  /** Covering tool call ID(s) */
  covering_tool_calls: string[];
  /** Coverage quality (0-1) */
  coverage_score: number;
  /** Details about coverage gaps */
  gaps?: string[];
}

/**
 * Diff coverage verification result
 */
export interface DiffCoverageResult {
  /** Overall coverage passed threshold */
  passed: boolean;
  /** Individual operation checks */
  operation_checks: DiffCoverageCheck[];
  /** Total operations */
  total_operations: number;
  /** Covered operations */
  covered_operations: number;
  /** Coverage percentage (0-100) */
  coverage_percentage: number;
  /** Operations not covered */
  uncovered_operations: string[];
  /** Summary */
  summary: string;
}

/**
 * Extended verification input with ExpectedStateDiff
 */
export interface VerifyWithDiffInput extends Omit<VerifyDeterministicallyInput, 'expectedStateDiff'> {
  /** The expected state diff to verify coverage */
  expectedStateDiff?: ExpectedStateDiff;
}

/**
 * Extended verification result with diff coverage
 */
export interface ExtendedVerificationResult extends DeterministicVerificationResult {
  /** Diff coverage results */
  diffCoverage?: DiffCoverageResult;
}
