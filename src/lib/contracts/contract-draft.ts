/**
 * Contract Draft Types
 *
 * ContractDraft is the primary output from the Interpreter.
 * It represents a structured interpretation of user intent using semantic slots
 * defined in ContractSpec (not DB field names).
 *
 * STEP 3B: Now includes concept_classification for explicit concept choice.
 */

import { z } from 'zod';
import type { ContractType } from './contractTypes';
import type { Domain } from './domainPacks';

// ============================================================================
// STEP 3B: Concept Classification Schema
// ============================================================================

/**
 * Schema for concept classification - helps disambiguate Task vs Workflow vs Playbook
 */
export const ConceptClassificationSchema = z.object({
  /** Which Groovy concept was identified */
  chosenConcept: z.enum(['task', 'workflow', 'playbook', 'item_update', 'label_job']),

  /** Short rationale for why this concept was chosen */
  rationale: z.string(),

  /** Confidence in the classification (0-1) */
  confidence: z.number().min(0).max(1),

  /** If ambiguous, what other concepts could this be? */
  alternativeConcepts: z
    .array(
      z.object({
        concept: z.string(),
        reasoning: z.string(),
        confidence: z.number().min(0).max(1),
      })
    )
    .optional(),

  /** Notes about ambiguity if present */
  ambiguityNotes: z.string().optional(),

  /** Blocking questions to resolve ambiguity */
  ambiguityQuestions: z
    .array(
      z.object({
        question: z.string(),
        resolvesTo: z.string(),
        priority: z.enum(['blocking', 'recommended']),
      })
    )
    .optional(),
});

export type ConceptClassification = z.infer<typeof ConceptClassificationSchema>;

/**
 * An assumption made during interpretation
 */
export const DraftAssumptionSchema = z.object({
  /** Unique ID for this assumption */
  id: z.string(),
  /** What was assumed */
  description: z.string(),
  /** Confidence in this assumption (0-1) */
  confidence: z.number().min(0).max(1),
  /** Where this assumption came from */
  source: z.enum(['context', 'domain_knowledge', 'template', 'inference', 'default']),
  /** Which slot this assumption affects */
  forSlot: z.string().optional(),
  /** Can the user override this? */
  canOverride: z.boolean().default(true),
});

export type DraftAssumption = z.infer<typeof DraftAssumptionSchema>;

/**
 * An open question about a missing or unclear slot
 */
export const SlotQuestionSchema = z.object({
  /** Unique ID for this question */
  id: z.string(),
  /** Which semantic slot this question is for */
  slot: z.string(),
  /** The question text */
  question: z.string(),
  /** Is this blocking (required slot) or non-blocking (optional slot)? */
  priority: z.enum(['blocking', 'non_blocking']),
  /** Suggested answers if available */
  suggestedAnswers: z.array(z.string()).optional(),
  /** Default answer if one exists */
  defaultAnswer: z.string().optional(),
});

export type SlotQuestion = z.infer<typeof SlotQuestionSchema>;

/**
 * Evidence reference - where a slot value came from
 */
export const EvidenceRefSchema = z.object({
  /** Which slot this evidence supports */
  slot: z.string(),
  /** The original text/phrase that provided this value */
  sourceText: z.string(),
  /** Confidence that this extraction is correct (0-1) */
  confidence: z.number().min(0).max(1).optional(),
});

export type EvidenceRef = z.infer<typeof EvidenceRefSchema>;

/**
 * A single contract draft - represents one interpreted intent
 *
 * slotValues keys MUST match semantic slot names from ContractSpec
 * (e.g., "action_description", "assignee", "due_date" for task_intent)
 */
export const ContractDraftSchema = z.object({
  /** The contract type this draft is for */
  contractType: z.string(), // ContractType - kept as string for flexibility

  /** Domain context (optional, inherits from routing if not specified) */
  domain: z.enum(['fashion', 'construction', 'mro', 'warehouse', 'multi']).optional(),

  /**
   * Slot values extracted from user input.
   * Keys must match semantic slot names from the ContractSpec.
   * Values can be strings, numbers, arrays, or nested objects.
   */
  slotValues: z.record(z.string(), z.unknown()),

  /** Assumptions made to fill in missing information */
  assumptions: z.array(DraftAssumptionSchema),

  /** Questions about missing or unclear required slots */
  openQuestions: z.array(SlotQuestionSchema),

  /** Overall confidence in this draft (0-1) */
  confidence: z.number().min(0).max(1).optional(),

  /** Evidence showing where slot values came from */
  evidenceRefs: z.array(EvidenceRefSchema).optional(),

  /**
   * STEP 3B: Explicit concept classification
   * Helps disambiguate between Task, Workflow, Playbook, etc.
   */
  conceptClassification: ConceptClassificationSchema.optional(),

  /**
   * STEP 3B: Detected operation(s) from the V2 operation contracts
   * e.g., "task.create", "workflow.stage.add"
   */
  detectedOperations: z.array(z.string()).optional(),
});

export type ContractDraft = z.infer<typeof ContractDraftSchema>;

/**
 * Routing echo - mirrors what the router determined
 */
export const RoutingEchoSchema = z.object({
  contractType: z.string(),
  domain: z.enum(['fashion', 'construction', 'mro', 'warehouse', 'multi']),
  confidence: z.number().min(0).max(1),
});

