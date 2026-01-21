import { z } from 'zod';

// DiffOperation types
export const DiffOperationTypeSchema = z.enum([
  'create',
  'update',
  'delete',
  'link',
  'unlink',
  'archive',
  'restore',
  'upsert_external_ref',
]);

export const DiffOperationSchema = z.object({
  operation_id: z.string(),
  type: DiffOperationTypeSchema,
  entity_type: z.enum(['campaign', 'project', 'playbook', 'workflow', 'task', 'asset', 'assignment']),
  entity_id: z.string().optional(), // Optional for create operations

  // For create/update operations
  fields: z.record(z.string(), z.unknown()).optional(),

  // For link/unlink operations
  source_id: z.string().optional(),
  target_id: z.string().optional(),
  relationship_type: z.string().optional(),

  // Previous value for rollback
  previous_value: z.record(z.string(), z.unknown()).optional(),

  // Human-readable description
  description: z.string(),
});

export const RiskFlagSchema = z.object({
  flag_id: z.string(),
  severity: z.enum(['info', 'warning', 'critical']),
  category: z.enum([
    'data_loss',
    'schedule_impact',
    'resource_conflict',
    'policy_violation',
    'external_sync',
    'permission',
    'dependency',
    'cost',
    'other',
  ]),
  description: z.string(),
  affected_entities: z.array(z.string()).optional(),
  mitigation: z.string().optional(),
});

export const StateDiffSchema = z.object({
  diff_id: z.string(),
  created_at: z.string(),

  // Who initiated this change
  actor: z.string(),

  // Source event that triggered this diff
  source_event_id: z.string(),

  // Intent that generated this diff
  intent_id: z.string().optional(),

  // List of operations to perform
  operations: z.array(DiffOperationSchema),

  // Risk assessment
  risk_flags: z.array(RiskFlagSchema),

  // Human-readable impact summary
  expected_impact: z.string(),

  // Whether user approval is required
  requires_approval: z.boolean(),
  approval_reason: z.string().optional(),

  // Estimated duration for execution
  estimated_duration_ms: z.number().optional(),

  // Dependencies that must be satisfied first
  dependencies: z.array(z.string()).optional(),

  // Rollback information
  rollback_available: z.boolean().default(true),
});

export type DiffOperationType = z.infer<typeof DiffOperationTypeSchema>;
export type DiffOperation = z.infer<typeof DiffOperationSchema>;
export type RiskFlag = z.infer<typeof RiskFlagSchema>;
export type StateDiff = z.infer<typeof StateDiffSchema>;
