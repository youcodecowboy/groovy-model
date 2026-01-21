/**
 * Operation Contract Registry
 *
 * Central registry for all operation-specific contracts.
 * Provides lookup, filtering, and prompt generation utilities.
 */

import type {
  OperationContract,
  BlockingQuestion,
  ConceptClassification,
  ContractProvenance,
  ContractCoverageReport,
} from './operation-contracts.types';
import { TASK_OPERATIONS } from './task-operations';
import { WORKFLOW_OPERATIONS } from './workflow-operations';
import { PLAYBOOK_OPERATIONS } from './playbook-operations';

// ============================================================================
// Registry
// ============================================================================

/**
 * All registered operation contracts
 */
export const OPERATION_CONTRACTS: Record<string, OperationContract> = {
  ...TASK_OPERATIONS,
  ...WORKFLOW_OPERATIONS,
  ...PLAYBOOK_OPERATIONS,
};

/**
 * Concept to operations mapping
 */
export const CONCEPT_OPERATIONS: Record<string, string[]> = {
  task: Object.keys(TASK_OPERATIONS),
  workflow: Object.keys(WORKFLOW_OPERATIONS),
  playbook: Object.keys(PLAYBOOK_OPERATIONS),
};

/**
 * Current registry version
 */
export const OPERATION_REGISTRY_VERSION = '1.0.0';

// ============================================================================
// Lookup Functions
// ============================================================================

/**
 * Get an operation contract by ID
 */
export function getOperationContract(operationId: string): OperationContract | null {
  return OPERATION_CONTRACTS[operationId] || null;
}

/**
 * Get all operations for a concept
 */
export function getOperationsForConcept(concept: string): OperationContract[] {
  const operationIds = CONCEPT_OPERATIONS[concept] || [];
  return operationIds.map((id) => OPERATION_CONTRACTS[id]).filter(Boolean);
}

/**
 * Get all operation IDs
 */
export function getAllOperationIds(): string[] {
  return Object.keys(OPERATION_CONTRACTS);
}

/**
 * Get all concepts
 */
export function getAllConcepts(): string[] {
  return Object.keys(CONCEPT_OPERATIONS);
}

/**
 * Detect likely operation from input text
 */
export function detectOperation(input: string): {
  operationId: string | null;
  confidence: number;
  alternatives: Array<{ operationId: string; score: number }>;
} {
  const normalizedInput = input.toLowerCase();
  const scores: Array<{ operationId: string; score: number }> = [];

  for (const [operationId, contract] of Object.entries(OPERATION_CONTRACTS)) {
    let score = 0;

    // Score based on trigger patterns
    for (const pattern of contract.triggerPatterns) {
      if (normalizedInput.includes(pattern.toLowerCase())) {
        // Longer patterns score higher
        score += pattern.split(' ').length * 2;
      }
    }

    // Boost for exact operation name match
    if (normalizedInput.includes(contract.concept)) {
      score += 1;
    }

    if (score > 0) {
      scores.push({ operationId, score });
    }
  }

  // Sort by score descending
  scores.sort((a, b) => b.score - a.score);

  if (scores.length === 0) {
    return { operationId: null, confidence: 0, alternatives: [] };
  }

  const best = scores[0];
  const maxPossibleScore = 20; // Rough estimate
  const confidence = Math.min(best.score / maxPossibleScore, 1);

  return {
    operationId: best.operationId,
    confidence,
    alternatives: scores.slice(1, 4),
  };
}

// ============================================================================
// Prompt Generation
// ============================================================================

/**
 * Generate a prompt section for an operation contract
 */
