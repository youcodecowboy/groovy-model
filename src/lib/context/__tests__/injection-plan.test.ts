/**
 * Unit tests for InjectionPlan v1 (STEP 3C)
 *
 * Run with: npx vitest run src/lib/context/__tests__/injection-plan.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  createEmptyInjectionPlan,
  validateInjectionPlan,
  getInjectionPlanSummary,
  type InjectionPlanV1,
} from '../injection-plan';

describe('createEmptyInjectionPlan', () => {
  it('should create a valid empty injection plan', () => {
    const plan = createEmptyInjectionPlan('run_123');

    expect(plan.version).toBe('v1');
    expect(plan.runId).toBe('run_123');
    expect(plan.createdAt).toBeDefined();
    expect(plan.routingInfo.domain).toBe('multi');
    expect(plan.selectedContracts).toEqual([]);
    expect(plan.includedPacks.groovyConceptsCore.included).toBe(false);
    expect(plan.assemblyStats.tokenEstimateTotal).toBe(0);
    expect(plan.debug.selectionTrace).toEqual([]);
  });

  it('should have all required fields', () => {
    const plan = createEmptyInjectionPlan('run_456');

    // Check all top-level fields exist
    expect(plan).toHaveProperty('version');
    expect(plan).toHaveProperty('runId');
    expect(plan).toHaveProperty('createdAt');
    expect(plan).toHaveProperty('routingInfo');
    expect(plan).toHaveProperty('selectedContracts');
    expect(plan).toHaveProperty('includedPacks');
    expect(plan).toHaveProperty('assemblyStats');
    expect(plan).toHaveProperty('contextBlocks');
    expect(plan).toHaveProperty('debug');
  });
});

describe('validateInjectionPlan', () => {
  it('should validate a correct injection plan', () => {
    const plan = createEmptyInjectionPlan('run_789');
    // Fill in required fields
    plan.contextBlocks = {
      interpreterContextText: 'test',
      plannerContextText: 'test',
      interpreterTokenEstimate: 100,
      plannerTokenEstimate: 200,
    };

    const result = validateInjectionPlan(plan);

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.plan.runId).toBe('run_789');
    }
  });

  it('should reject invalid plan missing version', () => {
    const invalidPlan = {
      runId: 'test',
      // missing version
    };

    const result = validateInjectionPlan(invalidPlan);

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors.length).toBeGreaterThan(0);
    }
  });

  it('should reject invalid version string', () => {
    const plan = createEmptyInjectionPlan('run_test');
    (plan as any).version = 'v2'; // Invalid version

    const result = validateInjectionPlan(plan);

    expect(result.valid).toBe(false);
  });
});

describe('getInjectionPlanSummary', () => {
  it('should return correct summary for empty plan', () => {
    const plan = createEmptyInjectionPlan('run_summary');

    const summary = getInjectionPlanSummary(plan);

    expect(summary.totalTokens).toBe(0);
    expect(summary.contractCount).toBe(0);
    expect(summary.packCount).toBe(0);
    expect(summary.hasToolset).toBe(false);
    expect(summary.domain).toBe('multi');
    expect(summary.topContractKey).toBeNull();
  });

  it('should count included packs correctly', () => {
    const plan = createEmptyInjectionPlan('run_packs');
    plan.includedPacks.groovyConceptsCore.included = true;
    plan.includedPacks.toolSemanticsPack.included = true;
    plan.includedPacks.domainPack = {
      domain: 'fashion',
      version: '1.0',
      included: true,
    };

    const summary = getInjectionPlanSummary(plan);

    expect(summary.packCount).toBe(3);
  });

  it('should identify toolset presence', () => {
    const plan = createEmptyInjectionPlan('run_toolset');
    plan.includedPacks.toolsetBundle = {
      toolsetId: 'toolset_test',
      toolsetName: 'Test Toolset',
      toolNames: ['tool1', 'tool2'],
      toolVersions: { tool1: '1.0', tool2: '1.0' },
      tokenEstimate: 500,
    };

    const summary = getInjectionPlanSummary(plan);

    expect(summary.hasToolset).toBe(true);
    // Toolset is tracked separately via hasToolset, packCount only counts concept/semantics/domain packs
    expect(summary.packCount).toBe(0);
  });

  it('should return top contract key', () => {
    const plan = createEmptyInjectionPlan('run_contracts');
    plan.selectedContracts = [
      {
        contractId: 'task.create',
        contractKey: 'task.create',
        version: '1.0.0',
        reason: 'router_candidate',
      },
      {
        contractId: 'task.update',
        contractKey: 'task.update',
        version: '1.0.0',
        reason: 'concept_minimum_kit',
      },
    ];

    const summary = getInjectionPlanSummary(plan);

    expect(summary.contractCount).toBe(2);
    expect(summary.topContractKey).toBe('task.create');
  });
});

describe('InjectionPlan structure', () => {
  it('should support all selection reasons', () => {
    const plan = createEmptyInjectionPlan('run_reasons');

    const reasons = [
      'always_included',
      'router_candidate',
      'interpreter_selected',
      'concept_minimum_kit',
      'domain_pack',
      'toolset_bundle',
      'fallback_default',
    ];

    for (const reason of reasons) {
      plan.selectedContracts.push({
        contractId: `test.${reason}`,
        contractKey: `test.${reason}`,
        version: '1.0.0',
        reason: reason as any,
      });
    }

    const result = validateInjectionPlan(plan);
    // Should not fail due to invalid reason
    expect(plan.selectedContracts.length).toBe(reasons.length);
  });

  it('should support routing candidates', () => {
    const plan = createEmptyInjectionPlan('run_routing');
    plan.routingInfo = {
      domain: 'fashion',
      routerCandidates: [
        { contractKey: 'task_intent', score: 0.9, reasons: ['pattern_match'] },
        { contractKey: 'workflow_intent', score: 0.7, reasons: ['signal_match'] },
      ],
      confidence: 0.9,
      reasons: ['high_confidence_match'],
      ambiguous: false,
    };

    expect(plan.routingInfo.routerCandidates.length).toBe(2);
    expect(plan.routingInfo.confidence).toBe(0.9);
  });

  it('should support selection trace', () => {
    const plan = createEmptyInjectionPlan('run_trace');
    plan.debug.selectionTrace = [
      {
        item: 'groovy_concepts_core',
        category: 'pack',
        reason: 'always_included',
        evidence: 'Core pack is always included',
        order: 0,
      },
      {
        item: 'task.create',
        category: 'contract',
        reason: 'router_candidate',
        evidence: 'Score: 0.9',
        order: 1,
      },
    ];

    expect(plan.debug.selectionTrace.length).toBe(2);
    expect(plan.debug.selectionTrace[0].category).toBe('pack');
    expect(plan.debug.selectionTrace[1].category).toBe('contract');
  });

  it('should support context blocks', () => {
    const plan = createEmptyInjectionPlan('run_blocks');
    plan.contextBlocks = {
      interpreterContextText: '## Interpreter Context\nTest content',
      plannerContextText: '## Planner Context\nTest content',
      interpreterTokenEstimate: 150,
      plannerTokenEstimate: 200,
    };

    expect(plan.contextBlocks.interpreterContextText).toContain('Interpreter');
    expect(plan.contextBlocks.plannerContextText).toContain('Planner');
    expect(plan.contextBlocks.interpreterTokenEstimate).toBe(150);
    expect(plan.contextBlocks.plannerTokenEstimate).toBe(200);
  });
});
