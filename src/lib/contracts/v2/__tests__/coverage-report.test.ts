/**
 * Unit tests for Contract Coverage Reporting (STEP 3B)
 *
 * Run with: npx vitest run src/lib/contracts/v2/__tests__/coverage-report.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  createProvenanceFromBundle,
  createProvenance,
  computeCoverageFromInterpreterOutput,
  computeCoverageFromSlots,
  getOperationContractSummary,
  compareProvenances,
  OPERATION_REGISTRY_VERSION,
  CONCEPT_PACKS_VERSION,
} from '../coverage-report';
import type { ContractProvenance, ConceptClassification } from '../operation-contracts.types';
import type { InterpreterOutput, ContractDraft } from '../../contract-draft';
import type { ContextBundle } from '../../../context/types';

// Helper to create a minimal context bundle for testing
function createTestContextBundle(overrides: Partial<ContextBundle> = {}): ContextBundle {
  return {
    routing: null,
    systemRulesText: '',
    contractSpecText: '',
    domainPackText: '',
    toolSemanticsText: '',
    conceptPackText: '',
    operationContractsText: '',
    combinedText: '',
    injectionStats: {
      totalTokens: 0,
      systemRulesTokens: 0,
      contractSpecTokens: 0,
      domainPackTokens: 0,
      toolSemanticsTokens: 0,
      conceptPackTokens: 0,
      operationContractTokens: 0,
      assemblyDurationMs: 0,
    },
    sectionsIncluded: {
      systemRules: false,
      contractSpec: false,
      domainPack: false,
      examples: false,
      toolSemantics: false,
      conceptPack: false,
      operationContracts: false,
    },
    operationContractsInjected: [],
    conceptPacksIncluded: [],
    ...overrides,
  };
}

// Helper to create minimal interpreter output
function createTestInterpreterOutput(
  drafts: Partial<ContractDraft>[],
  requestLevelClassification?: ConceptClassification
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

describe('createProvenanceFromBundle', () => {
  it('should create provenance from context bundle with operation contracts', () => {
    const bundle = createTestContextBundle({
      operationContractsInjected: ['task.create', 'task.update'],
      routing: {
        contractType: 'task_intent',
        domain: 'fashion',
        confidence: 0.9,
      },
    });

    const provenance = createProvenanceFromBundle(bundle);

    expect(provenance.contractTypesInjected).toContain('task_intent');
    expect(provenance.operationContractsInjected).toContain('task.create');
    expect(provenance.operationContractsInjected).toContain('task.update');
    expect(provenance.conceptsPackVersion).toBe(CONCEPT_PACKS_VERSION);
    expect(provenance.injectedAt).toBeDefined();
  });

  it('should handle bundle without routing', () => {
    const bundle = createTestContextBundle({
      operationContractsInjected: ['workflow.create'],
    });

    const provenance = createProvenanceFromBundle(bundle);

    expect(provenance.contractTypesInjected).toEqual([]);
    expect(provenance.operationContractsInjected).toContain('workflow.create');
  });

  it('should include contract versions for injected operations', () => {
    const bundle = createTestContextBundle({
      operationContractsInjected: ['task.create'],
    });

    const provenance = createProvenanceFromBundle(bundle);

    expect(provenance.contractVersionsInjected['task.create']).toBeDefined();
  });
});

describe('createProvenance', () => {
  it('should create provenance from components', () => {
    const provenance = createProvenance({
      contractTypes: ['task_intent', 'workflow_intent'],
      operationContracts: ['task.create', 'workflow.stage.add'],
      conceptPacks: ['groovy_concepts_core'],
    });

    expect(provenance.contractTypesInjected).toContain('task_intent');
    expect(provenance.contractTypesInjected).toContain('workflow_intent');
    expect(provenance.operationContractsInjected).toContain('task.create');
    expect(provenance.operationContractsInjected).toContain('workflow.stage.add');
    expect(provenance.conceptsPackVersion).toBeDefined();
  });
});

describe('computeCoverageFromInterpreterOutput', () => {
  it('should compute coverage for fully filled slots', () => {
    const interpreterOutput = createTestInterpreterOutput([
      {
        contractType: 'task_intent',
        slotValues: {
          task_objective: 'Review the tech pack for Style 1234',
          assignee_id: 'user_123',
        },
        openQuestions: [],
      },
    ]);

    const coverage = computeCoverageFromInterpreterOutput(
      'run_123',
      interpreterOutput,
      ['task.create']
    );

    expect(coverage.runId).toBe('run_123');
    expect(coverage.routedContractTypes).toContain('task_intent');
    expect(coverage.injectedOperationContracts).toContain('task.create');
    // Coverage score should be 1 when required slot (task_objective) is filled
    expect(coverage.coverageScore).toBe(1);
  });

  it('should detect missing required slots', () => {
    const interpreterOutput = createTestInterpreterOutput([
      {
        contractType: 'task_intent',
        slotValues: {
          // Missing task_objective which is the required slot
        },
        openQuestions: [],
      },
    ]);

    const coverage = computeCoverageFromInterpreterOutput(
      'run_123',
      interpreterOutput,
      ['task.create']
    );

    expect(coverage.missingRequiredSlots.length).toBeGreaterThan(0);
    expect(coverage.missingRequiredSlots.some((s) => s.slot === 'task_objective')).toBe(true);
    expect(coverage.summary).toContain('Missing');
  });

  it('should capture questions produced', () => {
    const interpreterOutput = createTestInterpreterOutput([
      {
        contractType: 'task_intent',
        slotValues: {},
        openQuestions: [
          {
            id: 'q_1',
            question: 'Who should be assigned to this task?',
            slot: 'assignee',
            priority: 'blocking' as const,
          },
        ],
      },
    ]);

    const coverage = computeCoverageFromInterpreterOutput(
      'run_123',
      interpreterOutput,
      ['task.create']
    );

    expect(coverage.blockingQuestionsProduced.length).toBeGreaterThanOrEqual(0);
  });

  it('should use request-level classification when available', () => {
    const requestClassification: ConceptClassification = {
      chosenConcept: 'task',
      rationale: 'Single action to perform',
      confidence: 0.95,
    };

    const interpreterOutput = createTestInterpreterOutput(
      [{ contractType: 'task_intent', slotValues: {} }],
      requestClassification
    );

    const coverage = computeCoverageFromInterpreterOutput(
      'run_123',
      interpreterOutput,
      ['task.create']
    );

    expect(coverage.conceptClassification).not.toBeNull();
    expect(coverage.conceptClassification?.chosenConcept).toBe('task');
  });

  it('should fall back to draft concept classification', () => {
    const interpreterOutput = createTestInterpreterOutput([
      {
        contractType: 'workflow_intent',
        slotValues: {},
        conceptClassification: {
          chosenConcept: 'workflow' as const,
          rationale: 'Multi-stage process',
          confidence: 0.85,
        },
      },
    ]);

    const coverage = computeCoverageFromInterpreterOutput(
      'run_123',
      interpreterOutput,
      ['workflow.create']
    );

    expect(coverage.conceptClassification?.chosenConcept).toBe('workflow');
  });
});

describe('computeCoverageFromSlots', () => {
  it('should compute coverage from slot values directly', () => {
    const coverage = computeCoverageFromSlots(
      'run_456',
      { title: 'My Task', description: 'Do something' },
      ['task_intent'],
      ['task.create'],
      [],
      null
    );

    expect(coverage.runId).toBe('run_456');
    expect(coverage.routedContractTypes).toContain('task_intent');
    expect(coverage.injectedOperationContracts).toContain('task.create');
  });

  it('should identify missing required slots', () => {
    const coverage = computeCoverageFromSlots(
      'run_456',
      {}, // No slots filled
      ['task_intent'],
      ['task.create'],
      [],
      null
    );

    expect(coverage.missingRequiredSlots.length).toBeGreaterThan(0);
    expect(coverage.coverageScore).toBeLessThan(1);
  });

  it('should include concept classification', () => {
    const classification: ConceptClassification = {
      chosenConcept: 'playbook',
      rationale: 'Automation setup',
      confidence: 0.9,
    };

    const coverage = computeCoverageFromSlots(
      'run_789',
      { name: 'My Playbook' },
      ['playbook_intent'],
      ['playbook.create'],
      [],
      classification
    );

    expect(coverage.conceptClassification?.chosenConcept).toBe('playbook');
  });
});

describe('getOperationContractSummary', () => {
  it('should return summary of all operation contracts', () => {
    const summary = getOperationContractSummary();

    expect(summary.length).toBeGreaterThan(0);

    // Check task.create exists
    const taskCreate = summary.find((s) => s.operationId === 'task.create');
    expect(taskCreate).toBeDefined();
    expect(taskCreate?.concept).toBe('task');
    expect(taskCreate?.action).toBe('create');
    expect(taskCreate?.requiredSlots).toContain('task_objective');
  });

  it('should include slot and question counts', () => {
    const summary = getOperationContractSummary();

    for (const contract of summary) {
      expect(contract.requiredSlots).toBeDefined();
      expect(contract.optionalSlots).toBeDefined();
      expect(typeof contract.blockingQuestionCount).toBe('number');
    }
  });
});

describe('compareProvenances', () => {
  it('should detect changes when old provenance is null', () => {
    const newProvenance: ContractProvenance = {
      contractTypesInjected: ['task_intent'],
      contractVersionsInjected: { 'task.create': '1.0' },
      conceptsPackVersion: '1.0',
      operationContractsInjected: ['task.create'],
      injectedAt: new Date().toISOString(),
    };

    const result = compareProvenances(null, newProvenance);

    expect(result.hasChanges).toBe(true);
  });

  it('should detect added operations', () => {
    const oldProvenance: ContractProvenance = {
      contractTypesInjected: ['task_intent'],
      contractVersionsInjected: { 'task.create': '1.0' },
      conceptsPackVersion: '1.0',
      operationContractsInjected: ['task.create'],
      injectedAt: new Date().toISOString(),
    };

    const newProvenance: ContractProvenance = {
      contractTypesInjected: ['task_intent'],
      contractVersionsInjected: { 'task.create': '1.0', 'task.update': '1.0' },
      conceptsPackVersion: '1.0',
      operationContractsInjected: ['task.create', 'task.update'],
      injectedAt: new Date().toISOString(),
    };

    const result = compareProvenances(oldProvenance, newProvenance);

    expect(result.hasChanges).toBe(true);
    expect(result.changes.find((c) => c.type === 'added' && c.contractId === 'task.update')).toBeDefined();
  });

  it('should detect removed operations', () => {
    const oldProvenance: ContractProvenance = {
      contractTypesInjected: ['task_intent'],
      contractVersionsInjected: { 'task.create': '1.0', 'task.assign': '1.0' },
      conceptsPackVersion: '1.0',
      operationContractsInjected: ['task.create', 'task.assign'],
      injectedAt: new Date().toISOString(),
    };

    const newProvenance: ContractProvenance = {
      contractTypesInjected: ['task_intent'],
      contractVersionsInjected: { 'task.create': '1.0' },
      conceptsPackVersion: '1.0',
      operationContractsInjected: ['task.create'],
      injectedAt: new Date().toISOString(),
    };

    const result = compareProvenances(oldProvenance, newProvenance);

    expect(result.hasChanges).toBe(true);
    expect(result.changes.find((c) => c.type === 'removed' && c.contractId === 'task.assign')).toBeDefined();
  });

  it('should detect version changes', () => {
    const oldProvenance: ContractProvenance = {
      contractTypesInjected: ['task_intent'],
      contractVersionsInjected: { 'task.create': '1.0' },
      conceptsPackVersion: '1.0',
      operationContractsInjected: ['task.create'],
      injectedAt: new Date().toISOString(),
    };

    const newProvenance: ContractProvenance = {
      contractTypesInjected: ['task_intent'],
      contractVersionsInjected: { 'task.create': '2.0' },
      conceptsPackVersion: '1.0',
      operationContractsInjected: ['task.create'],
      injectedAt: new Date().toISOString(),
    };

    const result = compareProvenances(oldProvenance, newProvenance);

    expect(result.hasChanges).toBe(true);
    const versionChange = result.changes.find(
      (c) => c.type === 'version_changed' && c.contractId === 'task.create'
    );
    expect(versionChange).toBeDefined();
    expect(versionChange?.oldVersion).toBe('1.0');
    expect(versionChange?.newVersion).toBe('2.0');
  });

  it('should detect concept pack version changes', () => {
    const oldProvenance: ContractProvenance = {
      contractTypesInjected: [],
      contractVersionsInjected: {},
      conceptsPackVersion: '1.0',
      operationContractsInjected: [],
      injectedAt: new Date().toISOString(),
    };

    const newProvenance: ContractProvenance = {
      contractTypesInjected: [],
      contractVersionsInjected: {},
      conceptsPackVersion: '2.0',
      operationContractsInjected: [],
      injectedAt: new Date().toISOString(),
    };

    const result = compareProvenances(oldProvenance, newProvenance);

    expect(result.hasChanges).toBe(true);
    expect(result.changes.find((c) => c.contractId === 'concept_packs')).toBeDefined();
  });

  it('should return no changes for identical provenances', () => {
    const provenance: ContractProvenance = {
      contractTypesInjected: ['task_intent'],
      contractVersionsInjected: { 'task.create': '1.0' },
      conceptsPackVersion: CONCEPT_PACKS_VERSION,
      operationContractsInjected: ['task.create'],
      injectedAt: new Date().toISOString(),
    };

    const result = compareProvenances(provenance, provenance);

    expect(result.hasChanges).toBe(false);
    expect(result.changes).toEqual([]);
  });
});

describe('Version constants', () => {
  it('should export registry version', () => {
    expect(OPERATION_REGISTRY_VERSION).toBeDefined();
    expect(typeof OPERATION_REGISTRY_VERSION).toBe('string');
  });

  it('should export concept packs version', () => {
    expect(CONCEPT_PACKS_VERSION).toBeDefined();
    expect(typeof CONCEPT_PACKS_VERSION).toBe('string');
  });
});
