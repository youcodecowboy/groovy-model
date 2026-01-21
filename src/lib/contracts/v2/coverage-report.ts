/**
 * Contract Coverage Reporting
 *
 * Utilities for computing and storing contract coverage information for runs.
 * This enables reproducible diffs across evolving contracts.
 */

import type {
  ContractProvenance,
  ContractCoverageReport,
  ConceptClassification,
} from './operation-contracts.types';
import {
  getOperationContract,
  OPERATION_REGISTRY_VERSION,
  getAllOperationIds,
} from './operation-registry';
import { CONCEPT_PACKS_VERSION } from '../../context/concept-packs';
import type { InterpreterOutput, ContractDraft } from '../contract-draft';
import type { ContextBundle } from '../../context/types';

// ============================================================================
// Provenance Creation
// ============================================================================

/**
 * Create contract provenance from a context bundle
 */
export function createProvenanceFromBundle(bundle: ContextBundle): ContractProvenance {
  const versionsInjected: Record<string, string> = {};

  // Get versions from operation contracts
  for (const opId of bundle.operationContractsInjected || []) {
    const contract = getOperationContract(opId);
    if (contract) {
      versionsInjected[opId] = contract.version;
    }
  }

  // Add contract spec version if present
  if (bundle.routing?.contractType) {
    versionsInjected[`v1.${bundle.routing.contractType}`] = '1.0'; // v1 contracts
  }

  return {
    contractTypesInjected: bundle.routing?.contractType ? [bundle.routing.contractType] : [],
    contractVersionsInjected: versionsInjected,
    conceptsPackVersion: CONCEPT_PACKS_VERSION,
    operationContractsInjected: bundle.operationContractsInjected,
    injectedAt: new Date().toISOString(),
  };
}

/**
 * Create contract provenance from individual components
 */
export function createProvenance(options: {
  contractTypes: string[];
  operationContracts: string[];
  conceptPacks: string[];
}): ContractProvenance {
  const { contractTypes, operationContracts, conceptPacks } = options;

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
    conceptsPackVersion: CONCEPT_PACKS_VERSION,
    operationContractsInjected: operationContracts,
    injectedAt: new Date().toISOString(),
  };
}

// ============================================================================
// Coverage Computation
// ============================================================================

/**
 * Compute contract coverage from interpreter output
 */
export function computeCoverageFromInterpreterOutput(
  runId: string,
  interpreterOutput: InterpreterOutput,
  injectedOperations: string[]
): ContractCoverageReport {
  const missingSlots: ContractCoverageReport['missingRequiredSlots'] = [];
  const questionsProduced: ContractCoverageReport['blockingQuestionsProduced'] = [];

  // Collect all filled slots from drafts
  const filledSlots = new Set<string>();
  for (const draft of interpreterOutput.contractDrafts) {
    for (const slotName of Object.keys(draft.slotValues)) {
      if (draft.slotValues[slotName] !== null && draft.slotValues[slotName] !== undefined) {
        filledSlots.add(slotName);
      }
    }
  }

  // Check each injected operation for slot coverage
  for (const opId of injectedOperations) {
    const contract = getOperationContract(opId);
    if (!contract) continue;

    for (const slot of contract.slots) {
      if (slot.requiredness === 'required' && !filledSlots.has(slot.name)) {
        missingSlots.push({
          slot: slot.name,
          operationContract: opId,
          severity: 'blocking',
        });
      }
    }
  }

  // Map produced questions from drafts
  for (const draft of interpreterOutput.contractDrafts) {
    for (const q of draft.openQuestions) {
      // Find which contract this question relates to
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
  }

  // Get concept classification (prefer request-level, fall back to first draft)
  let conceptClassification: ConceptClassification | null = null;
  if (interpreterOutput.requestLevelClassification) {
    conceptClassification = interpreterOutput.requestLevelClassification;
  } else if (interpreterOutput.contractDrafts[0]?.conceptClassification) {
    conceptClassification = interpreterOutput.contractDrafts[0].conceptClassification;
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
        if (filledSlots.has(slot.name)) {
          totalFilled++;
        }
      }
    }
  }

  const coverageScore = totalRequired > 0 ? totalFilled / totalRequired : 1;

  // Generate summary
  let summary: string;
  if (missingSlots.length > 0) {
    summary = `Missing ${missingSlots.length} required slot(s): ${missingSlots.map((s) => s.slot).join(', ')}`;
  } else if (questionsProduced.length > 0) {
    summary = `All required slots filled. ${questionsProduced.length} question(s) generated.`;
  } else {
    summary = 'All required slots filled. Ready for planning.';
  }

  // Get routed contract types
  const routedContractTypes = interpreterOutput.contractDrafts.map((d) => d.contractType);

  return {
    runId,
    routedContractTypes: [...new Set(routedContractTypes)],
    injectedOperationContracts: injectedOperations,
    missingRequiredSlots: missingSlots,
    blockingQuestionsProduced: questionsProduced,
    conceptClassification,
    coverageScore,
    summary,
  };
}

/**
 * Compute coverage without full interpreter output (from slot values)
 */