export type RoutingEcho = z.infer<typeof RoutingEchoSchema>;

/**
 * Interpreter output metadata
 */
export const InterpreterMetaSchema = z.object({
  /** Unique ID for this interpretation */
  interpretationId: z.string(),
  /** When this was created */
  createdAt: z.string(),
  /** The raw user input that was interpreted */
  rawInput: z.string(),
  /** Human-readable summary of what was understood */
  summary: z.string().optional(),
  /** Recommended next step */
  recommendedNextStep: z.enum(['draft_plan', 'ask_user', 'request_more_context', 'cannot_proceed']),
  /** Reason codes for the recommendation */
  reasonCodes: z.array(z.string()).optional(),
});

export type InterpreterMeta = z.infer<typeof InterpreterMetaSchema>;

/**
 * Complete Interpreter output
 *
 * This is the new output format that produces ContractDrafts
 * instead of the old IntentSpec with operations/entities.
 */
export const InterpreterOutputSchema = z.object({
  /** One or more contract drafts extracted from the input */
  contractDrafts: z.array(ContractDraftSchema),

  /** Echo of routing decision for observability */
  routingEcho: RoutingEchoSchema,

  /** Metadata about this interpretation */
  meta: InterpreterMetaSchema,

  /**
   * STEP 3B: Overall concept classification if ambiguity exists at the request level
   * This is for cases where the entire request is ambiguous (not just individual drafts)
   */
  requestLevelClassification: ConceptClassificationSchema.optional(),
});

export type InterpreterOutput = z.infer<typeof InterpreterOutputSchema>;

/**
 * Helper to check if any draft has blocking questions
 */
export function hasBlockingQuestions(output: InterpreterOutput): boolean {
  return output.contractDrafts.some((draft) =>
    draft.openQuestions.some((q) => q.priority === 'blocking')
  );
}

/**
 * Helper to get all blocking questions across all drafts
 */
export function getAllBlockingQuestions(output: InterpreterOutput): SlotQuestion[] {
  return output.contractDrafts.flatMap((draft) =>
    draft.openQuestions.filter((q) => q.priority === 'blocking')
  );
}

/**
 * Helper to check if drafts are ready for planning
 */
export function isReadyForPlanning(output: InterpreterOutput): boolean {
  return (
    output.meta.recommendedNextStep === 'draft_plan' && !hasBlockingQuestions(output)
  );
}

// ============================================================================
// STEP 3B: Concept Classification Helpers
// ============================================================================

/**
 * Helper to check if any draft has concept ambiguity
 */
export function hasConceptAmbiguity(output: InterpreterOutput): boolean {
  // Check request-level ambiguity
  if (
    output.requestLevelClassification?.ambiguityNotes ||
    (output.requestLevelClassification?.ambiguityQuestions &&
      output.requestLevelClassification.ambiguityQuestions.length > 0)
  ) {
    return true;
  }

  // Check draft-level ambiguity
  return output.contractDrafts.some(
    (draft) =>
      draft.conceptClassification?.ambiguityNotes ||
      (draft.conceptClassification?.ambiguityQuestions &&
        draft.conceptClassification.ambiguityQuestions.length > 0)
  );
}

/**
 * Helper to get all ambiguity questions across all drafts
 */
export function getAllAmbiguityQuestions(
  output: InterpreterOutput
): Array<{ question: string; resolvesTo: string; priority: 'blocking' | 'recommended' }> {
  const questions: Array<{
    question: string;
    resolvesTo: string;
    priority: 'blocking' | 'recommended';
  }> = [];

  // Request-level questions
  if (output.requestLevelClassification?.ambiguityQuestions) {
    questions.push(...output.requestLevelClassification.ambiguityQuestions);
  }

  // Draft-level questions
  for (const draft of output.contractDrafts) {
    if (draft.conceptClassification?.ambiguityQuestions) {
      questions.push(...draft.conceptClassification.ambiguityQuestions);
    }
  }

  return questions;
}

/**
 * Helper to get the primary concept from the output
 */
export function getPrimaryConcept(
  output: InterpreterOutput
): 'task' | 'workflow' | 'playbook' | 'item_update' | 'label_job' | null {
  // Check request-level classification first
  if (output.requestLevelClassification?.chosenConcept) {
    return output.requestLevelClassification.chosenConcept;
  }

  // Fall back to first draft's classification
  if (output.contractDrafts[0]?.conceptClassification?.chosenConcept) {
    return output.contractDrafts[0].conceptClassification.chosenConcept;
  }

  // Infer from contract type if no explicit classification
  const contractType = output.contractDrafts[0]?.contractType;
  if (contractType) {
    if (contractType.includes('task')) return 'task';
    if (contractType.includes('workflow')) return 'workflow';
    if (contractType.includes('playbook')) return 'playbook';
  }

  return null;
}

/**
 * Helper to get detected operations from all drafts
 */
export function getAllDetectedOperations(output: InterpreterOutput): string[] {
  const operations = new Set<string>();
  for (const draft of output.contractDrafts) {
    if (draft.detectedOperations) {
      for (const op of draft.detectedOperations) {
        operations.add(op);
      }
    }
  }
  return Array.from(operations);
}
