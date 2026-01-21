import { z } from 'zod';

// Individual question definition
export const QuestionSchema = z.object({
  id: z.string(),
  text: z.string(),
  type: z.enum(['text', 'single_choice', 'multi_choice', 'date', 'number', 'boolean']),
  options: z.array(z.object({
    value: z.string(),
    label: z.string(),
    description: z.string().optional(),
  })).optional(),
  default_value: z.unknown().optional(),
  required: z.boolean().default(true),
  validation: z.object({
    min: z.number().optional(),
    max: z.number().optional(),
    pattern: z.string().optional(),
    message: z.string().optional(),
  }).optional(),

  // Context for the question
  context: z.string().optional(),
  why_asking: z.string().optional(),

  // Related field in the intent
  related_field: z.string().optional(),
});

// UserQuestions contract - questions to show the user
export const UserQuestionsSchema = z.object({
  question_set_id: z.string(),
  created_at: z.string(),

  // Link to the intent
  intent_id: z.string(),

  // Link to gap report that generated these questions
  gap_report_id: z.string().optional(),

  // Questions to ask (max 3 at a time per UX guidelines)
  questions: z.array(QuestionSchema).max(3),

  // Can the user skip and proceed with defaults?
  can_proceed_without: z.boolean(),

  // What happens if user skips
  default_action_if_skipped: z.string(),

  // Overall context
  context_summary: z.string(),

  // Priority/urgency
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
});

// User's answers to questions
export const UserAnswerSchema = z.object({
  question_id: z.string(),
  value: z.unknown(),
  skipped: z.boolean().default(false),
});

export const UserResponseSchema = z.object({
  response_id: z.string(),
  created_at: z.string(),

  // Link to the question set
  question_set_id: z.string(),

  // User's answers
  answers: z.array(UserAnswerSchema),

  // Did user choose to proceed without answering all?
  proceeded_with_defaults: z.boolean().default(false),

  // Any additional user comments
  user_comments: z.string().optional(),
});

export type Question = z.infer<typeof QuestionSchema>;
export type UserQuestions = z.infer<typeof UserQuestionsSchema>;
export type UserAnswer = z.infer<typeof UserAnswerSchema>;
export type UserResponse = z.infer<typeof UserResponseSchema>;
