import { z } from 'zod';
import { StateDiffSchema } from './state-diff';

// ============================================================
// ExpectedStateDiff v1 Schema (tool-agnostic format)
// This mirrors the types in src/lib/stateDiff/types.ts
// ============================================================

const EntityRefSchema = z.union([
  z.object({ type: z.literal('id'), value: z.string() }),
  z.object({ type: z.literal('temp_ref'), value: z.string() }),
  z.object({ type: z.literal('lookup'), field: z.string(), value: z.string() }),
  z.object({ type: z.literal('input_ref'), value: z.string() }),
]);

const FieldUpdateSchema = z.object({
  field: z.string(),
  value: z.unknown(),
  required: z.boolean().optional(),
  confidence: z.number().optional(),
  source: z.enum(['input', 'inferred', 'default', 'lookup']).optional(),
});

const BaseOperationSchema = z.object({
  operation_id: z.string(),
});

const CreateEntityOpSchema = BaseOperationSchema.extend({
  type: z.literal('create_entity'),
  entity_type: z.string(),
  temp_ref: z.string(),
  fields: z.array(FieldUpdateSchema),
  parent_ref: EntityRefSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const UpdateEntityOpSchema = BaseOperationSchema.extend({
  type: z.literal('update_entity'),
  entity_type: z.string(),
  id_ref: EntityRefSchema,
  patch: z.array(FieldUpdateSchema),
  expected_current: z.record(z.string(), z.unknown()).optional(),
});

const DeleteEntityOpSchema = BaseOperationSchema.extend({
  type: z.literal('delete_entity'),
  entity_type: z.string(),
  id_ref: EntityRefSchema,
  soft_delete: z.boolean().optional(),
});

const LinkEntitiesOpSchema = BaseOperationSchema.extend({
  type: z.literal('link_entities'),
  from_ref: EntityRefSchema,
  to_ref: EntityRefSchema,
  relation_type: z.string(),
  relation_fields: z.array(FieldUpdateSchema).optional(),
});

const TransitionStateOpSchema = BaseOperationSchema.extend({
  type: z.literal('transition_state'),
  entity_ref: EntityRefSchema,
  from_state: z.string().optional(),
  to_state: z.string(),
  transition_fields: z.array(FieldUpdateSchema).optional(),
});

const ExecuteActionOpSchema = BaseOperationSchema.extend({
  type: z.literal('execute_action'),
  action_type: z.string(),
  target_ref: EntityRefSchema.optional(),
  parameters: z.record(z.string(), z.unknown()),
  needs_approval: z.boolean().optional(),
});

// Forward declaration for recursive BatchOp
const StateDiffOperationSchema: z.ZodType<unknown> = z.lazy(() =>
  z.union([
    CreateEntityOpSchema,
    UpdateEntityOpSchema,
    DeleteEntityOpSchema,
    LinkEntitiesOpSchema,
    TransitionStateOpSchema,
    ExecuteActionOpSchema,
    BatchOpSchema,
  ])
);

const BatchOpSchema = BaseOperationSchema.extend({
  type: z.literal('batch'),
  operations: z.array(StateDiffOperationSchema),
  atomic: z.boolean().optional(),
});

const DiffAssumptionSchema = z.object({
  assumption_id: z.string(),
  description: z.string(),
  confidence: z.number(),
  impact_if_wrong: z.enum(['low', 'medium', 'high']),
  related_operations: z.array(z.string()),
});

const DiffOpenQuestionSchema = z.object({
  question_id: z.string(),
  question: z.string(),
  affects_operations: z.array(z.string()),
  blocking: z.boolean(),
  suggested_answers: z.array(z.string()).optional(),
  default_answer: z.string().optional(),
});

const ExpectedEndStateSchema = z.object({
  created: z.array(z.object({ temp_ref: z.string(), entity_type: z.string() })),
  updated: z.array(z.object({ ref: EntityRefSchema, entity_type: z.string() })),
  deleted: z.array(z.object({ ref: EntityRefSchema, entity_type: z.string() })),
  linked: z.array(z.object({
    from_ref: EntityRefSchema,
    to_ref: EntityRefSchema,
    relation_type: z.string(),
  })),
});

export const ExpectedStateDiffV1Schema = z.object({
  version: z.literal('v1'),
  diff_id: z.string(),
  created_at: z.string(),
  operations: z.array(StateDiffOperationSchema),
  expected_end_state: ExpectedEndStateSchema.optional(),
  assumptions: z.array(DiffAssumptionSchema),
  open_questions: z.array(DiffOpenQuestionSchema),
  confidence: z.number(),
  needs_approval: z.boolean(),
  summary: z.string(),
  domain: z.string().optional(),
  contract_type: z.string().optional(),
});

export type ExpectedStateDiffV1 = z.infer<typeof ExpectedStateDiffV1Schema>;

// ============================================================
// ActionPlan Schema
// ============================================================

// Tool call definition
export const ToolCallSchema = z.object({
  call_id: z.string(),
  tool_name: z.string(),
  parameters: z.record(z.string(), z.unknown()),
  description: z.string(),

  // Expected outcome
  expected_result: z.string().optional(),

  // Ordering and dependencies
  sequence: z.number(),
  depends_on: z.array(z.string()).optional(), // call_ids this depends on

  // Idempotency
  idempotent: z.boolean().default(false),

  // Retry configuration
  max_retries: z.number().default(0),
});

// Precondition checks before execution
export const PreconditionCheckSchema = z.object({
  check_id: z.string(),
  description: z.string(),
  check_type: z.enum([
    'entity_exists',
    'permission_granted',
    'state_matches',
    'resource_available',
    'no_conflicts',
    'custom',
  ]),
  parameters: z.record(z.string(), z.unknown()),
  required: z.boolean().default(true),
  error_message: z.string(),
});

// Fallback actions if primary fails
export const FallbackSchema = z.object({
  fallback_id: z.string(),
  trigger_condition: z.string(),
  action: z.object({
    type: z.enum(['retry', 'alternative_tool', 'partial_rollback', 'notify_user', 'abort']),
    parameters: z.record(z.string(), z.unknown()).optional(),
    description: z.string(),
  }),
});

// Retry policy
export const RetryPolicySchema = z.object({
  max_attempts: z.number().default(3),
  backoff_type: z.enum(['fixed', 'exponential', 'linear']).default('exponential'),
  initial_delay_ms: z.number().default(1000),
  max_delay_ms: z.number().default(30000),
  retryable_errors: z.array(z.string()).optional(),
});

// Preview for user approval
export const PlanPreviewSchema = z.object({
  summary: z.string(),
  changes: z.array(z.object({
    type: z.enum(['create', 'update', 'delete', 'link', 'other']),
    entity: z.string(),
    description: z.string(),
  })),
  assumptions: z.array(z.string()),
  warnings: z.array(z.string()).optional(),
  estimated_impact: z.string(),
});

export const ActionPlanSchema = z.object({
  plan_id: z.string(),
  created_at: z.string(),

  // Link to source intent
  intent_id: z.string(),

  // Ordered list of tool calls to execute
  tool_calls: z.array(ToolCallSchema),

  // Precondition checks
  checks: z.array(PreconditionCheckSchema),

  // Expected state changes (legacy format)
  expected_state_diff: StateDiffSchema,

  // Expected state changes (v1 tool-agnostic format)
  // This can be compiled to tool calls and enables deterministic verification
  expected_state_diff_v1: ExpectedStateDiffV1Schema.optional(),

  // Risk assessment
  risk_flags: z.array(z.object({
    severity: z.enum(['info', 'warning', 'critical']),
    category: z.string(),
    description: z.string(),
    mitigation: z.string().optional(),
  })),

  // Fallback strategies
  fallbacks: z.array(FallbackSchema).optional(),

  // Retry policy
  retry_policy: RetryPolicySchema.optional(),

  // User-facing preview
  preview: PlanPreviewSchema,

  // Plan status
  status: z.enum(['draft', 'pending_approval', 'approved', 'rejected', 'executing', 'completed', 'failed']).default('draft'),

  // Approval tracking
  approval: z.object({
    required: z.boolean(),
    reason: z.string().optional(),
    approved_by: z.string().optional(),
    approved_at: z.string().optional(),
    rejection_reason: z.string().optional(),
  }).optional(),
});

export type ToolCall = z.infer<typeof ToolCallSchema>;
export type PreconditionCheck = z.infer<typeof PreconditionCheckSchema>;
export type Fallback = z.infer<typeof FallbackSchema>;
export type RetryPolicy = z.infer<typeof RetryPolicySchema>;
export type PlanPreview = z.infer<typeof PlanPreviewSchema>;
export type ActionPlan = z.infer<typeof ActionPlanSchema>;
