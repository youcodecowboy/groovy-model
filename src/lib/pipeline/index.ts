export interface ContextPack {
  domain: string;
  raw_input: string;
  entities: Array<{ type: string; value: string; confidence: number }>;
  temporal_refs: Array<{ type: string; value: string }>;
  user_context: {
    userId: string;
    userRole: string;
  };
}

export interface IntentSpec {
  primary_intent: string;
  confidence: number;
  sub_intents: string[];
  constraints: string[];
  expected_outcomes: string[];
}

export interface AssessmentReport {
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  concerns: Array<{ category: string; description: string; severity: string }>;
  recommendations: string[];
  approval_required: boolean;
}

export interface GapReport {
  gaps: Array<{
    id: string;
    type: 'missing_info' | 'ambiguity' | 'conflict';
    description: string;
    required: boolean;
  }>;
  can_proceed: boolean;
}

export interface QuestionOption {
  value: string;
  label: string;
}

export interface UserQuestion {
  id: string;
  text: string;
  question?: string; // Alias for text
  type: 'text' | 'single_choice' | 'multi_choice' | 'date' | 'number' | 'boolean' | 'select' | 'confirm';
  options?: QuestionOption[] | string[];
  required: boolean;
  default_value?: string | number | boolean;
}

// Alias for backwards compatibility
export type Question = UserQuestion;

export interface UserQuestions {
  questions: UserQuestion[];
  can_proceed_without: boolean;
  context_summary?: string;
}

export interface ActionStep {
  id: string;
  action: string;
  target: string;
  parameters: Record<string, unknown>;
  dependencies: string[];
}

export interface ActionPlan {
  steps: ActionStep[];
  estimated_impact: string;
  rollback_possible: boolean;
}

export interface VerificationReport {
  status: 'valid' | 'invalid' | 'needs_review';
  checks: Array<{
    name: string;
    passed: boolean;
    message: string;
  }>;
  summary: string;
}

export interface Checkpoint {
  stage: string;
  decision: 'proceed' | 'loop_back' | 'ask_user' | 'proceed_with_gaps';
  decision_reason?: string;
  duration_ms: number;
  token_count: number;
  model_id?: string; // Optional for stages that don't use LLM (e.g., router)
  output?: unknown; // Stage output for observability
}

export interface PipelineTrace {
  trace_id: string;
  status: string;
  total_duration_ms: number;
  total_tokens: number;
}

export interface PipelineError {
  stage: string;
  message: string;
  code?: string;
}

export type PipelineStatus =
  | 'running'
  | 'awaiting_input'
  | 'awaiting_approval'
  | 'completed'
  | 'failed';

export interface PipelineMetadata {
  completedWithGaps: boolean;
  gapsEncountered: number;
  requiredGapsCount: number;
  questionsGenerated?: UserQuestions;
  assumptionsMade: string[];
  wouldHaveBlocked: boolean;
}

export interface PipelineRunResult {
  runId: string;
  status: PipelineStatus;
  currentStage?: string;
  checkpoints: Checkpoint[];
  contextPack?: ContextPack;
  intentSpec?: IntentSpec;
  assessmentReport?: AssessmentReport;
  gapReport?: GapReport;
  actionPlan?: ActionPlan;
  verificationReport?: VerificationReport;
  userQuestions?: UserQuestions;
  preview?: unknown;
  trace: PipelineTrace;
  error?: PipelineError;
  pipelineMetadata?: PipelineMetadata;
}

export interface PipelineInput {
  input: string;
  context: {
    domain: string;
    userId: string;
    userRole: string;
  };
  options?: {
    modelId?: string;
    stopAt?: string;
    skipAssessment?: boolean;
    toolsetId?: string;
  };
}
