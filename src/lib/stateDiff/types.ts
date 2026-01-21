/**
 * ExpectedStateDiff Types (v1)
 *
 * Defines the tool-agnostic plan target that describes desired canonical state changes.
 * This allows the Planner to output intentions without committing to specific tool calls.
 */

/**
 * Reference types for entities in the state diff
 */
export type EntityRef =
  | { type: 'id'; value: string }                    // Existing entity ID
  | { type: 'temp_ref'; value: string }              // Temporary reference for created entities
  | { type: 'lookup'; field: string; value: string } // Lookup by field value
  | { type: 'input_ref'; value: string };            // Reference to user input field

/**
 * Field update specification
 */
export interface FieldUpdate {
  field: string;
  value: unknown;
  /** Whether this is a required field for the operation */
  required?: boolean;
  /** Confidence in the value (0-1) */
  confidence?: number;
  /** Source of the value */
  source?: 'input' | 'inferred' | 'default' | 'lookup';
}

/**
 * Create entity operation
 */
export interface CreateEntityOp {
  type: 'create_entity';
  operation_id: string;
  entity_type: string;
  temp_ref: string;
  fields: FieldUpdate[];
  /** Optional parent entity reference */
  parent_ref?: EntityRef;
  /** Optional domain-specific metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Update entity operation
 */
export interface UpdateEntityOp {
  type: 'update_entity';
  operation_id: string;
  entity_type: string;
  id_ref: EntityRef;
  patch: FieldUpdate[];
  /** Expected current state (for conflict detection) */
  expected_current?: Record<string, unknown>;
}

/**
 * Delete entity operation
 */
export interface DeleteEntityOp {
  type: 'delete_entity';
  operation_id: string;
  entity_type: string;
  id_ref: EntityRef;
  /** Soft delete vs hard delete */
  soft_delete?: boolean;
}

/**
 * Link entities operation
 */
export interface LinkEntitiesOp {
  type: 'link_entities';
  operation_id: string;
  from_ref: EntityRef;
  to_ref: EntityRef;
  relation_type: string;
  /** Additional relation metadata */
  relation_fields?: FieldUpdate[];
}

/**
 * Unlink entities operation
 */
export interface UnlinkEntitiesOp {
  type: 'unlink_entities';
  operation_id: string;
  from_ref: EntityRef;
  to_ref: EntityRef;
  relation_type: string;
}

/**
 * Add workflow stage operation
 */
export interface AddWorkflowStageOp {
  type: 'add_workflow_stage';
  operation_id: string;
  workflow_ref: EntityRef;
  stage_temp_ref: string;
  stage_fields: FieldUpdate[];
  /** Position in workflow */
  after_stage_ref?: EntityRef;
}

/**
 * Set stage IO operation
 */
export interface SetStageIOOp {
  type: 'set_stage_io';
  operation_id: string;
  stage_ref: EntityRef;
  inputs?: string[];
  outputs?: string[];
  dependencies?: EntityRef[];
}

/**
 * Transition state operation (state machine)
 */
export interface TransitionStateOp {
  type: 'transition_state';
  operation_id: string;
  entity_ref: EntityRef;
  from_state?: string;
  to_state: string;
  transition_fields?: FieldUpdate[];
}

/**
 * Execute action operation (for side effects like notifications)
 */
export interface ExecuteActionOp {
  type: 'execute_action';
  operation_id: string;
  action_type: string;
  target_ref?: EntityRef;
  parameters: Record<string, unknown>;
  /** Whether this action requires approval */
  needs_approval?: boolean;
}

/**
 * Batch operation (multiple ops as a unit)
 */
export interface BatchOp {
  type: 'batch';
  operation_id: string;
  operations: StateDiffOperation[];
  /** Whether batch is atomic (all or nothing) */
  atomic?: boolean;
}

/**
 * Union of all operation types
 */
export type StateDiffOperation =
  | CreateEntityOp
  | UpdateEntityOp
  | DeleteEntityOp
  | LinkEntitiesOp
  | UnlinkEntitiesOp
  | AddWorkflowStageOp
  | SetStageIOOp
  | TransitionStateOp
  | ExecuteActionOp
  | BatchOp;

/**
 * Expected state after all operations
 */
export interface ExpectedEndState {
  /** Created entity references */
  created: Array<{ temp_ref: string; entity_type: string }>;
  /** Updated entity references */
  updated: Array<{ ref: EntityRef; entity_type: string }>;
  /** Deleted entity references */
  deleted: Array<{ ref: EntityRef; entity_type: string }>;
  /** New relations */
  linked: Array<{ from_ref: EntityRef; to_ref: EntityRef; relation_type: string }>;
}

/**
 * Assumptions made during diff generation
 */
export interface DiffAssumption {
  assumption_id: string;
  description: string;
  confidence: number;
  /** What happens if assumption is wrong */
  impact_if_wrong: 'low' | 'medium' | 'high';
  /** Related operation IDs */
  related_operations: string[];
}

/**
 * Open question that blocks or affects the diff
 */
export interface DiffOpenQuestion {
  question_id: string;
  question: string;
  /** Which operations are affected */
  affects_operations: string[];
  /** Is this blocking execution? */
  blocking: boolean;
  /** Suggested answers */
  suggested_answers?: string[];
  /** Default if user doesn't answer */
  default_answer?: string;
}

/**
 * Version-tagged ExpectedStateDiff
 */
export interface ExpectedStateDiffV1 {
  version: 'v1';
  diff_id: string;
  created_at: string;

