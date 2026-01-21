import { z } from 'zod';

// Concern raised by the Critic
export const ConcernSchema = z.object({
  concern_id: z.string(),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  category: z.enum([
    'ambiguity',
    'missing_info',
    'conflict',
    'feasibility',
    'safety',
    'scope',
    'resource',
    'timing',
    'other',
  ]),
  description: z.string(),
  affected_operations: z.array(z.string()).optional(),
  suggestion: z.string().optional(),
});

// AssessmentReport from Critic agent
export const AssessmentReportSchema = z.object({
  assessment_id: z.string(),
  created_at: z.string(),

  // Link to the intent being assessed
  intent_id: z.string(),

  // Overall quality score (0-100)
  overall_score: z.number().min(0).max(100),

  // Dimensional scores
  dimensions: z.object({
    completeness: z.number().min(0).max(100),  // Are all required fields present?
    clarity: z.number().min(0).max(100),       // Is the intent unambiguous?
    feasibility: z.number().min(0).max(100),   // Can this be executed?
    safety: z.number().min(0).max(100),        // Are there risk concerns?
  }),

  // Detailed concerns
  concerns: z.array(ConcernSchema),

  // Suggestions for improvement
  suggestions: z.array(z.string()),

  // Recommendation for next step
  recommendation: z.enum(['proceed', 'revise', 'need_info', 'reject']),

  // Explanation for the recommendation
  recommendation_reason: z.string(),

  // Confidence in the assessment
  confidence: z.number().min(0).max(1),
});

// Gap definition
export const GapSchema = z.object({
  gap_id: z.string(),
  field: z.string(),
  reason: z.string(),
  severity: z.enum(['blocking', 'warning', 'info']),
  suggested_question: z.string().optional(),
  multiple_choice_options: z.array(z.string()).optional(),
  default_value: z.unknown().optional(),
});

// Default value suggestion
export const SuggestedDefaultSchema = z.object({
  field: z.string(),
  value: z.unknown(),
  confidence: z.number().min(0).max(1),
  source: z.enum(['domain_knowledge', 'user_history', 'template', 'inference']),
  explanation: z.string(),
});

// GapReport from Gap Detector agent
export const GapReportSchema = z.object({
  gap_id: z.string(),
  created_at: z.string(),

  // Link to the intent
  intent_id: z.string(),

  // Link to the assessment
  assessment_id: z.string().optional(),

  // Blocking gaps - must be resolved before proceeding
  blocking_gaps: z.array(GapSchema),

  // Optional gaps - can use defaults
  optional_gaps: z.array(GapSchema),

  // Suggested defaults for optional gaps
  suggested_defaults: z.array(SuggestedDefaultSchema),

  // Summary
  summary: z.string(),

  // Can we proceed with defaults?
  can_proceed_with_defaults: z.boolean(),

  // Next action recommendation
  recommended_action: z.enum(['proceed', 'ask_user', 'request_context', 'abort']),
});

export type Concern = z.infer<typeof ConcernSchema>;
export type AssessmentReport = z.infer<typeof AssessmentReportSchema>;
export type Gap = z.infer<typeof GapSchema>;
export type SuggestedDefault = z.infer<typeof SuggestedDefaultSchema>;
export type GapReport = z.infer<typeof GapReportSchema>;
