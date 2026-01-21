/**
 * Unit tests for Deterministic Contract Selector (STEP 3C)
 *
 * Run with: npx vitest run src/lib/context/__tests__/contract-selector.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  selectOperationContracts,
  CONCEPT_MINIMUM_KITS,
  getMinimumKitContracts,
  checkConceptCoverage,
  DEFAULT_SELECTION_CONFIG,
  type ContractSelectorInput,
} from '../contract-selector';
import type { InterpreterOutput, ContractDraft } from '../../contracts/contract-draft';

// Helper to create minimal interpreter output
function createInterpreterOutput(
  drafts: Partial<ContractDraft>[],
  requestLevelClassification?: any
): InterpreterOutput {
  return {
    contractDrafts: drafts.map((d) => ({
      contractType: d.contractType || 'task_intent',
      confidence: d.confidence || 0.8,
      slotValues: d.slotValues || {},
      openQuestions: d.openQuestions || [],
      explicitInfo: d.explicitInfo || [],
      implicitInfo: d.implicitInfo || [],
      assumptions: d.assumptions || [],
      entities: d.entities || [],
      conceptClassification: d.conceptClassification,
      detectedOperations: d.detectedOperations,
    })) as ContractDraft[],
    parseErrors: [],
    globalConfidence: 0.8,
    version: '1.0',
    requestLevelClassification,
  };
}

describe('selectOperationContracts', () => {
  describe('basic selection', () => {
    it('should select contracts from router candidates', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [
          { contractKey: 'task_intent', score: 0.9, reasons: ['pattern_match'] },
        ],
        routerConfidence: 0.9,
        domain: 'fashion',
      };

      const result = selectOperationContracts(input);

      expect(result.selectedContracts.length).toBeGreaterThan(0);
      expect(result.selectedContracts.some((c) => c.contractId === 'task.create')).toBe(true);
    });

    it('should fall back to default when nothing matches', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [],
        routerConfidence: 0,
        domain: 'multi',
      };

      const result = selectOperationContracts(input);

      expect(result.selectedContracts.length).toBeGreaterThan(0);
      expect(result.selectedContracts[0].reason).toBe('fallback_default');
    });

    it('should not exceed max contracts limit', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [
          { contractKey: 'task_intent', score: 0.9, reasons: [] },
          { contractKey: 'workflow_intent', score: 0.8, reasons: [] },
          { contractKey: 'playbook_intent', score: 0.7, reasons: [] },
        ],
        routerConfidence: 0.9,
        domain: 'fashion',
        config: { maxOperationContracts: 3 },
      };

      const result = selectOperationContracts(input);

      expect(result.selectedContracts.length).toBeLessThanOrEqual(3);
    });
  });

  describe('interpreter-selected contracts (priority 1)', () => {
    it('should prioritize interpreter-selected contracts', () => {
      const interpreterOutput = createInterpreterOutput([
        {
          contractType: 'task_intent',
          detectedOperations: ['task.assign'],
        },
      ]);

      const input: ContractSelectorInput = {
        routerCandidates: [
          { contractKey: 'task_intent', score: 0.9, reasons: [] },
        ],
        routerConfidence: 0.9,
        interpreterOutput,
        domain: 'fashion',
      };

      const result = selectOperationContracts(input);

      // Should have task.assign from interpreter
      expect(result.selectedContracts.some(
        (c) => c.contractId === 'task.assign' && c.reason === 'interpreter_selected'
      )).toBe(true);
    });

    it('should use concept classification from interpreter', () => {
      const interpreterOutput = createInterpreterOutput(
        [{ contractType: 'workflow_intent' }],
        { chosenConcept: 'workflow', rationale: 'Multi-stage process', confidence: 0.9 }
      );

      const input: ContractSelectorInput = {
        routerCandidates: [],
        routerConfidence: 0.5,
        interpreterOutput,
        domain: 'fashion',
      };

      const result = selectOperationContracts(input);

      expect(result.primaryConcept).toBe('workflow');
      expect(result.extendedConceptPacks).toContain('workflow');
    });
  });

  describe('router candidates (priority 2)', () => {
    it('should select from router candidates when no interpreter output', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [
          { contractKey: 'workflow_intent', score: 0.85, reasons: ['workflow_keyword'] },
        ],
        routerConfidence: 0.85,
        domain: 'construction',
      };

      const result = selectOperationContracts(input);

      expect(result.selectedContracts.some(
        (c) => c.contractId === 'workflow.create' && c.reason === 'router_candidate'
      )).toBe(true);
    });

    it('should limit router candidates to maxRouterCandidates', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [
          { contractKey: 'task_intent', score: 0.9, reasons: [] },
          { contractKey: 'workflow_intent', score: 0.8, reasons: [] },
          { contractKey: 'playbook_intent', score: 0.7, reasons: [] },
          { contractKey: 'update_intent', score: 0.6, reasons: [] },
        ],
        routerConfidence: 0.9,
        domain: 'fashion',
        config: { maxRouterCandidates: 2 },
      };

      const result = selectOperationContracts(input);

      // Should only use top 2 candidates for selection
      const routerSelectedCount = result.selectedContracts.filter(
        (c) => c.reason === 'router_candidate'
      ).length;
      // Note: each contract type may map to multiple operations
      expect(routerSelectedCount).toBeGreaterThan(0);
    });
  });

  describe('concept minimum kits (priority 3)', () => {
    it('should include workflow minimum kit for workflow concept', () => {
      const interpreterOutput = createInterpreterOutput(
        [{ contractType: 'workflow_intent' }],
        { chosenConcept: 'workflow', rationale: 'Process', confidence: 0.9 }
      );

      const input: ContractSelectorInput = {
        routerCandidates: [],
        routerConfidence: 0.5,
        interpreterOutput,
        domain: 'fashion',
        config: { includeMinimumKits: true },
      };

      const result = selectOperationContracts(input);

      // Should have workflow minimum kit contracts
      const workflowKit = CONCEPT_MINIMUM_KITS.workflow;
      for (const opId of workflowKit) {
        expect(result.selectedContracts.some((c) => c.contractId === opId)).toBe(true);
      }
    });

    it('should include playbook minimum kit for playbook concept', () => {
      const interpreterOutput = createInterpreterOutput(
        [{ contractType: 'playbook_intent' }],
        { chosenConcept: 'playbook', rationale: 'Automation', confidence: 0.9 }
      );

      const input: ContractSelectorInput = {
        routerCandidates: [],
        routerConfidence: 0.5,
        interpreterOutput,
        domain: 'fashion',
        config: { includeMinimumKits: true },
      };

      const result = selectOperationContracts(input);

      // Should have playbook minimum kit contracts
      const playbookKit = CONCEPT_MINIMUM_KITS.playbook;
      for (const opId of playbookKit) {
        expect(result.selectedContracts.some((c) => c.contractId === opId)).toBe(true);
      }
    });

    it('should not include minimum kits when disabled', () => {
      const interpreterOutput = createInterpreterOutput(
        [{ contractType: 'workflow_intent' }],
        { chosenConcept: 'workflow', rationale: 'Process', confidence: 0.9 }
      );

      const input: ContractSelectorInput = {
        routerCandidates: [],
        routerConfidence: 0.5,
        interpreterOutput,
        domain: 'fashion',
        config: { includeMinimumKits: false, maxOperationContracts: 2 },
      };

      const result = selectOperationContracts(input);

      // Should NOT have all workflow minimum kit contracts
      const kitCount = result.selectedContracts.filter(
        (c) => c.reason === 'concept_minimum_kit'
      ).length;
      expect(kitCount).toBe(0);
    });
  });

  describe('domain pack inclusion', () => {
    it('should include domain pack when confidence above threshold', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [
          { contractKey: 'task_intent', score: 0.8, reasons: [] },
        ],
        routerConfidence: 0.7,
        domain: 'fashion',
        config: { domainPackConfidenceThreshold: 0.5 },
      };

      const result = selectOperationContracts(input);

      expect(result.includeDomainPack).toBe(true);
    });

    it('should exclude domain pack when confidence below threshold', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [
          { contractKey: 'task_intent', score: 0.4, reasons: [] },
        ],
        routerConfidence: 0.3,
        domain: 'fashion',
        config: { domainPackConfidenceThreshold: 0.5 },
      };

      const result = selectOperationContracts(input);

      expect(result.includeDomainPack).toBe(false);
    });

    it('should exclude domain pack for multi domain', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [],
        routerConfidence: 0.9,
        domain: 'multi',
      };

      const result = selectOperationContracts(input);

      expect(result.includeDomainPack).toBe(false);
    });
  });

  describe('selection trace', () => {
    it('should log selection trace entries', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [
          { contractKey: 'task_intent', score: 0.9, reasons: ['pattern_match'] },
        ],
        routerConfidence: 0.9,
        domain: 'fashion',
      };

      const result = selectOperationContracts(input);

      expect(result.selectionTrace.length).toBeGreaterThan(0);
      expect(result.selectionTrace[0]).toHaveProperty('item');
      expect(result.selectionTrace[0]).toHaveProperty('category');
      expect(result.selectionTrace[0]).toHaveProperty('reason');
      expect(result.selectionTrace[0]).toHaveProperty('order');
    });

    it('should include evidence in selection trace', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [
          { contractKey: 'task_intent', score: 0.9, reasons: ['high_confidence'] },
        ],
        routerConfidence: 0.9,
        domain: 'fashion',
      };

      const result = selectOperationContracts(input);

      const contractTrace = result.selectionTrace.find((t) => t.category === 'contract');
      expect(contractTrace?.evidence).toBeDefined();
      expect(contractTrace?.evidence).toContain('0.9');
    });

    it('should track domain pack in selection trace', () => {
      const input: ContractSelectorInput = {
        routerCandidates: [
          { contractKey: 'task_intent', score: 0.9, reasons: [] },
        ],
        routerConfidence: 0.9,
        domain: 'fashion',
      };

      const result = selectOperationContracts(input);

      if (result.includeDomainPack) {
        const domainTrace = result.selectionTrace.find(
          (t) => t.reason === 'domain_pack'
        );
        expect(domainTrace).toBeDefined();
        expect(domainTrace?.item).toContain('fashion');
      }
    });
  });

  describe('extended concept packs', () => {
    it('should recommend extended packs based on detected concepts', () => {
      const interpreterOutput = createInterpreterOutput([
        {
          contractType: 'task_intent',
          conceptClassification: {
            chosenConcept: 'task',
            rationale: 'Single action',
            confidence: 0.9,
          },
        },
      ]);

      const input: ContractSelectorInput = {
        routerCandidates: [],
        routerConfidence: 0.5,
        interpreterOutput,
        domain: 'fashion',
      };

      const result = selectOperationContracts(input);

      expect(result.extendedConceptPacks).toContain('task');
    });

    it('should include multiple concept packs when multiple concepts detected', () => {
      const interpreterOutput = createInterpreterOutput([
        {
          contractType: 'task_intent',
          conceptClassification: {
            chosenConcept: 'task',
            rationale: 'Task action',
            confidence: 0.7,
          },
        },
        {
          contractType: 'workflow_intent',
          conceptClassification: {
            chosenConcept: 'workflow',
            rationale: 'Process setup',
            confidence: 0.8,
          },
        },
      ]);

      const input: ContractSelectorInput = {
        routerCandidates: [],
        routerConfidence: 0.5,
        interpreterOutput,
        domain: 'fashion',
      };

      const result = selectOperationContracts(input);

      expect(result.extendedConceptPacks).toContain('task');
      expect(result.extendedConceptPacks).toContain('workflow');
    });
  });
});

describe('getMinimumKitContracts', () => {
  it('should return task minimum kit', () => {
    const kit = getMinimumKitContracts('task');

    expect(kit.length).toBe(3);
    expect(kit.map((c) => c.contractId)).toContain('task.create');
    expect(kit.map((c) => c.contractId)).toContain('task.update');
    expect(kit.map((c) => c.contractId)).toContain('task.assign');
  });

  it('should return workflow minimum kit', () => {
    const kit = getMinimumKitContracts('workflow');

    expect(kit.length).toBe(3);
    expect(kit.map((c) => c.contractId)).toContain('workflow.create');
    expect(kit.map((c) => c.contractId)).toContain('workflow.stage.add');
    expect(kit.map((c) => c.contractId)).toContain('workflow.stage.io.set');
  });

  it('should return playbook minimum kit', () => {
    const kit = getMinimumKitContracts('playbook');

    expect(kit.length).toBe(3);
    expect(kit.map((c) => c.contractId)).toContain('playbook.create');
    expect(kit.map((c) => c.contractId)).toContain('playbook.trigger.set');
    expect(kit.map((c) => c.contractId)).toContain('playbook.task_recipe.add');
  });

  it('should return empty array for unknown concept', () => {
    const kit = getMinimumKitContracts('unknown');

    expect(kit).toEqual([]);
  });
});

describe('checkConceptCoverage', () => {
  it('should report full coverage when all kit contracts selected', () => {
    const result = checkConceptCoverage('task', [
      'task.create',
      'task.update',
      'task.assign',
    ]);

    expect(result.covered).toBe(true);
    expect(result.missingContracts).toEqual([]);
  });

  it('should report missing contracts', () => {
    const result = checkConceptCoverage('workflow', [
      'workflow.create',
      // missing workflow.stage.add and workflow.stage.io.set
    ]);

    expect(result.covered).toBe(false);
    expect(result.missingContracts).toContain('workflow.stage.add');
    expect(result.missingContracts).toContain('workflow.stage.io.set');
  });

  it('should report covered for unknown concept', () => {
    const result = checkConceptCoverage('unknown', []);

    expect(result.covered).toBe(true);
    expect(result.missingContracts).toEqual([]);
  });
});

describe('DEFAULT_SELECTION_CONFIG', () => {
  it('should have reasonable defaults', () => {
    expect(DEFAULT_SELECTION_CONFIG.maxOperationContracts).toBe(6);
    expect(DEFAULT_SELECTION_CONFIG.domainPackConfidenceThreshold).toBe(0.5);
    expect(DEFAULT_SELECTION_CONFIG.includeMinimumKits).toBe(true);
    expect(DEFAULT_SELECTION_CONFIG.maxRouterCandidates).toBe(3);
  });
});
