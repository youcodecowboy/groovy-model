/**
 * Contract Validator
 *
 * Deterministic validation of contract drafts against specifications.
 * No LLM calls - pure TypeScript logic.
 */

import { v4 as uuidv4 } from 'uuid';
import { CONTRACT_SPECS } from '../contracts/contractSpecs';
import type { ContractType } from '../contracts/contractTypes';
import type { Domain } from '../contracts/domainPacks';
import type { ContractDraft, SlotQuestion } from '../contracts/contract-draft';
import type {
  ValidationResult,
  ValidateContractInput,
  ValidateContractDraftInput,
  ValidateMultipleDraftsInput,
  MultiDraftValidationResult,
  MissingSlot,
  GeneratedQuestion,
  ValidationWarning,
  OpenQuestion,
} from './types';

/**
 * Check if a slot value is considered "satisfied" (non-empty)
 */
function isSlotSatisfied(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string' && value.trim() === '') return false;
  if (Array.isArray(value) && value.length === 0) return false;
  return true;
}

/**
 * Check if a SlotQuestion covers a slot (new format)
 */
function isSlotCoveredBySlotQuestion(slotName: string, openQuestions?: SlotQuestion[]): boolean {
  if (!openQuestions || openQuestions.length === 0) return false;

  return openQuestions.some((q) => {
    // Exact match on slot
    if (q.slot === slotName) return true;
    // Fuzzy match: slot name appears in question text
    if (q.question.toLowerCase().includes(slotName.replace(/_/g, ' ').toLowerCase())) return true;
    return false;
  });
}

/**
 * Check if an open question already covers a slot (legacy format)
 * Matches by related_field or by slot name appearing in question text
 */
function isSlotCoveredByQuestion(slotName: string, openQuestions?: OpenQuestion[]): boolean {
  if (!openQuestions || openQuestions.length === 0) return false;

  return openQuestions.some((q) => {
    // Exact match on related_field
    if (q.related_field === slotName) return true;
    // Fuzzy match: slot name appears in question text
    if (q.question.toLowerCase().includes(slotName.replace(/_/g, ' ').toLowerCase())) return true;
    return false;
  });
}

/**
 * Generate a clarifying question from a spec template
 */
function generateQuestionFromTemplate(
  specQuestion: {
    questionId: string;
    template: string;
    askWhenMissingSlot: string;
    priority: 'blocking' | 'recommended' | 'optional';
    acceptableAnswerTypes?: string[];
  },
  slotName: string
): GeneratedQuestion {
  return {
    questionId: `q_${uuidv4()}`,
    question: specQuestion.template,
    forSlot: slotName,
    priority: specQuestion.priority,
    suggestedAnswers: specQuestion.acceptableAnswerTypes,
    defaultAnswer: undefined,
  };
}

/**
 * Generate a default question when no template exists
 */
function generateDefaultQuestion(slotName: string, examples: string[]): GeneratedQuestion {
  // Convert snake_case to human-readable
  const readableName = slotName.replace(/_/g, ' ');

  return {
    questionId: `q_${uuidv4()}`,
    question: `What is the ${readableName}?`,
    forSlot: slotName,
    priority: 'blocking',
    suggestedAnswers: examples.length > 0 ? examples.slice(0, 3) : undefined,
    defaultAnswer: undefined,
  };
}

/**
 * Core validation logic - validates slots against a contract spec
 */
