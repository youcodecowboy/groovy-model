/**
 * Contract Validator Types
 *
 * Types for deterministic contract validation.
 */

import type { ContractType } from '../contracts/contractTypes';
import type { Domain } from '../contracts/domainPacks';
import type { SemanticSlot } from '../contracts/contractSpecs';
import type { ContractDraft, SlotQuestion } from '../contracts/contract-draft';

/**
 * A slot that is missing or has issues
 */
export interface MissingSlot {
  /** Slot name */
  slotName: string;
  /** Why this is an issue */
  reason: string;
  /** Is this required? */
  required: boolean;
  /** Slot definition from spec */
  slotDefinition: SemanticSlot;
}

/**
 * A generated clarifying question
 */
export interface GeneratedQuestion {
  /** Question ID (generated) */
  questionId: string;
  /** The question text (from template) */
  question: string;
  /** Which slot this is for */
  forSlot: string;
  /** Priority from spec */
  priority: 'blocking' | 'recommended' | 'optional';
  /** Suggested answers if available */
  suggestedAnswers?: string[];
  /** Default answer if available */
  defaultAnswer?: string;
}

/**
 * A validation warning (non-blocking issue)
 */
export interface ValidationWarning {
  /** Warning code */
  code: string;
  /** Human-readable message */
  message: string;
  /** Related slot if applicable */
  slot?: string;
  /** Severity */
  severity: 'warning' | 'info';
}

/**
 * The result of contract validation
 */
export interface ValidationResult {
  /** Missing required slots */
  missingRequiredSlots: MissingSlot[];

  /** Missing optional slots */
  missingOptionalSlots: MissingSlot[];

  /** Validation warnings */
  warnings: ValidationWarning[];

  /** Generated clarifying questions for missing required slots */
  clarifyingQuestions: GeneratedQuestion[];

  /** Whether the draft is ready for execution (all required slots satisfied) */
  readyToExecute: boolean;

  /** Summary of validation */
  summary: string;

  /** Validation metadata */
  meta: {
    contractType: ContractType;
    domain: Domain;
    totalSlots: number;
    satisfiedSlots: number;
    validationDurationMs: number;
  };
}

/**
 * Result of validating multiple drafts
 */
export interface MultiDraftValidationResult {
  /** Validation results keyed by draft index */
  results: ValidationResult[];

  /** Are ALL drafts ready to execute? */
  allReady: boolean;

  /** Combined count of missing required slots */
  totalMissingRequired: number;

  /** Combined clarifying questions from all drafts */
  allClarifyingQuestions: GeneratedQuestion[];

  /** Summary of overall validation */
  summary: string;

  /** Validation metadata */
  meta: {
    totalDrafts: number;
    readyDrafts: number;
    validationDurationMs: number;
  };
}

/**
 * Open question from IntentSpec (legacy format)
 * @deprecated Use SlotQuestion from contract-draft instead
 */
export interface OpenQuestion {
  question_id: string;
  question: string;
  related_field?: string;
  blocking?: boolean;
}

/**
 * Input for contract validation (legacy format)
 * @deprecated Use ValidateContractDraftInput instead
 */
export interface ValidateContractInput {
  /** The contract type being validated */
  contractType: ContractType;

  /** The domain context */
  domain?: Domain;

  /** Extracted slot values from IntentSpec */
  extractedSlots: Record<string, unknown>;

  /** Existing open questions (from IntentSpec) - these count as "covering" a slot */
  openQuestions?: OpenQuestion[];
}

/**
 * Input for validating a ContractDraft directly
 */
export interface ValidateContractDraftInput {
  /** The ContractDraft to validate */
  draft: ContractDraft;
}

/**
 * Input for validating multiple ContractDrafts
 */
export interface ValidateMultipleDraftsInput {
  /** The drafts to validate */
  drafts: ContractDraft[];
}