export function getOperationContractAsPrompt(operationId: string): string {
  const contract = getOperationContract(operationId);
  if (!contract) return '';

  const parts: string[] = [];

  parts.push(`## Operation: ${operationId}`);
  parts.push(`Version: ${contract.version}`);
  parts.push('');
  parts.push(`### Definition`);
  parts.push(contract.definition);
  parts.push('');
  parts.push(`### Intent`);
  parts.push(contract.intent);
  parts.push('');

  // Semantic slots
  parts.push(`### Semantic Slots`);
  for (const slot of contract.slots) {
    const required =
      slot.requiredness === 'required'
        ? '**REQUIRED**'
        : slot.requiredness === 'conditional'
          ? `_conditional: ${slot.conditionalRule}_`
          : '_optional_';

    parts.push(`- **${slot.name}** (${slot.typeHint}) ${required}`);
    parts.push(`  - Meaning: ${slot.meaning}`);
    if (slot.examples.length > 0) {
      parts.push(`  - Examples: "${slot.examples.slice(0, 3).join('", "')}"`);
    }
    if (slot.extractionHints && slot.extractionHints.length > 0) {
      parts.push(`  - Hints: ${slot.extractionHints.join('; ')}`);
    }
  }
  parts.push('');

  // Blocking questions
  const blockingQs = contract.questionLibrary.filter((q) => q.priority === 'blocking');
  if (blockingQs.length > 0) {
    parts.push(`### Blocking Questions (ask if slots missing)`);
    for (const q of blockingQs.sort((a, b) => a.priorityOrder - b.priorityOrder)) {
      parts.push(`- [${q.questionId}] "${q.template}"`);
      parts.push(`  - Ask when: ${q.askWhen}`);
      parts.push(`  - Resolves: ${q.resolvesSlots.join(', ')}`);
    }
    parts.push('');
  }

  // Disambiguation
  if (contract.disambiguation && contract.disambiguation.length > 0) {
    parts.push(`### Disambiguation`);
    for (const d of contract.disambiguation) {
      parts.push(`- vs ${d.confusedWith}: ${d.howToDistinguish}`);
    }
    parts.push('');
  }

  // Examples
  if (contract.examples.length > 0) {
    parts.push(`### Examples`);
    for (const ex of contract.examples.slice(0, 2)) {
      parts.push(`Input: "${ex.input}"`);
      parts.push(`Expected slots: ${JSON.stringify(ex.expectedSlots)}`);
      if (ex.expectedQuestions && ex.expectedQuestions.length > 0) {
        parts.push(`Expected questions: ${ex.expectedQuestions.join(', ')}`);
      }
      parts.push('');
    }
  }

  return parts.join('\n');
}

/**
 * Generate a combined prompt for multiple operation contracts
 */
export function getOperationContractsAsPrompt(operationIds: string[]): string {
  return operationIds
    .map((id) => getOperationContractAsPrompt(id))
    .filter(Boolean)
    .join('\n---\n\n');
}

/**
 * Generate a prompt for all operations of a concept
 */
export function getConceptOperationsAsPrompt(concept: string): string {
  const operations = getOperationsForConcept(concept);
  return operations.map((op) => getOperationContractAsPrompt(op.operationId)).join('\n---\n\n');
}

// ============================================================================
// Question Library Utilities
// ============================================================================

/**
 * Get all blocking questions for an operation
 */
export function getBlockingQuestions(operationId: string): BlockingQuestion[] {
  const contract = getOperationContract(operationId);
  if (!contract) return [];

  return contract.questionLibrary
    .filter((q) => q.priority === 'blocking')
    .sort((a, b) => a.priorityOrder - b.priorityOrder);
}

/**
 * Get questions that should be asked based on missing slots
 */
export function getQuestionsForMissingSlots(
  operationId: string,
  missingSlots: string[]
): BlockingQuestion[] {
  const contract = getOperationContract(operationId);
  if (!contract) return [];

  const missingSet = new Set(missingSlots);

  return contract.questionLibrary
    .filter((q) => q.resolvesSlots.some((slot) => missingSet.has(slot)))
    .sort((a, b) => {
      // Blocking first, then by priority order
      if (a.priority === 'blocking' && b.priority !== 'blocking') return -1;
      if (a.priority !== 'blocking' && b.priority === 'blocking') return 1;
      return a.priorityOrder - b.priorityOrder;
    });
}

// ============================================================================
// State Diff Mapping Utilities
// ============================================================================

/**
 * Get expected entity operations from an operation contract
 */
export function getExpectedStateDiffOps(operationId: string): Array<{
  entityType: string;
  operationType: string;
  mappedSlots: string[];
}> {
  const contract = getOperationContract(operationId);
  if (!contract) return [];

  return contract.stateDiffHints.map((hint) => ({
    entityType: hint.entityType,
    operationType: hint.operationType,
    mappedSlots: Object.keys(hint.slotMappings),
  }));
}

// ============================================================================
// Contract Provenance & Coverage
// ============================================================================

/**
 * Create contract provenance record
 */