function validateSlots(
  contractType: ContractType,
  domain: Domain,
  extractedSlots: Record<string, unknown>,
  isSlotCovered: (slotName: string) => boolean
): ValidationResult {
  const startTime = Date.now();

  // Get the full contract spec
  const fullSpec = CONTRACT_SPECS[contractType];
  if (!fullSpec) {
    return {
      missingRequiredSlots: [],
      missingOptionalSlots: [],
      warnings: [
        {
          code: 'UNKNOWN_CONTRACT_TYPE',
          message: `Unknown contract type: ${contractType}`,
          severity: 'warning',
        },
      ],
      clarifyingQuestions: [],
      readyToExecute: false,
      summary: `Unknown contract type: ${contractType}`,
      meta: {
        contractType,
        domain,
        totalSlots: 0,
        satisfiedSlots: 0,
        validationDurationMs: Date.now() - startTime,
      },
    };
  }

  const missingRequiredSlots: MissingSlot[] = [];
  const missingOptionalSlots: MissingSlot[] = [];
  const warnings: ValidationWarning[] = [];
  const clarifyingQuestions: GeneratedQuestion[] = [];

  let satisfiedSlots = 0;
  const totalSlots = fullSpec.semanticSlots.length;

  // Check each slot in the spec
  for (const slot of fullSpec.semanticSlots) {
    const value = extractedSlots[slot.name];
    const hasValue = isSlotSatisfied(value);
    const coveredByQuestion = isSlotCovered(slot.name);

    const isSatisfied = hasValue || coveredByQuestion;

    if (isSatisfied) {
      satisfiedSlots++;
    } else if (slot.required) {
      // Missing required slot
      missingRequiredSlots.push({
        slotName: slot.name,
        reason: `Required slot "${slot.name}" is missing and not covered by open questions`,
        required: true,
        slotDefinition: slot,
      });

      // Find clarifying question template from spec
      const specQuestion = fullSpec.clarifyingQuestions.find(
        (q) => q.askWhenMissingSlot === slot.name
      );

      if (specQuestion) {
        clarifyingQuestions.push(generateQuestionFromTemplate(specQuestion, slot.name));
      } else {
        // Generate a default question if no template exists
        clarifyingQuestions.push(generateDefaultQuestion(slot.name, slot.examples));
      }
    } else {
      // Missing optional slot - track but don't block
      missingOptionalSlots.push({
        slotName: slot.name,
        reason: `Optional slot "${slot.name}" is not provided`,
        required: false,
        slotDefinition: slot,
      });
    }
  }

  // Run validation rules from spec (enum validation, etc.)
  for (const rule of fullSpec.validationRules) {
    if (rule.check && rule.check.slot) {
      const slotValue = extractedSlots[rule.check.slot];

      // Skip not_empty check - already handled above
      if (rule.check.condition === 'not_empty') {
        continue;
      }

      // Check enum values
      if (rule.check.condition === 'in_enum' && rule.check.enumValues) {
        if (slotValue && !rule.check.enumValues.includes(String(slotValue))) {
          warnings.push({
            code: 'INVALID_ENUM_VALUE',
            message: `${rule.description}: "${slotValue}" is not a valid value`,
            slot: rule.check.slot,
            severity: rule.severity === 'error' ? 'warning' : 'info',
          });
        }
      }

      // Check pattern matches
      if (rule.check.condition === 'matches_pattern' && rule.check.pattern) {
        if (slotValue && typeof slotValue === 'string') {
          const regex = new RegExp(rule.check.pattern);
          if (!regex.test(slotValue)) {
            warnings.push({
              code: 'PATTERN_MISMATCH',
              message: rule.description,
              slot: rule.check.slot,
              severity: rule.severity === 'error' ? 'warning' : 'info',
            });
          }
        }
      }
    }
  }

  // Determine if ready to execute
  const readyToExecute = missingRequiredSlots.length === 0;

  // Build summary
  const summary = readyToExecute
    ? `All ${satisfiedSlots}/${totalSlots} slots satisfied. Ready to execute.`
    : `Missing ${missingRequiredSlots.length} required slot(s): ${missingRequiredSlots.map((s) => s.slotName).join(', ')}`;

  return {
    missingRequiredSlots,
    missingOptionalSlots,
    warnings,
    clarifyingQuestions,
    readyToExecute,
    summary,
    meta: {
      contractType,
      domain,
      totalSlots,
      satisfiedSlots,
      validationDurationMs: Date.now() - startTime,
    },
  };
}

/**
 * Validate a ContractDraft directly
 *
 * This is the PRIMARY validation function for the new architecture.
 * It works directly with ContractDraft objects from the Interpreter.
 */
export function validateDraft(input: ValidateContractDraftInput): ValidationResult {
  const { draft } = input;

  return validateSlots(
    draft.contractType as ContractType,
    (draft.domain as Domain) || 'multi',
    draft.slotValues,
    (slotName) => isSlotCoveredBySlotQuestion(slotName, draft.openQuestions)
  );
}

/**
 * Validate multiple ContractDrafts
 *
 * Returns individual results plus aggregate information.
 */
