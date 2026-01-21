/**
 * Deterministic Contract Selector
 *
 * Selects operation contracts based on deterministic rules (no LLM).
 * Priority order:
 * 1. Interpreter-selected contracts (explicit from ContractDrafts)
 * 2. Router candidates (top N by score)
 * 3. Concept minimum kits (for workflow/playbook)
 *
 * STEP 3C: No LLM involvement in selection.
 */

import type {
  SelectedContract,
  SelectionTraceEntry,
  SelectionReason,
  RoutingCandidate,
} from './injection-plan';
import type { InterpreterOutput, ContractDraft } from '../contracts/contract-draft';
import {
  getOperationContract,
  getOperationsForConcept,
  OPERATION_REGISTRY_VERSION,
} from '../contracts/v2/operation-registry';

// ============================================================================
// Configuration
// ============================================================================

export interface ContractSelectionConfig {
  /** Maximum number of operation contracts to inject (sanity limit, not token cap) */
  maxOperationContracts: number;
  /** Router confidence threshold for including domain pack */
  domainPackConfidenceThreshold: number;
  /** Whether to include concept minimum kits */
  includeMinimumKits: boolean;
  /** Maximum router candidates to consider */
  maxRouterCandidates: number;
}

export const DEFAULT_SELECTION_CONFIG: ContractSelectionConfig = {
  maxOperationContracts: 6,
  domainPackConfidenceThreshold: 0.5,
  includeMinimumKits: true,
  maxRouterCandidates: 3,
};

// ============================================================================
// Concept Minimum Kits
// ============================================================================

/**
 * Minimum operation contracts needed for each concept to have complete coverage
 */
export const CONCEPT_MINIMUM_KITS: Record<string, string[]> = {
  task: ['task.create', 'task.update', 'task.assign'],
  workflow: ['workflow.create', 'workflow.stage.add', 'workflow.stage.io.set'],
  playbook: ['playbook.create', 'playbook.trigger.set', 'playbook.task_recipe.add'],
};

// ============================================================================
// Selection Result
// ============================================================================

export interface ContractSelectionResult {
  /** Selected contracts with reasons */
  selectedContracts: SelectedContract[];
  /** Selection trace for debugging */
  selectionTrace: SelectionTraceEntry[];
  /** Whether domain pack should be included */
  includeDomainPack: boolean;
  /** Detected primary concept (task/workflow/playbook) */
  primaryConcept: string | null;
  /** Extended concept packs to include */
  extendedConceptPacks: ('task' | 'workflow' | 'playbook')[];
}

// ============================================================================
// Selector Input
// ============================================================================

export interface ContractSelectorInput {
  /** Router candidates from routing stage */
  routerCandidates: RoutingCandidate[];
  /** Router confidence */
  routerConfidence: number;
  /** Interpreter output (if available) */
  interpreterOutput?: InterpreterOutput;
  /** Domain from routing */
  domain: string;
  /** Configuration overrides */
  config?: Partial<ContractSelectionConfig>;
}

// ============================================================================
// Main Selection Function
// ============================================================================

/**
 * Select operation contracts using deterministic rules
 *
 * Priority:
 * 1. Interpreter-selected (from ContractDrafts)
 * 2. Router candidates (top N)
 * 3. Concept minimum kits (if enabled)
 */
