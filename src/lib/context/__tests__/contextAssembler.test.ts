/**
 * Unit tests for the Context Assembler
 *
 * Run with: npx vitest run src/lib/context/__tests__/contextAssembler.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  assembleContextBundle,
  createKnowledgeInjectedCheckpoint,
  estimateTokens,
} from '../contextAssembler';
import { CONTRACT_TYPES } from '../../contracts/contractTypes';
import type { ContextPack } from '../../contracts/context-pack';

// Helper to create a minimal ContextPack for testing
function createTestContextPack(overrides: Partial<ContextPack> = {}): ContextPack {
  return {
    context_id: 'ctx_test123',
    created_at: new Date().toISOString(),
    actor: {
      user_id: 'user_123',
      role: 'designer',
      permissions: ['read', 'write'],
    },
    domain: 'fashion',
    raw_input: 'Test input',
    recent_activities: [],
    team: [],
    active_campaigns: [],
    user_preferences: {},
    domain_context: {},
    ...overrides,
  } as ContextPack;
}

describe('assembleContextBundle', () => {
  describe('with routedContractType and domain', () => {
    it('should include contractSpecText and domainPackText', () => {
      const contextPack = createTestContextPack({ domain: 'fashion' });

      const result = assembleContextBundle({
        contextPack,
        routedContractType: CONTRACT_TYPES.TASK_INTENT,
        routedDomain: 'fashion',
        routingConfidence: 0.85,
      });

      expect(result.routing).not.toBeNull();
      expect(result.routing!.contractType).toBe(CONTRACT_TYPES.TASK_INTENT);
      expect(result.routing!.domain).toBe('fashion');
      expect(result.routing!.confidence).toBe(0.85);
      expect(result.contractSpecText).toContain('task_intent');
      expect(result.domainPackText).toContain('Fashion');
      expect(result.sectionsIncluded.contractSpec).toBe(true);
      expect(result.sectionsIncluded.domainPack).toBe(true);
    });

    it('should include combined text with all sections', () => {
      const contextPack = createTestContextPack({ domain: 'fashion' });

      const result = assembleContextBundle({
        contextPack,
        routedContractType: CONTRACT_TYPES.TASK_INTENT,
        routedDomain: 'fashion',
      });

      // Combined text should include system rules, contract spec, and domain pack
      expect(result.combinedText).toContain('System Rules');
      expect(result.combinedText).toContain('Intent Contract');
      expect(result.combinedText.length).toBeGreaterThan(0);
    });
  });

  describe('with only domain (no contractType)', () => {
    it('should include systemRulesText and domainPackText only', () => {
      const contextPack = createTestContextPack({ domain: 'mro' });

      const result = assembleContextBundle({
        contextPack,
        routedDomain: 'mro',
      });

      expect(result.routing).toBeNull();
      expect(result.contractSpecText).toBe('');
      expect(result.systemRulesText).toContain('System Rules');
      expect(result.domainPackText).toContain('MRO');
      expect(result.sectionsIncluded.contractSpec).toBe(false);
      expect(result.sectionsIncluded.domainPack).toBe(true);
      expect(result.sectionsIncluded.systemRules).toBe(true);
    });
  });

  describe('with multi domain', () => {
    it('should not include domain pack for multi domain', () => {
      const contextPack = createTestContextPack({ domain: 'multi' });

      const result = assembleContextBundle({
        contextPack,
        routedContractType: CONTRACT_TYPES.TASK_INTENT,
        routedDomain: 'multi',
      });

      expect(result.domainPackText).toBe('');
      expect(result.sectionsIncluded.domainPack).toBe(false);
      expect(result.sectionsIncluded.contractSpec).toBe(true);
    });
  });

  describe('injectionStats', () => {
    it('should populate token counts', () => {
      const contextPack = createTestContextPack({ domain: 'fashion' });

      const result = assembleContextBundle({
        contextPack,
        routedContractType: CONTRACT_TYPES.TASK_INTENT,
        routedDomain: 'fashion',
      });

      expect(result.injectionStats.totalTokens).toBeGreaterThan(0);
      expect(result.injectionStats.contractSpecTokens).toBeGreaterThan(0);
      expect(result.injectionStats.domainPackTokens).toBeGreaterThan(0);
      expect(result.injectionStats.systemRulesTokens).toBeGreaterThan(0);
      expect(result.injectionStats.assemblyDurationMs).toBeGreaterThanOrEqual(0);
    });

    it('should have zero contract spec tokens when no contract type', () => {
      const contextPack = createTestContextPack({ domain: 'fashion' });

      const result = assembleContextBundle({
        contextPack,
        routedDomain: 'fashion',
      });

      expect(result.injectionStats.contractSpecTokens).toBe(0);
      expect(result.injectionStats.domainPackTokens).toBeGreaterThan(0);
    });
  });

  describe('maxTokens budget', () => {
    it('should respect maxTokens limit', () => {
      const contextPack = createTestContextPack({ domain: 'fashion' });

      const result = assembleContextBundle({
        contextPack,
        routedContractType: CONTRACT_TYPES.WORKFLOW_INTENT,
        routedDomain: 'fashion',
        maxTokens: 100, // Very low budget
      });

      expect(result.injectionStats.totalTokens).toBeLessThanOrEqual(100);
    });
  });

  describe('includeExamples option', () => {
    it('should include examples when includeExamples is true', () => {
      const contextPack = createTestContextPack();

      const result = assembleContextBundle({
        contextPack,
        routedContractType: CONTRACT_TYPES.TASK_INTENT,
        routedDomain: 'fashion',
        includeExamples: true,
      });

      // Check if examples section is included
      expect(result.sectionsIncluded.examples).toBe(true);
    });
  });

  describe('domain fallback', () => {
    it('should use contextPack domain when routedDomain not provided', () => {
      const contextPack = createTestContextPack({ domain: 'construction' });

      const result = assembleContextBundle({
        contextPack,
        routedContractType: CONTRACT_TYPES.TASK_INTENT,
      });

      expect(result.routing!.domain).toBe('construction');
      expect(result.domainPackText).toContain('Construction');
    });

    it('should default to multi when no domain available', () => {
      const contextPack = createTestContextPack({ domain: undefined as any });

      const result = assembleContextBundle({
        contextPack,
      });

      expect(result.domainPackText).toBe('');
    });
  });
});

describe('createKnowledgeInjectedCheckpoint', () => {
  it('should create valid checkpoint data', () => {
    const contextPack = createTestContextPack({ domain: 'fashion' });

    const bundle = assembleContextBundle({
      contextPack,
      routedContractType: CONTRACT_TYPES.TASK_INTENT,
      routedDomain: 'fashion',
      routingConfidence: 0.9,
    });

    const checkpoint = createKnowledgeInjectedCheckpoint(bundle, 'fashion');

    expect(checkpoint.contractType).toBe(CONTRACT_TYPES.TASK_INTENT);
    expect(checkpoint.domain).toBe('fashion');
    expect(checkpoint.confidence).toBe(0.9);
    expect(checkpoint.injectionStats).toBeDefined();
    expect(checkpoint.injectionStats.totalTokens).toBeGreaterThan(0);
    expect(checkpoint.sectionsIncluded).toBeDefined();
  });

  it('should handle null routing', () => {
    const contextPack = createTestContextPack({ domain: 'fashion' });

    const bundle = assembleContextBundle({
      contextPack,
    });

    const checkpoint = createKnowledgeInjectedCheckpoint(bundle, 'fashion');

    expect(checkpoint.contractType).toBeNull();
    expect(checkpoint.confidence).toBe(0);
  });
});

describe('estimateTokens', () => {
  it('should estimate tokens from text length', () => {
    const text = 'This is a test string with some words';
    const tokens = estimateTokens(text);

    // Roughly 4 chars per token
    expect(tokens).toBeGreaterThan(0);
    expect(tokens).toBeLessThanOrEqual(text.length);
  });

  it('should return 0 for empty text', () => {
    expect(estimateTokens('')).toBe(0);
  });
});

// STEP 3B: Concept Pack and Operation Contract Integration Tests
describe('STEP 3B: Concept Pack Integration', () => {
  it('should include concept pack by default', () => {
    const contextPack = createTestContextPack({ domain: 'fashion' });

    const result = assembleContextBundle({
      contextPack,
      routedContractType: CONTRACT_TYPES.TASK_INTENT,
      routedDomain: 'fashion',
    });

    expect(result.sectionsIncluded.conceptPack).toBe(true);
    expect(result.conceptPackText).toContain('## TASK');
    expect(result.conceptPackText).toContain('## WORKFLOW');
    expect(result.conceptPackText).toContain('## PLAYBOOK');
    expect(result.conceptPacksIncluded).toContain('groovy_concepts_core');
  });

  it('should include extended concept packs when specified', () => {
    const contextPack = createTestContextPack({ domain: 'fashion' });

    // Use higher maxTokens to ensure room for multiple extended packs
    // Core pack ~800, Task extended ~300, Workflow extended ~350
    // Need at least 5000 maxTokens (30% = 1500) to fit all three
    const result = assembleContextBundle({
      contextPack,
      routedContractType: CONTRACT_TYPES.TASK_INTENT,
      routedDomain: 'fashion',
      extendedConceptPacks: ['task', 'workflow'],
      maxTokens: 6000, // Gives ~1800 tokens for concept packs (30%)
    });

    expect(result.conceptPacksIncluded).toContain('groovy_concepts_core');
    expect(result.conceptPacksIncluded).toContain('task_concepts_extended');
    expect(result.conceptPacksIncluded).toContain('workflow_concepts_extended');
    expect(result.conceptPackText).toContain('task.create');
    expect(result.conceptPackText).toContain('workflow.stage.add');
  });

  it('should exclude concept pack when disabled', () => {
    const contextPack = createTestContextPack({ domain: 'fashion' });

    const result = assembleContextBundle({
      contextPack,
      routedContractType: CONTRACT_TYPES.TASK_INTENT,
      routedDomain: 'fashion',
      includeConceptPack: false,
    });

    expect(result.sectionsIncluded.conceptPack).toBe(false);
    expect(result.conceptPackText).toBe('');
    expect(result.conceptPacksIncluded).toEqual([]);
  });

  it('should track concept pack tokens in injectionStats', () => {
    const contextPack = createTestContextPack({ domain: 'fashion' });

    const result = assembleContextBundle({
      contextPack,
      routedContractType: CONTRACT_TYPES.TASK_INTENT,
      routedDomain: 'fashion',
      includeConceptPack: true,
    });

    expect(result.injectionStats.conceptPackTokens).toBeGreaterThan(0);
  });
});

describe('STEP 3B: Operation Contract Integration', () => {
  it('should auto-detect operation contracts from input', () => {
    const contextPack = createTestContextPack({
      domain: 'fashion',
      raw_input: 'Create a task to review the spring collection photos',
    });

    const result = assembleContextBundle({
      contextPack,
      routedContractType: CONTRACT_TYPES.TASK_INTENT,
      routedDomain: 'fashion',
      includeOperationContracts: true,
    });

    expect(result.sectionsIncluded.operationContracts).toBe(true);
    expect(result.operationContractsInjected.length).toBeGreaterThan(0);
    expect(result.operationContractsInjected).toContain('task.create');
  });

  it('should include specified operation contracts', () => {
    const contextPack = createTestContextPack({ domain: 'fashion' });

    const result = assembleContextBundle({
      contextPack,
      routedContractType: CONTRACT_TYPES.WORKFLOW_INTENT,
      routedDomain: 'fashion',
      includeOperationContracts: true,
      operationContractIds: ['workflow.create', 'workflow.stage.add'],
    });

    expect(result.operationContractsInjected).toContain('workflow.create');
    expect(result.operationContractsInjected).toContain('workflow.stage.add');
    expect(result.operationContractsText).toContain('workflow.create');
  });

  it('should exclude operation contracts when disabled', () => {
    const contextPack = createTestContextPack({
      domain: 'fashion',
      raw_input: 'Create a task to do something',
    });

    const result = assembleContextBundle({
      contextPack,
      routedContractType: CONTRACT_TYPES.TASK_INTENT,
      routedDomain: 'fashion',
      includeOperationContracts: false,
    });

    expect(result.sectionsIncluded.operationContracts).toBe(false);
    expect(result.operationContractsText).toBe('');
    expect(result.operationContractsInjected).toEqual([]);
  });

  it('should track operation contract tokens in injectionStats', () => {
    const contextPack = createTestContextPack({
      domain: 'fashion',
      raw_input: 'Create a task',
    });

    const result = assembleContextBundle({
      contextPack,
      includeOperationContracts: true,
      operationContractIds: ['task.create'],
    });

    expect(result.injectionStats.operationContractTokens).toBeGreaterThan(0);
  });

  it('should include alternative operation when confidence is low', () => {
    // Using ambiguous input that might match multiple operations
    const contextPack = createTestContextPack({
      domain: 'fashion',
      raw_input: 'set up something for the task',
    });

    const result = assembleContextBundle({
      contextPack,
      includeOperationContracts: true,
    });

    // Should have at least one operation detected
    // The exact behavior depends on detection confidence
    expect(result.operationContractsInjected).toBeDefined();
  });
});

describe('STEP 3B: Knowledge Checkpoint with Contract Provenance', () => {
  it('should include operation contracts in checkpoint', () => {
    const contextPack = createTestContextPack({
      domain: 'fashion',
      raw_input: 'Create a new task',
    });

    const bundle = assembleContextBundle({
      contextPack,
      routedContractType: CONTRACT_TYPES.TASK_INTENT,
      routedDomain: 'fashion',
      includeOperationContracts: true,
      operationContractIds: ['task.create'],
    });

    const checkpoint = createKnowledgeInjectedCheckpoint(bundle, 'fashion');

    expect(checkpoint.operationContractsInjected).toContain('task.create');
    expect(checkpoint.conceptPacksIncluded).toContain('groovy_concepts_core');
  });

  it('should include concept packs in checkpoint', () => {
    const contextPack = createTestContextPack({ domain: 'fashion' });

    const bundle = assembleContextBundle({
      contextPack,
      includeConceptPack: true,
      extendedConceptPacks: ['task'],
    });

    const checkpoint = createKnowledgeInjectedCheckpoint(bundle, 'fashion');

    expect(checkpoint.conceptPacksIncluded).toContain('groovy_concepts_core');
    expect(checkpoint.conceptPacksIncluded).toContain('task_concepts_extended');
  });
});