export function validateMultipleDrafts(input: ValidateMultipleDraftsInput): MultiDraftValidationResult {
  const startTime = Date.now();
  const { drafts } = input;

  const results: ValidationResult[] = drafts.map((draft) => validateDraft({ draft }));

  const readyDrafts = results.filter((r) => r.readyToExecute).length;
  const allReady = readyDrafts === drafts.length;
  const totalMissingRequired = results.reduce((sum, r) => sum + r.missingRequiredSlots.length, 0);
  const allClarifyingQuestions = results.flatMap((r) => r.clarifyingQuestions);

  const summary = allReady
    ? `All ${drafts.length} draft(s) validated and ready to execute.`
    : `${readyDrafts}/${drafts.length} drafts ready. ${totalMissingRequired} required slot(s) missing across all drafts.`;

  return {
    results,
    allReady,
    totalMissingRequired,
    allClarifyingQuestions,
    summary,
    meta: {
      totalDrafts: drafts.length,
      readyDrafts,
      validationDurationMs: Date.now() - startTime,
    },
  };
}

/**
 * Validate a contract draft against its specification (legacy interface)
 *
 * @deprecated Use validateDraft() for ContractDraft objects instead
 *
 * Rules:
 * - A required slot is "satisfied" if:
 *   1. extractedSlots has a non-empty value for it, OR
 *   2. openQuestions already includes a question for it
 * - Generate clarifyingQuestions using contractSpec's question templates
 * - readyToExecute = true only if all required slots are satisfied
 */
export function validateContractDraft(input: ValidateContractInput): ValidationResult {
  const { contractType, domain = 'multi', extractedSlots, openQuestions = [] } = input;

  return validateSlots(contractType, domain, extractedSlots, (slotName) =>
    isSlotCoveredByQuestion(slotName, openQuestions)
  );
}

/**
 * Extract slots from an IntentSpec for validation
 *
 * @deprecated IntentSpec is no longer used. Interpreter now outputs ContractDraft directly.
 *
 * Flattens operation parameters and entity references into a slot map
 */
export function extractSlotsFromIntentSpec(intentSpec: {
  operations?: Array<{ parameters?: Record<string, unknown> }>;
  entities?: Array<{ entity_type: string; name?: string; entity_id?: string }>;
}): Record<string, unknown> {
  const slots: Record<string, unknown> = {};

  // Extract from operations parameters
  if (intentSpec.operations) {
    for (const op of intentSpec.operations) {
      if (op.parameters) {
        Object.assign(slots, op.parameters);
      }
    }
  }

  // Extract entity references
  if (intentSpec.entities) {
    for (const entity of intentSpec.entities) {
      // Map entity to relevant slot based on type
      const slotKey = `${entity.entity_type}_ref`;
      if (!slots[slotKey]) {
        slots[slotKey] = entity.name || entity.entity_id;
      }
    }
  }

  return slots;
}

/**
 * Quick check if a contract draft has all required slots
 */
export function hasAllRequiredSlots(
  contractType: ContractType,
  extractedSlots: Record<string, unknown>
): boolean {
  const fullSpec = CONTRACT_SPECS[contractType];
  if (!fullSpec) return false;

  for (const slot of fullSpec.semanticSlots) {
    if (slot.required && !isSlotSatisfied(extractedSlots[slot.name])) {
      return false;
    }
  }

  return true;
}

/**
 * Get required slot names for a contract type
 */
export function getRequiredSlotNames(contractType: ContractType): string[] {
  const fullSpec = CONTRACT_SPECS[contractType];
  if (!fullSpec) return [];

  return fullSpec.semanticSlots.filter((s) => s.required).map((s) => s.name);
}

/**
 * Get all slot names for a contract type
 */
export function getAllSlotNames(contractType: ContractType): string[] {
  const fullSpec = CONTRACT_SPECS[contractType];
  if (!fullSpec) return [];

  return fullSpec.semanticSlots.map((s) => s.name);
}

/**
 * Check if a draft is ready for planning (no blocking questions)
 */
export function isDraftReadyForPlanning(draft: ContractDraft): boolean {
  // First check if there are blocking questions in the draft itself
  const hasBlockingQuestions = draft.openQuestions.some((q) => q.priority === 'blocking');
  if (hasBlockingQuestions) return false;

  // Then validate against the spec
  const result = validateDraft({ draft });
  return result.readyToExecute;
}
