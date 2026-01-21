/**
 * Unit tests for Context Assembler v2 (STEP 3C)
 *
 * Run with: npx vitest run src/lib/context/__tests__/context-assembler-v2.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  assembleInjectionPlanAndBundle,
  createMinimalInjectionPlan,
  getInjectionPlanDebugSummary,
  type AssembleInjectionPlanInput,
  type RoutingResult,
} from '../context-assembler-v2';
import type { ContextPack } from '../../contracts/context-pack';

// Helper to create minimal context pack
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

// Helper to create routing result
function createRoutingResult(overrides: Partial<RoutingResult> = {}): RoutingResult {
  return {
    primary: {
      contractType: 'task_intent',
      domain: 'fashion',
      confidence: 0.85,
      reasons: ['pattern_match'],
    },
    candidates: [
      { contractType: 'task_intent', score: 0.85, reasons: ['pattern_match'] },
    ],
    ...overrides,
  };
}

describe('assembleInjectionPlanAndBundle', () => {
  describe('basic assembly', () => {
    it('should produce a valid injection plan', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_test_123',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan).toBeDefined();
      expect(result.injectionPlan.version).toBe('v1');
      expect(result.injectionPlan.runId).toBe('run_test_123');
      expect(result.warnings).toBeDefined();
    });

    it('should always include groovy concepts core', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_concepts',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.includedPacks.groovyConceptsCore.included).toBe(true);
    });

    it('should include tool semantics by default', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_semantics',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.includedPacks.toolSemanticsPack.included).toBe(true);
    });

    it('should respect includeToolSemantics=false', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_no_semantics',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
        includeToolSemantics: false,
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.includedPacks.toolSemanticsPack.included).toBe(false);
    });
  });

  describe('routing info', () => {
    it('should capture routing info from result', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_routing',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult({
          primary: {
            contractType: 'workflow_intent',
            domain: 'construction',
            confidence: 0.92,
            reasons: ['multi_stage_detected'],
          },
          candidates: [
            { contractType: 'workflow_intent', score: 0.92, reasons: ['multi_stage'] },
            { contractType: 'task_intent', score: 0.5, reasons: ['task_keyword'] },
          ],
          ambiguous: true,
        }),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.routingInfo.domain).toBe('construction');
      expect(result.injectionPlan.routingInfo.confidence).toBe(0.92);
      expect(result.injectionPlan.routingInfo.routerCandidates.length).toBe(2);
      expect(result.injectionPlan.routingInfo.ambiguous).toBe(true);
    });

    it('should track LLM fallback usage', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_fallback',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult({
          llmFallbackUsed: true,
        }),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.routingInfo.llmFallbackUsed).toBe(true);
    });
  });

  describe('contract selection', () => {
    it('should select contracts based on router candidates', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_contracts',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult({
          candidates: [
            { contractType: 'task_intent', score: 0.9, reasons: ['task'] },
          ],
        }),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.selectedContracts.length).toBeGreaterThan(0);
      expect(result.injectionPlan.selectedContracts.some((c) => c.contractId === 'task.create')).toBe(
        true
      );
    });

    it('should include selection reasons', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_reasons',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      for (const contract of result.injectionPlan.selectedContracts) {
        expect(contract.reason).toBeDefined();
        expect(contract.version).toBeDefined();
      }
    });
  });

  describe('domain pack', () => {
    it('should include domain pack when confidence is high', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_domain',
        contextPack: createTestContextPack({ domain: 'fashion' }),
        routingResult: createRoutingResult({
          primary: { contractType: 'task_intent', domain: 'fashion', confidence: 0.9, reasons: [] },
        }),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.includedPacks.domainPack?.included).toBe(true);
      expect(result.injectionPlan.includedPacks.domainPack?.domain).toBe('fashion');
    });

    it('should not include domain pack for multi domain', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_multi',
        contextPack: createTestContextPack({ domain: 'multi' }),
        routingResult: createRoutingResult({
          primary: { contractType: 'task_intent', domain: 'multi', confidence: 0.9, reasons: [] },
        }),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.includedPacks.domainPack).toBeNull();
    });
  });

  describe('toolset bundle', () => {
    it('should include toolset bundle when provided', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_toolset',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
        toolBundle: {
          toolsetId: 'toolset_groovy_v1',
          toolsetName: 'Groovy Tools V1',
          tools: [
            { tool_name: 'create_task', version: '1.0' },
            { tool_name: 'update_task', version: '1.0' },
          ],
          promptText: '## Available Tools\n...',
          tokenEstimate: 500,
        },
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.includedPacks.toolsetBundle).not.toBeNull();
      expect(result.injectionPlan.includedPacks.toolsetBundle?.toolsetId).toBe('toolset_groovy_v1');
      expect(result.injectionPlan.includedPacks.toolsetBundle?.toolNames.length).toBe(2);
      expect(result.injectionPlan.includedPacks.toolsetBundle?.tokenEstimate).toBe(500);
    });

    it('should track toolset in selection trace', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_toolset_trace',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
        toolBundle: {
          toolsetId: 'toolset_test',
          toolsetName: 'Test Tools',
          tools: [{ tool_name: 'test_tool', version: '1.0' }],
          promptText: '...',
          tokenEstimate: 200,
        },
      };

      const result = assembleInjectionPlanAndBundle(input);

      const toolsetTrace = result.injectionPlan.debug.selectionTrace.find(
        (t) => t.reason === 'toolset_bundle'
      );
      expect(toolsetTrace).toBeDefined();
      expect(toolsetTrace?.item).toContain('toolset_test');
    });
  });

  describe('context blocks', () => {
    it('should produce interpreter context', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_interpreter',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.contextBlocks.interpreterContextText).toBeDefined();
      expect(result.injectionPlan.contextBlocks.interpreterContextText.length).toBeGreaterThan(0);
      expect(result.injectionPlan.contextBlocks.interpreterTokenEstimate).toBeGreaterThan(0);
    });

    it('should produce planner context', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_planner',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.contextBlocks.plannerContextText).toBeDefined();
      expect(result.injectionPlan.contextBlocks.plannerContextText.length).toBeGreaterThan(0);
      expect(result.injectionPlan.contextBlocks.plannerTokenEstimate).toBeGreaterThan(0);
    });

    it('should include concepts in interpreter context', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_concepts_in_interpreter',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.contextBlocks.interpreterContextText).toContain('## TASK');
      expect(result.injectionPlan.contextBlocks.interpreterContextText).toContain('## WORKFLOW');
      expect(result.injectionPlan.contextBlocks.interpreterContextText).toContain('## PLAYBOOK');
    });

    it('should include tool semantics in planner context', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_semantics_in_planner',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
        includeToolSemantics: true,
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.contextBlocks.plannerContextText).toContain('Tool Usage Rules');
    });

    it('should include toolset in planner context', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_toolset_in_planner',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
        toolBundle: {
          toolsetId: 'test',
          toolsetName: 'Test',
          tools: [],
          promptText: '## TOOLSET MARKER',
          tokenEstimate: 100,
        },
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.contextBlocks.plannerContextText).toContain('TOOLSET MARKER');
    });
  });

  describe('assembly stats', () => {
    it('should calculate total token estimate', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_tokens',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.assemblyStats.tokenEstimateTotal).toBeGreaterThan(0);
    });

    it('should have per-section estimates', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_sections',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.assemblyStats.perSectionEstimates.groovyConceptsCore).toBeGreaterThan(0);
    });

    it('should track assembly duration', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_duration',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      expect(result.injectionPlan.assemblyStats.assemblyDurationMs).toBeGreaterThanOrEqual(0);
    });
  });

  describe('selection trace', () => {
    it('should have trace entries for packs', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_trace_packs',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      const packTraces = result.injectionPlan.debug.selectionTrace.filter(
        (t) => t.category === 'pack'
      );
      expect(packTraces.length).toBeGreaterThan(0);
    });

    it('should have trace entries for contracts', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_trace_contracts',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      const contractTraces = result.injectionPlan.debug.selectionTrace.filter(
        (t) => t.category === 'contract'
      );
      expect(contractTraces.length).toBeGreaterThan(0);
    });

    it('should have sequential order numbers', () => {
      const input: AssembleInjectionPlanInput = {
        runId: 'run_trace_order',
        contextPack: createTestContextPack(),
        routingResult: createRoutingResult(),
      };

      const result = assembleInjectionPlanAndBundle(input);

      const orders = result.injectionPlan.debug.selectionTrace.map((t) => t.order);
      for (let i = 0; i < orders.length; i++) {
        expect(orders[i]).toBe(i);
      }
    });
  });
});

describe('createMinimalInjectionPlan', () => {
  it('should create a minimal plan for testing', () => {
    const plan = createMinimalInjectionPlan('run_minimal', 'fashion', 'task_intent');

    expect(plan.version).toBe('v1');
    expect(plan.runId).toBe('run_minimal');
    expect(plan.routingInfo.domain).toBe('fashion');
    expect(plan.includedPacks.groovyConceptsCore.included).toBe(true);
  });

  it('should use defaults when not specified', () => {
    const plan = createMinimalInjectionPlan('run_defaults');

    expect(plan.routingInfo.domain).toBe('multi');
  });
});

describe('getInjectionPlanDebugSummary', () => {
  it('should produce readable summary', () => {
    const plan = createMinimalInjectionPlan('run_summary', 'fashion');
    const summary = getInjectionPlanDebugSummary(plan);

    expect(summary).toContain('run_summary');
    expect(summary).toContain('fashion');
    expect(summary).toContain('Routing');
    expect(summary).toContain('Selected Contracts');
    expect(summary).toContain('Included Packs');
    expect(summary).toContain('Tokens');
  });

  it('should include selection trace', () => {
    const plan = createMinimalInjectionPlan('run_trace_summary');
    plan.debug.selectionTrace = [
      { item: 'test', category: 'pack', reason: 'always_included', order: 0 },
    ];

    const summary = getInjectionPlanDebugSummary(plan);

    expect(summary).toContain('Selection Trace');
    expect(summary).toContain('test');
  });
});
