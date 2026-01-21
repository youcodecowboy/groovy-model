import { z } from 'zod';
import { ActorSchema, ScopeSchema } from './context-pack';

// Operation types for IntentSpec
export const OperationTypeSchema = z.enum([
  'create_structure',
  'update_fields',
  'assign_owner',
  'reschedule',
  'set_policy',
  'raise_exception',
  'sync_external',
  'link_entities',
  'archive',
  'query',
]);

export const OperationSchema = z.object({
  operation_id: z.string(),
  type: OperationTypeSchema,
  target_type: z.enum(['campaign', 'project', 'playbook', 'workflow', 'task', 'asset']),
  target_id: z.string().optional(),
  parameters: z.record(z.string(), z.unknown()),
  priority: z.enum(['low', 'normal', 'high', 'critical']).default('normal'),
});

export const EntityReferenceSchema = z.object({
  entity_type: z.string(),
  entity_id: z.string().optional(),
  name: z.string().optional(),
  resolved: z.boolean().default(false),
  confidence: z.number().min(0).max(1).optional(),
});

export const ConstraintSchema = z.object({
  constraint_id: z.string(),
  type: z.enum(['temporal', 'resource', 'policy', 'dependency', 'custom']),
  description: z.string(),
  parameters: z.record(z.string(), z.unknown()).optional(),
  hard: z.boolean().default(true), // Hard constraints must be met; soft constraints are preferences
});

export const AssumptionSchema = z.object({
  assumption_id: z.string(),
  description: z.string(),
  confidence: z.number().min(0).max(1),
  source: z.enum(['context', 'domain_knowledge', 'template', 'inference']),
  can_be_overridden: z.boolean().default(true),
});

export const OpenQuestionSchema = z.object({
  question_id: z.string(),
  question: z.string(),
  blocking: z.boolean().default(false),
  suggested_answers: z.array(z.string()).optional(),
  default_answer: z.string().optional(),
  related_field: z.string().optional(),
});

export const TemplateRefSchema = z.object({
  template_id: z.string(),
  name: z.string(),
  match_score: z.number().min(0).max(1),
  description: z.string().optional(),
});

export const ConfidenceSchema = z.object({
  score: z.number().min(0).max(1),
  reason_codes: z.array(z.string()),
});

export const IntentSpecSchema = z.object({
  intent_id: z.string(),
  source_event_id: z.string(),
  created_at: z.string(),

  // Actor making the request
  actor: ActorSchema,

  // Domain context
  domain: z.enum(['fashion', 'construction', 'mro', 'warehouse', 'multi']),

  // Scope of the request
  scope: ScopeSchema,

  // What operations are being requested
  operations: z.array(OperationSchema),

  // Referenced entities
  entities: z.array(EntityReferenceSchema),

  // Constraints on execution
  constraints: z.array(ConstraintSchema).optional(),

  // Assumptions made during interpretation
  assumptions: z.array(AssumptionSchema),

  // Questions that need user input
  open_questions: z.array(OpenQuestionSchema),

  // Overall confidence in the interpretation
  confidence: ConfidenceSchema,

  // Recommended next action
  recommended_next_step: z.enum([
    'draft_plan',
    'ask_user',
    'request_more_context',
    'cannot_proceed',
  ]),

  // Suggested templates to use
  suggested_templates: z.array(TemplateRefSchema).optional(),

  // Raw input for reference
  raw_input: z.string(),

  // Summary for human review
  summary: z.string().optional(),
});

export type OperationType = z.infer<typeof OperationTypeSchema>;
export type Operation = z.infer<typeof OperationSchema>;
export type EntityReference = z.infer<typeof EntityReferenceSchema>;
export type Constraint = z.infer<typeof ConstraintSchema>;
export type Assumption = z.infer<typeof AssumptionSchema>;
export type OpenQuestion = z.infer<typeof OpenQuestionSchema>;
export type TemplateRef = z.infer<typeof TemplateRefSchema>;
export type Confidence = z.infer<typeof ConfidenceSchema>;
export type IntentSpec = z.infer<typeof IntentSpecSchema>;