export function computeCoverageFromSlots(
  runId: string,
  slotValues: Record<string, unknown>,
  contractTypes: string[],
  operationContracts: string[],
  questions: Array<{ id: string; question: string; slot: string }>,
  conceptClassification: ConceptClassification | null
): ContractCoverageReport {
  const missingSlots: ContractCoverageReport['missingRequiredSlots'] = [];
  const questionsProduced: ContractCoverageReport['blockingQuestionsProduced'] = [];

  // Check each operation for slot coverage
  for (const opId of operationContracts) {
    const contract = getOperationContract(opId);
    if (!contract) continue;

    for (const slot of contract.slots) {
      if (
        slot.requiredness === 'required' &&
        (slotValues[slot.name] === undefined || slotValues[slot.name] === null)
      ) {
        missingSlots.push({
          slot: slot.name,
          operationContract: opId,
          severity: 'blocking',
        });
      }
    }
  }

  // Map questions
  for (const q of questions) {
    for (const opId of operationContracts) {
      const contract = getOperationContract(opId);
      if (!contract) continue;

      const matchingQ = contract.questionLibrary.find((libQ) =>
        libQ.resolvesSlots.includes(q.slot)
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

  // Calculate coverage
  let totalRequired = 0;
  let totalFilled = 0;

  for (const opId of operationContracts) {
    const contract = getOperationContract(opId);
    if (!contract) continue;

    for (const slot of contract.slots) {
      if (slot.requiredness === 'required') {
        totalRequired++;
        if (slotValues[slot.name] !== undefined && slotValues[slot.name] !== null) {
          totalFilled++;
        }
      }
    }
  }

  const coverageScore = totalRequired > 0 ? totalFilled / totalRequired : 1;

  const summary =
    missingSlots.length > 0
      ? `Missing ${missingSlots.length} required slot(s): ${missingSlots.map((s) => s.slot).join(', ')}`
      : 'All required slots filled';

  return {
    runId,
    routedContractTypes: contractTypes,
    injectedOperationContracts: operationContracts,
    missingRequiredSlots: missingSlots,
    blockingQuestionsProduced: questionsProduced,
    conceptClassification,
    coverageScore,
    summary,
  };
}

// ============================================================================
// Coverage Analysis Utilities
// ============================================================================

/**
 * Get a summary of all available operation contracts for reference
 */
export function getOperationContractSummary(): Array<{
  operationId: string;
  concept: string;
  action: string;
  requiredSlots: string[];
  optionalSlots: string[];
  blockingQuestionCount: number;
}> {
  const allOps = getAllOperationIds();
  return allOps.map((opId) => {
    const contract = getOperationContract(opId);
    if (!contract) {
      return {
        operationId: opId,
        concept: 'unknown',
        action: 'unknown',
        requiredSlots: [],
        optionalSlots: [],
        blockingQuestionCount: 0,
      };
    }

    return {
      operationId: opId,
      concept: contract.concept,
      action: contract.action,
      requiredSlots: contract.slots.filter((s) => s.requiredness === 'required').map((s) => s.name),
      optionalSlots: contract.slots.filter((s) => s.requiredness !== 'required').map((s) => s.name),
      blockingQuestionCount: contract.questionLibrary.filter((q) => q.priority === 'blocking')
        .length,
    };
  });
}

/**
 * Compare two contract provenances to detect changes
 */
export function compareProvenances(
  oldProvenance: ContractProvenance | null,
  newProvenance: ContractProvenance
): {
  hasChanges: boolean;
  changes: Array<{
    type: 'added' | 'removed' | 'version_changed';
    contractId: string;
    oldVersion?: string;
    newVersion?: string;
  }>;
} {
  if (!oldProvenance) {
    return { hasChanges: true, changes: [] };
  }

  const changes: Array<{
    type: 'added' | 'removed' | 'version_changed';
    contractId: string;
    oldVersion?: string;
    newVersion?: string;
  }> = [];

  // Check operation contracts
  const oldOps = new Set(oldProvenance.operationContractsInjected || []);
  const newOps = new Set(newProvenance.operationContractsInjected || []);

  for (const opId of newOps) {
    if (!oldOps.has(opId)) {
      changes.push({ type: 'added', contractId: opId });
    }
  }

  for (const opId of oldOps) {
    if (!newOps.has(opId)) {
      changes.push({ type: 'removed', contractId: opId });
    }
  }

  // Check version changes
  for (const [contractId, newVersion] of Object.entries(newProvenance.contractVersionsInjected)) {
    const oldVersion = oldProvenance.contractVersionsInjected[contractId];
    if (oldVersion && oldVersion !== newVersion) {
      changes.push({
        type: 'version_changed',
        contractId,
        oldVersion,
        newVersion,
      });
    }
  }

  // Check concept pack version
  if (oldProvenance.conceptsPackVersion !== newProvenance.conceptsPackVersion) {
    changes.push({
      type: 'version_changed',
      contractId: 'concept_packs',
      oldVersion: oldProvenance.conceptsPackVersion,
      newVersion: newProvenance.conceptsPackVersion,
    });
  }

  return {
    hasChanges: changes.length > 0,
    changes,
  };
}

// ============================================================================
// Export helpers
// ============================================================================

export {
  OPERATION_REGISTRY_VERSION,
  CONCEPT_PACKS_VERSION,
};
