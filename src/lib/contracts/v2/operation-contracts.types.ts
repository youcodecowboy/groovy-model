/**
 * Operation-Specific Contracts (V2) - Type Definitions
 *
 * These types define operation-specific contracts that are more granular than
 * the generic intent contracts (task_intent, workflow_intent, etc.).
 *
 * Key differences from v1:
 * - Operations are specific (task.create, task.update, workflow.stage.add)
 * - Each operation has its own semantic slots with conditional requiredness
 * - Blocking questions are prioritized and attached to operations
 * - ExpectedStateDiff mapping hints are included
 * - Validated examples link inputs to expected outputs
 */

import { z } from 'zod';

// ============================================================================
// Operation Contract Types
// ============================================================================

/**
 * Semantic slot definition with meaning notes and conditional requiredness
 */
export interface OperationSlot {
  /** Slot identifier (e.g., "task_objective", "definition_of_done") */
  name: string;

  /** Short description of what this slot means */
  meaning: string;

  /** Data type hint (flexible, not enforced) */
  typeHint: 'text' | 'entity_ref' | 'datetime' | 'number' | 'enum' | 'list' | 'object';

  /** Example values */
  examples: string[];

  /** Is this always required, conditionally required, or optional? */
  requiredness: 'required' | 'conditional' | 'optional';

  /** If conditional, when is it required? */
  conditionalRule?: string;

  /** Extraction hints for the Interpreter */
  extractionHints?: string[];

  /** Default value if not specified */
  defaultValue?: unknown;
}

/**
 * A blocking question in the question library
 */
export interface BlockingQuestion {
  /** Unique question ID */
  questionId: string;

  /** The question template (may include {slot} placeholders) */
  template: string;

  /** Which slot(s) this question resolves */
  resolvesSlots: string[];

  /** Priority: blocking must be answered before proceeding */
  priority: 'blocking' | 'recommended' | 'optional';

  /** Numeric priority within the category (lower = ask first) */
  priorityOrder: number;

  /** Condition for when to ask this question */
  askWhen: string;

  /** Suggested answers if applicable */
  suggestedAnswers?: string[];

  /** Why we ask this question */
  rationale: string;
}

/**
 * Expected state diff mapping hint
 */
export interface StateDiffMappingHint {
  /** Which entity type will be affected */
  entityType: string;

  /** What kind of operation on that entity */
  operationType: 'create' | 'update' | 'delete' | 'link' | 'unlink';

  /** Which slots map to which entity fields */
  slotMappings: Record<string, string>;

  /** Notes about the mapping */
  notes?: string;
}

/**
 * A validated example showing input → expected output
 */
export interface OperationExample {
  /** Example ID for reference */
  exampleId: string;

  /** Input text */
  input: string;

  /** Domain context */
  domain?: string;

  /** Expected slot values extracted */
  expectedSlots: Record<string, unknown>;

  /** Expected questions to ask (if any) */
  expectedQuestions?: string[];

  /** Expected state diff operations */
  expectedStateDiffOps?: Array<{
    entityType: string;
    operation: string;
    fields: Record<string, unknown>;
  }>;

  /** Validation status */
  validationStatus: 'validated' | 'pending' | 'failed';

  /** Notes about this example */
  notes?: string;
}

/**
 * Complete Operation Contract definition
 */
export interface OperationContract {
  /** Unique operation ID (e.g., "task.create", "workflow.stage.add") */
  operationId: string;

  /** Version string for tracking changes */
  version: string;

  /** Created timestamp */
  createdAt: string;

  /** Last updated timestamp */
  updatedAt: string;

  /** Short definition of what this operation does */
  definition: string;

  /** More detailed description of the intent */
  intent: string;

  /** Which Groovy concept this belongs to */
  concept: 'task' | 'workflow' | 'playbook' | 'item' | 'label';

  /** The action type within the concept */
  action: 'create' | 'update' | 'delete' | 'assign' | 'reschedule' | 'add' | 'set' | 'trigger';

  /** Semantic slots with their definitions */
  slots: OperationSlot[];

  /** Blocking question library */
  questionLibrary: BlockingQuestion[];

  /** Expected state diff mapping hints */
  stateDiffHints: StateDiffMappingHint[];

  /** Validated examples */
  examples: OperationExample[];

  /** Trigger patterns that suggest this operation */
  triggerPatterns: string[];

  /** Operations that might be confused with this one */
  disambiguation?: {
    confusedWith: string;
    howToDistinguish: string;
  }[];
}

// ============================================================================
// Zod Schemas for Runtime Validation
// ============================================================================

export const OperationSlotSchema = z.object({
  name: z.string(),
  meaning: z.string(),
  typeHint: z.enum(['text', 'entity_ref', 'datetime', 'number', 'enum', 'list', 'object']),
  examples: z.array(z.string()),
  requiredness: z.enum(['required', 'conditional', 'optional']),
  conditionalRule: z.string().optional(),
  extractionHints: z.array(z.string()).optional(),
  defaultValue: z.unknown().optional(),
});

export const BlockingQuestionSchema = z.object({
  questionId: z.string(),
  template: z.string(),
  resolvesSlots: z.array(z.string()),
  priority: z.enum(['blocking', 'recommended', 'optional']),
  priorityOrder: z.number(),
  askWhen: z.string(),
  suggestedAnswers: z.array(z.string()).optional(),
  rationale: z.string(),
});

