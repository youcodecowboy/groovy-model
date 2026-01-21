// Re-export schemas from individual contract files
// Note: Pipeline types are separate simple interfaces for components
// Agents should use Zod schema types from contracts
export * from './context-pack';
export * from './intent-spec';
export * from './contract-draft';
export * from './assessment';
export * from './action-plan';
export * from './verification-report';
export * from './user-questions';
export * from './checkpoint';
export * from './confidence';

// Contract Registry - semantic intent contracts with flexible slots
export * from './contractTypes';
export * from './domainPacks';
export * from './contractSpecs';
export * from './registry';

// Additional contract types used by components
export interface ActionPlanContract {
  steps: Array<{
    id: string;
    action: string;
    target: string;
    parameters: Record<string, unknown>;
    dependencies: string[];
  }>;
  estimated_impact: string;
  rollback_possible: boolean;
}

export interface VerificationReportContract {
  status: 'valid' | 'invalid' | 'needs_review';
  checks: Array<{
    name: string;
    passed: boolean;
    message: string;
  }>;
  summary: string;
}

export interface UserQuestionContract {
  id: string;
  question: string;
  type: 'text' | 'select' | 'confirm';
  options?: string[];
  required: boolean;
}