export function createContractProvenance(
  contractTypes: string[],
  operationContracts: string[] = []
): ContractProvenance {
  const versionsInjected: Record<string, string> = {};

  for (const opId of operationContracts) {
    const contract = getOperationContract(opId);
    if (contract) {
      versionsInjected[opId] = contract.version;
    }
  }

  return {
    contractTypesInjected: contractTypes,
    contractVersionsInjected: versionsInjected,
    conceptsPackVersion: '1.0.0', // Will be updated when concept packs are created
    operationContractsInjected: operationContracts,
    injectedAt: new Date().toISOString(),
  };
}

/**
 * Compute contract coverage for a run
 */
export function computeContractCoverage(
  runId: string,
  routedContractTypes: string[],
  injectedOperations: string[],
  filledSlots: Record<string, unknown>,
  producedQuestions: Array<{ id: string; question: string; slot: string }>,
  conceptClassification: ConceptClassification | null
): ContractCoverageReport {
  const missingSlots: ContractCoverageReport['missingRequiredSlots'] = [];
  const questionsProduced: ContractCoverageReport['blockingQuestionsProduced'] = [];

  // Check each injected operation for slot coverage
  for (const opId of injectedOperations) {
    const contract = getOperationContract(opId);
    if (!contract) continue;

    for (const slot of contract.slots) {
      if (slot.requiredness === 'required' && !(slot.name in filledSlots)) {
        missingSlots.push({
          slot: slot.name,
          operationContract: opId,
          severity: 'blocking',
        });
      }
    }
  }

  // Map produced questions
  for (const q of producedQuestions) {
    // Find which contract this question came from
    for (const opId of injectedOperations) {
      const contract = getOperationContract(opId);
      if (!contract) continue;

      const matchingQ = contract.questionLibrary.find(
        (libQ) => libQ.resolvesSlots.includes(q.slot) || libQ.questionId === q.id
      );
      if (matchingQ) {
        questionsProduced.push({
          questionId: q.id,
          question: q.question,
          forSlot: q.slot,
          fromContract: opId,
        });
        break;
      }
    }
  }

  // Calculate coverage score
  let totalRequired = 0;
  let totalFilled = 0;

  for (const opId of injectedOperations) {
    const contract = getOperationContract(opId);
    if (!contract) continue;

    for (const slot of contract.slots) {
      if (slot.requiredness === 'required') {
        totalRequired++;
        if (slot.name in filledSlots) {
          totalFilled++;
        }
      }
    }
  }

  const coverageScore = totalRequired > 0 ? totalFilled / totalRequired : 1;

  // Generate summary
  const summary =
    missingSlots.length > 0
      ? `Missing ${missingSlots.length} required slot(s): ${missingSlots.map((s) => s.slot).join(', ')}`
      : 'All required slots filled';

  return {
    runId,
    routedContractTypes,
    injectedOperationContracts: injectedOperations,
    missingRequiredSlots: missingSlots,
    blockingQuestionsProduced: questionsProduced,
    conceptClassification,
    coverageScore,
    summary,
  };
}

// ============================================================================
// Validation Utilities
// ============================================================================

/**
 * Validate slot values against an operation contract
 */
export function validateSlotValues(
  operationId: string,
  slotValues: Record<string, unknown>
): {
  valid: boolean;
  errors: Array<{ slot: string; error: string }>;
  warnings: Array<{ slot: string; warning: string }>;
} {
  const contract = getOperationContract(operationId);
  if (!contract) {
    return { valid: false, errors: [{ slot: '', error: 'Unknown operation' }], warnings: [] };
  }

  const errors: Array<{ slot: string; error: string }> = [];
  const warnings: Array<{ slot: string; warning: string }> = [];

  for (const slot of contract.slots) {
    const value = slotValues[slot.name];

    // Check required slots
    if (slot.requiredness === 'required' && (value === undefined || value === null || value === '')) {
      errors.push({ slot: slot.name, error: `Required slot '${slot.name}' is missing` });
    }

    // Type validation (basic)
    if (value !== undefined && value !== null) {
      if (slot.typeHint === 'number' && typeof value !== 'number') {
        warnings.push({ slot: slot.name, warning: `Expected number for '${slot.name}'` });
      }
      if (slot.typeHint === 'list' && !Array.isArray(value)) {
        warnings.push({ slot: slot.name, warning: `Expected list for '${slot.name}'` });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// ============================================================================
// Export Types
// ============================================================================

export type {
  OperationContract,
  OperationSlot,
  BlockingQuestion,
  StateDiffMappingHint,
  OperationExample,
  ConceptClassification,
  ContractProvenance,
  ContractCoverageReport,
} from './operation-contracts.types';