  /** Operations to perform */
  operations: StateDiffOperation[];

  /** Expected end state summary */
  expected_end_state?: ExpectedEndState;

  /** Assumptions made */
  assumptions: DiffAssumption[];

  /** Open questions */
  open_questions: DiffOpenQuestion[];

  /** Overall confidence in the diff (0-1) */
  confidence: number;

  /** Whether approval is needed for any operation */
  needs_approval: boolean;

  /** Summary description */
  summary: string;

  /** Domain context */
  domain?: string;

  /** Contract type this diff implements */
  contract_type?: string;
}

/**
 * Alias for current version
 */
export type ExpectedStateDiff = ExpectedStateDiffV1;

/**
 * Helper to create a new ExpectedStateDiff
 */
export function createExpectedStateDiff(
  operations: StateDiffOperation[],
  options: {
    assumptions?: DiffAssumption[];
    open_questions?: DiffOpenQuestion[];
    confidence?: number;
    summary?: string;
    domain?: string;
    contract_type?: string;
  } = {}
): ExpectedStateDiff {
  const needs_approval = operations.some(op => {
    if (op.type === 'execute_action' && op.needs_approval) return true;
    if (op.type === 'delete_entity' && !op.soft_delete) return true;
    if (op.type === 'batch') {
      return op.operations.some(subOp =>
        (subOp.type === 'execute_action' && subOp.needs_approval) ||
        (subOp.type === 'delete_entity' && !subOp.soft_delete)
      );
    }
    return false;
  });

  return {
    version: 'v1',
    diff_id: `diff_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
    created_at: new Date().toISOString(),
    operations,
    assumptions: options.assumptions || [],
    open_questions: options.open_questions || [],
    confidence: options.confidence ?? 0.8,
    needs_approval,
    summary: options.summary || `${operations.length} operation(s)`,
    domain: options.domain,
    contract_type: options.contract_type,
  };
}

/**
 * Extract all entity references from a diff
 */
export function extractEntityRefs(diff: ExpectedStateDiff): EntityRef[] {
  const refs: EntityRef[] = [];

  for (const op of diff.operations) {
    switch (op.type) {
      case 'create_entity':
        refs.push({ type: 'temp_ref', value: op.temp_ref });
        if (op.parent_ref) refs.push(op.parent_ref);
        break;
      case 'update_entity':
        refs.push(op.id_ref);
        break;
      case 'delete_entity':
        refs.push(op.id_ref);
        break;
      case 'link_entities':
        refs.push(op.from_ref, op.to_ref);
        break;
      case 'unlink_entities':
        refs.push(op.from_ref, op.to_ref);
        break;
      case 'add_workflow_stage':
        refs.push(op.workflow_ref);
        refs.push({ type: 'temp_ref', value: op.stage_temp_ref });
        if (op.after_stage_ref) refs.push(op.after_stage_ref);
        break;
      case 'set_stage_io':
        refs.push(op.stage_ref);
        if (op.dependencies) refs.push(...op.dependencies);
        break;
      case 'transition_state':
        refs.push(op.entity_ref);
        break;
      case 'execute_action':
        if (op.target_ref) refs.push(op.target_ref);
        break;
      case 'batch':
        // Recursively extract from batch
        for (const subOp of op.operations) {
          refs.push(...extractEntityRefs({ ...diff, operations: [subOp] }));
        }
        break;
    }
  }

  return refs;
}

/**
 * Check if diff has any blocking questions
 */
export function hasBlockingQuestions(diff: ExpectedStateDiff): boolean {
  return diff.open_questions.some(q => q.blocking);
}

/**
 * Get operations by type
 */
export function getOperationsByType<T extends StateDiffOperation['type']>(
  diff: ExpectedStateDiff,
  type: T
): Extract<StateDiffOperation, { type: T }>[] {
  return diff.operations.filter(op => op.type === type) as Extract<StateDiffOperation, { type: T }>[];
}