export const StateDiffMappingHintSchema = z.object({
  entityType: z.string(),
  operationType: z.enum(['create', 'update', 'delete', 'link', 'unlink']),
  slotMappings: z.record(z.string(), z.string()),
  notes: z.string().optional(),
});

export const OperationExampleSchema = z.object({
  exampleId: z.string(),
  input: z.string(),
  domain: z.string().optional(),
  expectedSlots: z.record(z.string(), z.unknown()),
  expectedQuestions: z.array(z.string()).optional(),
  expectedStateDiffOps: z.array(z.object({
    entityType: z.string(),
    operation: z.string(),
    fields: z.record(z.string(), z.unknown()),
  })).optional(),
  validationStatus: z.enum(['validated', 'pending', 'failed']),
  notes: z.string().optional(),
});

export const OperationContractSchema = z.object({
  operationId: z.string(),
  version: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  definition: z.string(),
  intent: z.string(),
  concept: z.enum(['task', 'workflow', 'playbook', 'item', 'label']),
  action: z.enum(['create', 'update', 'delete', 'assign', 'reschedule', 'add', 'set', 'trigger']),
  slots: z.array(OperationSlotSchema),
  questionLibrary: z.array(BlockingQuestionSchema),
  stateDiffHints: z.array(StateDiffMappingHintSchema),
  examples: z.array(OperationExampleSchema),
  triggerPatterns: z.array(z.string()),
  disambiguation: z.array(z.object({
    confusedWith: z.string(),
    howToDistinguish: z.string(),
  })).optional(),
});

// ============================================================================
// Concept Classification (for Interpreter output)
// ============================================================================

/**
 * Concept classification produced by the Interpreter
 */
export interface ConceptClassification {
  /** Which Groovy concept was identified */
  chosenConcept: 'task' | 'workflow' | 'playbook' | 'item_update' | 'label_job';

  /** Short rationale for why this concept was chosen */
  rationale: string;

  /** Confidence in the classification (0-1) */
  confidence: number;

  /** If ambiguous, what other concepts could this be? */
  alternativeConcepts?: Array<{
    concept: string;
    reasoning: string;
    confidence: number;
  }>;

  /** Notes about ambiguity if present */
  ambiguityNotes?: string;

  /** Blocking questions to resolve ambiguity */
  ambiguityQuestions?: Array<{
    question: string;
    resolvesTo: string;
    priority: 'blocking' | 'recommended';
  }>;
}

export const ConceptClassificationSchema = z.object({
  chosenConcept: z.enum(['task', 'workflow', 'playbook', 'item_update', 'label_job']),
  rationale: z.string(),
  confidence: z.number().min(0).max(1),
  alternativeConcepts: z.array(z.object({
    concept: z.string(),
    reasoning: z.string(),
    confidence: z.number().min(0).max(1),
  })).optional(),
  ambiguityNotes: z.string().optional(),
  ambiguityQuestions: z.array(z.object({
    question: z.string(),
    resolvesTo: z.string(),
    priority: z.enum(['blocking', 'recommended']),
  })).optional(),
});

// ============================================================================
// Contract Coverage Report Types
// ============================================================================

/**
 * Contract provenance for a single run
 */
export interface ContractProvenance {
  /** List of contract types injected */
  contractTypesInjected: string[];

  /** Versions of each contract */
  contractVersionsInjected: Record<string, string>;

  /** Concept pack version used */
  conceptsPackVersion: string;

  /** Operation contracts injected */
  operationContractsInjected?: string[];

  /** Timestamp of injection */
  injectedAt: string;
}

export const ContractProvenanceSchema = z.object({
  contractTypesInjected: z.array(z.string()),
  contractVersionsInjected: z.record(z.string(), z.string()),
  conceptsPackVersion: z.string(),
  operationContractsInjected: z.array(z.string()).optional(),
  injectedAt: z.string(),
});

/**
 * Contract coverage report for a run
 */
export interface ContractCoverageReport {
  /** Run ID */
  runId: string;

  /** Routed contract type(s) */
  routedContractTypes: string[];

  /** Injected operation contracts */
  injectedOperationContracts: string[];

  /** Which required slots were missing */
  missingRequiredSlots: Array<{
    slot: string;
    operationContract: string;
    severity: 'blocking' | 'warning';
  }>;

  /** Which blocking questions were produced */
  blockingQuestionsProduced: Array<{
    questionId: string;
    question: string;
    forSlot: string;
    fromContract: string;
  }>;

  /** Concept classification chosen */
  conceptClassification: ConceptClassification | null;

  /** Coverage completeness (0-1) */
  coverageScore: number;

  /** Summary of coverage */
  summary: string;
}

export const ContractCoverageReportSchema = z.object({
  runId: z.string(),
  routedContractTypes: z.array(z.string()),
  injectedOperationContracts: z.array(z.string()),
  missingRequiredSlots: z.array(z.object({
    slot: z.string(),
    operationContract: z.string(),
    severity: z.enum(['blocking', 'warning']),
  })),
  blockingQuestionsProduced: z.array(z.object({
    questionId: z.string(),
    question: z.string(),
    forSlot: z.string(),
    fromContract: z.string(),
  })),
  conceptClassification: ConceptClassificationSchema.nullable(),
  coverageScore: z.number().min(0).max(1),
  summary: z.string(),
});
