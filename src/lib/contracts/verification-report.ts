import { z } from 'zod';

// Policy check result
export const PolicyCheckSchema = z.object({
  check_id: z.string(),
  policy_name: z.string(),
  description: z.string(),
  passed: z.boolean(),
  severity: z.enum(['info', 'warning', 'error', 'critical']),
  details: z.string().optional(),
  affected_operations: z.array(z.string()).optional(),
  remediation: z.string().optional(),
});

// Conflict detection result
export const ConflictCheckSchema = z.object({
  conflict_id: z.string(),
  type: z.enum([
    'resource_conflict',
    'schedule_conflict',
    'dependency_conflict',
    'state_conflict',
    'permission_conflict',
  ]),
  description: z.string(),
  severity: z.enum(['warning', 'error', 'critical']),
  entities_involved: z.array(z.string()),
  resolution_options: z.array(z.string()).optional(),
});

// Safety check result
export const SafetyCheckSchema = z.object({
  check_id: z.string(),
  category: z.enum([
    'data_integrity',
    'authorization',
    'audit_trail',
    'reversibility',
    'external_impact',
    'rate_limit',
  ]),
  description: z.string(),
  passed: z.boolean(),
  risk_level: z.enum(['low', 'medium', 'high', 'critical']),
  details: z.string().optional(),
});

// VerificationReport from Verifier agent
export const VerificationReportSchema = z.object({
  verification_id: z.string(),
  created_at: z.string(),

  // Link to the action plan being verified
  plan_id: z.string(),
  intent_id: z.string(),

  // Overall verdict
  verdict: z.enum(['approved', 'approved_with_warnings', 'rejected', 'needs_review']),
  verdict_reason: z.string(),

  // Policy compliance checks
  policy_checks: z.array(PolicyCheckSchema),

  // Conflict detection
  conflicts: z.array(ConflictCheckSchema),

  // Safety assessment
  safety_checks: z.array(SafetyCheckSchema),

  // Overall scores
  scores: z.object({
    policy_compliance: z.number().min(0).max(100),
    safety_score: z.number().min(0).max(100),
    conflict_score: z.number().min(0).max(100), // Lower is better (fewer conflicts)
    overall_score: z.number().min(0).max(100),
  }),

  // Required modifications before approval
  required_modifications: z.array(z.object({
    operation_id: z.string(),
    modification: z.string(),
    reason: z.string(),
  })).optional(),

  // Warnings that don't block approval
  warnings: z.array(z.string()),

  // Who needs to approve (if needs_review)
  required_approvers: z.array(z.object({
    role: z.string(),
    reason: z.string(),
  })).optional(),

  // Confidence in the verification
  confidence: z.number().min(0).max(1),

  // Recommendations
  recommendations: z.array(z.string()),
});

export type PolicyCheck = z.infer<typeof PolicyCheckSchema>;
export type ConflictCheck = z.infer<typeof ConflictCheckSchema>;
export type SafetyCheck = z.infer<typeof SafetyCheckSchema>;
export type VerificationReport = z.infer<typeof VerificationReportSchema>;