export function selectOperationContracts(input: ContractSelectorInput): ContractSelectionResult {
  const config: ContractSelectionConfig = {
    ...DEFAULT_SELECTION_CONFIG,
    ...input.config,
  };

  const selectedContracts: SelectedContract[] = [];
  const selectionTrace: SelectionTraceEntry[] = [];
  const selectedIds = new Set<string>();
  let traceOrder = 0;

  // Helper to add a contract if not already selected
  const addContract = (
    contractId: string,
    reason: SelectionReason,
    evidence?: string
  ): boolean => {
    if (selectedIds.has(contractId)) {
      return false;
    }
    if (selectedContracts.length >= config.maxOperationContracts) {
      return false;
    }

    const contract = getOperationContract(contractId);
    if (!contract) {
      return false;
    }

    selectedIds.add(contractId);
    selectedContracts.push({
      contractId,
      contractKey: contractId,
      version: contract.version,
      reason,
      evidence,
    });

    selectionTrace.push({
      item: contractId,
      category: 'contract',
      reason,
      evidence,
      order: traceOrder++,
    });

    return true;
  };

  // Detect primary concept from interpreter output
  let primaryConcept: string | null = null;
  const detectedConcepts = new Set<string>();

  // =========================================================================
  // PRIORITY 1: Interpreter-selected contracts
  // =========================================================================
  if (input.interpreterOutput) {
    // Check request-level classification
    if (input.interpreterOutput.requestLevelClassification?.chosenConcept) {
      primaryConcept = input.interpreterOutput.requestLevelClassification.chosenConcept;
      detectedConcepts.add(primaryConcept);
    }

    // Check each draft for explicit operations and concept classification
    for (const draft of input.interpreterOutput.contractDrafts) {
      // Extract concept from draft's concept classification
      if (draft.conceptClassification?.chosenConcept) {
        detectedConcepts.add(draft.conceptClassification.chosenConcept);
        if (!primaryConcept) {
          primaryConcept = draft.conceptClassification.chosenConcept;
        }
      }

      // Extract explicitly detected operations from draft
      if (draft.detectedOperations && draft.detectedOperations.length > 0) {
        for (const opId of draft.detectedOperations) {
          addContract(
            opId,
            'interpreter_selected',
            `Explicitly detected in draft: ${draft.contractType}`
          );
        }
      }

      // Map contract type to operation contracts
      const contractTypeToOperations = mapContractTypeToOperations(draft.contractType);
      for (const opId of contractTypeToOperations) {
        addContract(
          opId,
          'interpreter_selected',
          `Mapped from contract type: ${draft.contractType}`
        );
      }
    }
  }

  // =========================================================================
  // PRIORITY 2: Router candidates
  // =========================================================================
  const sortedCandidates = [...input.routerCandidates]
    .sort((a, b) => b.score - a.score)
    .slice(0, config.maxRouterCandidates);

  for (const candidate of sortedCandidates) {
    // Router candidates are contract types, not operation IDs
    // Map contract type to relevant operations
    const operationIds = mapContractTypeToOperations(candidate.contractKey);
    for (const opId of operationIds) {
      addContract(
        opId,
        'router_candidate',
        `Router score: ${candidate.score.toFixed(2)}, reasons: ${candidate.reasons.join(', ')}`
      );
    }

    // Also detect concept from contract type
    const concept = detectConceptFromContractType(candidate.contractKey);
    if (concept) {
      detectedConcepts.add(concept);
      if (!primaryConcept) {
        primaryConcept = concept;
      }
    }
  }

  // =========================================================================
  // PRIORITY 3: Concept minimum kits
  // =========================================================================
  if (config.includeMinimumKits && detectedConcepts.size > 0) {
    for (const concept of detectedConcepts) {
      const minimumKit = CONCEPT_MINIMUM_KITS[concept];
      if (minimumKit) {
        for (const opId of minimumKit) {
          addContract(opId, 'concept_minimum_kit', `Required for ${concept} concept coverage`);
        }
      }
    }
  }

  // =========================================================================
  // FALLBACK: If nothing selected, add default task operations
  // =========================================================================
  if (selectedContracts.length === 0) {
    addContract('task.create', 'fallback_default', 'No contracts matched, using default');
  }

  // =========================================================================
  // Determine if domain pack should be included
  // =========================================================================
  const includeDomainPack =
    input.domain !== 'multi' && input.routerConfidence >= config.domainPackConfidenceThreshold;

  // Add domain pack to trace if included
  if (includeDomainPack) {
    selectionTrace.push({
      item: `domain_pack:${input.domain}`,
      category: 'pack',
      reason: 'domain_pack',
      evidence: `Router confidence ${input.routerConfidence.toFixed(2)} >= threshold ${config.domainPackConfidenceThreshold}`,
      order: traceOrder++,
    });
  }

  // =========================================================================
  // Determine extended concept packs
  // =========================================================================
  const extendedConceptPacks: ('task' | 'workflow' | 'playbook')[] = [];
  if (detectedConcepts.has('task')) extendedConceptPacks.push('task');
  if (detectedConcepts.has('workflow')) extendedConceptPacks.push('workflow');
  if (detectedConcepts.has('playbook')) extendedConceptPacks.push('playbook');

  return {
    selectedContracts,
    selectionTrace,
    includeDomainPack,
    primaryConcept,
    extendedConceptPacks,
  };
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Map a contract type (e.g., 'task_intent') to relevant operation IDs
 */
function mapContractTypeToOperations(contractType: string): string[] {
  const mapping: Record<string, string[]> = {
    task_intent: ['task.create'],
    workflow_intent: ['workflow.create'],
    playbook_intent: ['playbook.create'],
    update_intent: ['task.update', 'workflow.update', 'playbook.update'],
    delete_intent: [],
    reassign_intent: ['task.assign'],
    status_query: [],
    search_query: [],
    report_query: [],
    exception_intent: [],
    escalation_intent: [],
    clarification_intent: [],
    undo_intent: [],
  };

  return mapping[contractType] || [];
}

/**
 * Detect concept from contract type
 */
function detectConceptFromContractType(contractType: string): string | null {
  if (contractType.includes('task') || contractType === 'reassign_intent') {
    return 'task';
  }
  if (contractType.includes('workflow')) {
    return 'workflow';
  }
  if (contractType.includes('playbook')) {
    return 'playbook';
  }
  return null;
}

/**
 * Get contracts for a specific concept's minimum kit
 */
export function getMinimumKitContracts(concept: string): SelectedContract[] {
  const kit = CONCEPT_MINIMUM_KITS[concept];
  if (!kit) return [];

  return kit.map((opId) => {
    const contract = getOperationContract(opId);
    return {
      contractId: opId,
      contractKey: opId,
      version: contract?.version || OPERATION_REGISTRY_VERSION,
      reason: 'concept_minimum_kit' as SelectionReason,
      evidence: `Required for ${concept} concept coverage`,
    };
  });
}

/**
 * Check if a contract selection covers all required slots for a concept
 */
export function checkConceptCoverage(
  concept: string,
  selectedContractIds: string[]
): {
  covered: boolean;
  missingContracts: string[];
} {
  const minimumKit = CONCEPT_MINIMUM_KITS[concept];
  if (!minimumKit) {
    return { covered: true, missingContracts: [] };
  }

  const selectedSet = new Set(selectedContractIds);
  const missingContracts = minimumKit.filter((opId) => !selectedSet.has(opId));

  return {
    covered: missingContracts.length === 0,
    missingContracts,
  };
}
