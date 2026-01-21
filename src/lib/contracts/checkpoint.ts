import { z } from 'zod';

// Pipeline stages
export const PipelineStageSchema = z.enum([
  'context',
  'route',      // Contract routing (after context, before interpret)
  'interpret',
  'resolve',    // Reference resolution (after interpret, before assess)
  'assess',
  'gaps',
  'prompt',
  'plan',
  'verify',
  'approve',
  'execute',
]);

// Checkpoint validation result
export const ValidationResultSchema = z.object({
  schema_valid: z.boolean(),
  confidence_threshold_met: z.boolean(),
  required_fields_present: z.boolean(),
  custom_checks: z.array(z.object({
    name: z.string(),
    passed: z.boolean(),
    message: z.string().optional(),
  })).optional(),
});

// Checkpoint decision
export const CheckpointDecisionSchema = z.enum([
  'proceed',           // Continue to next stage
  'loop_back',         // Return to previous stage with feedback
  'ask_user',          // Pause for user input
  'abort',             // Stop the pipeline
  'skip',              // Skip this stage (for optional stages)
  'proceed_with_gaps', // Continue despite gaps (non-blocking mode)
  'review',            // Needs manual review (low confidence routing, etc.)
]);

// Knowledge injection observability schema
export const KnowledgeInjectedSchema = z.object({
  contractType: z.string().nullable(),
  domain: z.string(),
  confidence: z.number(),
  injectionStats: z.object({
    totalTokens: z.number(),
    contractSpecTokens: z.number(),
    domainPackTokens: z.number(),
    systemRulesTokens: z.number(),
    assemblyDurationMs: z.number(),
  }),
  sectionsIncluded: z.object({
    contractSpec: z.boolean(),
    domainPack: z.boolean(),
    systemRules: z.boolean(),
    examples: z.boolean(),
  }),
});

// Individual checkpoint record
export const CheckpointSchema = z.object({
  checkpoint_id: z.string(),
  created_at: z.string(),

  // Pipeline context
  run_id: z.string(),
  stage: PipelineStageSchema,

  // Input/output contract types
  input_contract: z.string(),
  output_contract: z.string(),

  // The actual output from this stage
  output: z.unknown(),

  // Validation results
  validation: ValidationResultSchema,

  // Decision made at this checkpoint
  decision: CheckpointDecisionSchema,
  decision_reason: z.string().optional(),

  // If looping back, which stage to return to
  loop_back_to: PipelineStageSchema.optional(),
  loop_back_feedback: z.string().optional(),

  // Timing
  duration_ms: z.number(),

  // Model used (if applicable)
  model_id: z.string().optional(),
  token_count: z.number().optional(),

  // Knowledge injection observability (added for context assembler)
  knowledgeInjected: KnowledgeInjectedSchema.optional(),

  // Error information if failed
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }).optional(),
});

// Execution trace - full pipeline run record
export const ExecutionTraceSchema = z.object({
  trace_id: z.string(),
  run_id: z.string(),
  created_at: z.string(),
  completed_at: z.string().optional(),

  // Overall status
  status: z.enum([
    'running',
    'awaiting_input',
    'awaiting_approval',
    'completed',
    'failed',
    'cancelled',
  ]),

  // All checkpoints in order
  checkpoints: z.array(CheckpointSchema),

  // Current stage
  current_stage: PipelineStageSchema.optional(),

  // Final outputs
  final_intent_spec: z.unknown().optional(),
  final_action_plan: z.unknown().optional(),
  final_state_diff: z.unknown().optional(),

  // Total timing
  total_duration_ms: z.number().optional(),
  total_tokens: z.number().optional(),

  // Error if failed
  error: z.object({
    stage: PipelineStageSchema,
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }).optional(),
});

// Pipeline run configuration
export const PipelineConfigSchema = z.object({
  model_id: z.string().optional(),
  stop_at: PipelineStageSchema.optional(),
  skip_assessment: z.boolean().default(false),
  auto_approve_low_risk: z.boolean().default(false),
  max_loops: z.number().default(3),
  timeout_ms: z.number().default(60000),
});

export type PipelineStage = z.infer<typeof PipelineStageSchema>;
export type ValidationResult = z.infer<typeof ValidationResultSchema>;
export type CheckpointDecision = z.infer<typeof CheckpointDecisionSchema>;
export type KnowledgeInjected = z.infer<typeof KnowledgeInjectedSchema>;
export type Checkpoint = z.infer<typeof CheckpointSchema>;
export type ExecutionTrace = z.infer<typeof ExecutionTraceSchema>;
export type PipelineConfig = z.infer<typeof PipelineConfigSchema>;
