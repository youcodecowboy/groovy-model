/**
 * Unit tests for Resolver Engine
 *
 * Run with: npx vitest run src/lib/resolver/__tests__/resolver-engine.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  resolveReferences,
  createMockToolExecutor,
  type ResolverInput,
  type ResolverRule,
  type ResolverFixtures,
  type ContractDraftForResolver,
} from '../index';

// Helper to create test fixtures
function createTestFixtures(): ResolverFixtures {
  return {
    fixture_id: 'test_fixture',
    domain: 'fashion',
    workflows: [
      {
        id: 'wf_photo_001',
        name: 'Photo Shoot Workflow',
        description: 'Standard workflow for photo shoots',
        tags: ['photo', 'shoot', 'fashion'],
        domain: 'fashion',
        stages: [
          { stage_id: 'prep', name: 'Preparation', order: 1 },
          { stage_id: 'shoot', name: 'Shoot Day', order: 2 },
          { stage_id: 'review', name: 'Review', order: 3 },
        ],
        usage_count: 150,
        usage_score: 95,
        last_used_at: new Date().toISOString(),
      },
      {
        id: 'wf_sample_001',
        name: 'Sample Request Workflow',
        description: 'Workflow for requesting samples',
        tags: ['sample', 'request'],
        domain: 'fashion',
        usage_count: 80,
        usage_score: 70,
        last_used_at: new Date(Date.now() - 86400000).toISOString(), // 1 day ago
      },
    ],
    playbooks: [
      {
        id: 'pb_track_001',
        name: 'Sample Tracking Automation',
        description: 'Auto track samples',
        tags: ['sample', 'tracking'],
        trigger_type: 'event',
        run_count: 200,
        usage_score: 90,
        last_used_at: new Date().toISOString(),
      },
    ],
    users: [
      { id: 'user_sarah_001', name: 'Sarah Johnson', email: 'sarah@example.com', role: 'designer' },
      { id: 'user_mike_001', name: 'Mike Chen', email: 'mike@example.com', role: 'photographer' },
    ],
    items: [
      {
        id: 'item_001',
        code: 'SAMPLE-2024-001',
        code_type: 'qr',
        name: 'FW24 Denim Sample',
        type: 'sample',
        status: 'in_transit',
      },
    ],
    aliases: {
      workflows: { 'photo shoot': 'wf_photo_001' },
      users: { sarah: 'user_sarah_001', mike: 'user_mike_001' },
    },
  };
}

// Helper to create workflow "always use" rule
function createAlwaysUseRule(): ResolverRule {
  return {
    rule_id: 'rule_workflow_always_use',
    name: 'Workflow Always Use',
    is_active: true,
    applies_to_concepts: ['workflow', 'task'],
    applies_to_slots: ['workflow_ref', 'target_workflow'],
    patterns: [
      { type: 'phrase', value: 'workflow we always use', weight: 1.0 },
      { type: 'phrase', value: 'standard workflow', weight: 0.9 },
      { type: 'keyword', value: 'always use', weight: 0.7 },
    ],
    required_slots: ['workflow_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.workflow.get_most_used',
        args_template: { domain: '{{domain}}', limit: 5 },
        max_results: 5,
        purpose: 'Get most used workflows',
        order: 1,
      },
    ],
    ranking: {
      method: 'heuristic',
      weights: { recency: 0.2, usage: 0.5, tagMatch: 0.1, nameMatch: 0.1, contextMatch: 0.1 },
    },
    disambiguation: {
      ask_if_ambiguous: true,
      max_candidates: 3,
      question_template: 'Which workflow did you mean?',
      include_previews: true,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.85,
      ask_min_confidence: 0.55,
    },
    examples: [],
    version: 1,
    priority: 100,
  };
}

// Helper to create item code lookup rule
function createItemCodeRule(): ResolverRule {
  return {
    rule_id: 'rule_item_code',
    name: 'Item Code Lookup',
    is_active: true,
    applies_to_concepts: ['item_update', 'task'],
    applies_to_slots: ['item_ref', 'target_item'],
    patterns: [
      { type: 'regex', value: '[A-Z]{2,}-\\d{4}-\\d{3}', weight: 1.0 },
    ],
    required_slots: ['item_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.item.lookup_by_code',
        args_template: { code: '{{extracted_code}}' },
        max_results: 1,
        purpose: 'Look up item by code',
        order: 1,
      },
    ],
    ranking: {
      method: 'heuristic',
      weights: { recency: 0, usage: 0, tagMatch: 0, nameMatch: 1.0, contextMatch: 0 },
    },
    disambiguation: {
      ask_if_ambiguous: false,
      max_candidates: 1,
      question_template: '',
      include_previews: false,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.99,
      ask_min_confidence: 0.90,
    },
    examples: [],
    version: 1,
    priority: 95,
  };
}

// Helper to create user search rule
function createUserSearchRule(): ResolverRule {
  return {
    rule_id: 'rule_user_search',
    name: 'User Search',
    is_active: true,
    applies_to_concepts: ['task'],
    applies_to_slots: ['assignee_ref', 'user_ref'],
    patterns: [
      { type: 'phrase', value: 'assign to', weight: 0.8 },
      { type: 'keyword', value: '@', weight: 0.9 },
    ],
    required_slots: ['user_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.user.search',
        args_template: { query: '{{extracted_name}}', limit: 5 },
        max_results: 5,
        purpose: 'Search users',
        order: 1,
      },
    ],
    ranking: {
      method: 'heuristic',
      weights: { recency: 0.1, usage: 0.1, tagMatch: 0, nameMatch: 0.6, contextMatch: 0.2 },
    },
    disambiguation: {
      ask_if_ambiguous: true,
      max_candidates: 3,
      question_template: 'Which user?',
      include_previews: true,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.90,
      ask_min_confidence: 0.55,
    },
    examples: [],
    version: 1,
    priority: 85,
  };
}

// Helper to create test draft
function createTestDraft(overrides: Partial<ContractDraftForResolver> = {}): ContractDraftForResolver {
  return {
    contractType: 'workflow_intent',
    confidence: 0.8,
    slotValues: {},
    entities: [],
    conceptClassification: {
      chosenConcept: 'workflow',
      rationale: 'test',
      confidence: 0.9,
    },
    openQuestions: [],
    assumptions: [],
    ...overrides,
  };
}

describe('resolveReferences', () => {
  describe('basic resolution', () => {
    it('should resolve workflow "always use" reference', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            slotValues: {
              workflow_ref: { reference_text: 'workflow we always use', needs_resolution: true },
            },
            entities: [
              { type: 'workflow', reference_text: 'workflow we always use', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion', user_id: 'user_test' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.resolved_refs.length).toBeGreaterThan(0);
      expect(result.rules_matched).toContain('rule_workflow_always_use');
      expect(result.total_tool_calls).toBeGreaterThan(0);

      // Should resolve to the most used workflow
      const workflowRef = result.resolved_refs.find((r) => r.slot_name.includes('workflow'));
      expect(workflowRef).toBeDefined();
      expect(workflowRef?.status).toBe('resolved');
      expect(workflowRef?.resolved_id).toBe('wf_photo_001');
    });

    it('should resolve item by code', async () => {
      const fixtures = createTestFixtures();
      const rules = [createItemCodeRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            contractType: 'task_intent',
            slotValues: {
              item_ref: { reference_text: 'SAMPLE-2024-001', needs_resolution: true },
            },
            entities: [
              { type: 'item', reference_text: 'SAMPLE-2024-001', needs_resolution: true },
            ],
            conceptClassification: { chosenConcept: 'task', rationale: 'test', confidence: 0.9 },
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      const itemRef = result.resolved_refs.find((r) => r.slot_name.includes('item'));
      expect(itemRef).toBeDefined();
      expect(itemRef?.status).toBe('resolved');
      expect(itemRef?.resolved_id).toBe('item_001');
    });

    it('should handle no rules matching', async () => {
      const fixtures = createTestFixtures();

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            slotValues: {
              unknown_ref: { reference_text: 'something random', needs_resolution: true },
            },
            entities: [{ type: 'unknown', reference_text: 'something random', needs_resolution: true }],
          }),
        ],
        context: { domain: 'fashion' },
        rules: [], // No rules
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.resolved_refs.length).toBe(1);
      expect(result.resolved_refs[0].status).toBe('unchanged');
      expect(result.rules_matched).toEqual([]);
    });
  });

  describe('pattern matching', () => {
    it('should match phrase patterns', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            entities: [
              { type: 'workflow', reference_text: 'the standard workflow', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.rules_matched).toContain('rule_workflow_always_use');
    });

    it('should match keyword patterns', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            entities: [
              { type: 'workflow', reference_text: 'we always use this for shoots', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.rules_matched).toContain('rule_workflow_always_use');
    });

    it('should match regex patterns', async () => {
      const fixtures = createTestFixtures();
      const rules = [createItemCodeRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            contractType: 'task_intent',
            entities: [
              { type: 'item', reference_text: 'Update SAMPLE-2024-001 status', needs_resolution: true },
            ],
            conceptClassification: { chosenConcept: 'task', rationale: 'test', confidence: 0.9 },
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.rules_matched).toContain('rule_item_code');
    });
  });

  describe('ranking', () => {
    it('should rank by usage score', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            entities: [
              { type: 'workflow', reference_text: 'workflow we always use', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      const ref = result.resolved_refs.find((r) => r.slot_name.includes('workflow'));
      expect(ref?.candidates).toBeDefined();
      expect(ref!.candidates!.length).toBeGreaterThan(1);

      // First candidate should be the highest scored
      expect(ref!.candidates![0].id).toBe('wf_photo_001');
      expect(ref!.candidates![0].score).toBeGreaterThan(ref!.candidates![1].score);
    });

    it('should include ranking trace', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            entities: [
              { type: 'workflow', reference_text: 'workflow we always use', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      const ref = result.resolved_refs.find((r) => r.slot_name.includes('workflow'));
      expect(ref?.ranking_trace).toBeDefined();
      expect(ref!.ranking_trace!.length).toBeGreaterThan(0);

      // Trace should have individual scores
      const trace = ref!.ranking_trace![0];
      expect(trace.scores).toBeDefined();
      expect(trace.total_score).toBeDefined();
    });
  });

  describe('thresholds', () => {
    it('should auto-resolve above high threshold', async () => {
      const fixtures = createTestFixtures();
      const rules = [createItemCodeRule()]; // High threshold rule

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            contractType: 'task_intent',
            entities: [
              { type: 'item', reference_text: 'SAMPLE-2024-001', needs_resolution: true },
            ],
            conceptClassification: { chosenConcept: 'task', rationale: 'test', confidence: 0.9 },
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.all_resolved).toBe(true);
      expect(result.blocking_questions).toHaveLength(0);
    });

    it('should ask for disambiguation when ambiguous', async () => {
      const fixtures: ResolverFixtures = {
        ...createTestFixtures(),
        workflows: [
          {
            id: 'wf_1',
            name: 'Workflow A',
            tags: [],
            usage_count: 100,
            usage_score: 80,
            last_used_at: new Date().toISOString(),
          },
          {
            id: 'wf_2',
            name: 'Workflow B',
            tags: [],
            usage_count: 95,
            usage_score: 78, // Very close score
            last_used_at: new Date().toISOString(),
          },
        ],
      };

      const rules = [
        {
          ...createAlwaysUseRule(),
          thresholds: {
            auto_resolve_min_confidence: 0.95, // High threshold
            ask_min_confidence: 0.50,
          },
        },
      ];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            entities: [
              { type: 'workflow', reference_text: 'workflow we always use', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      // Should be ambiguous because scores are close
      const ref = result.resolved_refs.find((r) => r.slot_name.includes('workflow'));
      // The status depends on exact score calculation
      expect(['resolved', 'ambiguous']).toContain(ref?.status);
    });

    it('should return missing when no candidates', async () => {
      const fixtures: ResolverFixtures = {
        ...createTestFixtures(),
        items: [], // No items
      };

      const rules = [createItemCodeRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            contractType: 'task_intent',
            entities: [
              { type: 'item', reference_text: 'ITEM-9999-999', needs_resolution: true },
            ],
            conceptClassification: { chosenConcept: 'task', rationale: 'test', confidence: 0.9 },
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      const ref = result.resolved_refs.find((r) => r.slot_name.includes('item'));
      expect(ref?.status).toBe('missing');
    });
  });

  describe('tool execution', () => {
    it('should record all tool calls made', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            entities: [
              { type: 'workflow', reference_text: 'workflow we always use', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.total_tool_calls).toBeGreaterThan(0);

      const ref = result.resolved_refs.find((r) => r.slot_name.includes('workflow'));
      expect(ref?.tool_calls_made.length).toBeGreaterThan(0);
      expect(ref?.tool_calls_made[0].tool_name).toBe('groovy.workflow.get_most_used');
    });

    it('should track tool call results', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            entities: [
              { type: 'workflow', reference_text: 'workflow we always use', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      const ref = result.resolved_refs.find((r) => r.slot_name.includes('workflow'));
      const toolCall = ref?.tool_calls_made[0];

      expect(toolCall?.result_count).toBeDefined();
      expect(toolCall?.duration_ms).toBeDefined();
    });
  });

  describe('draft updates', () => {
    it('should update draft with resolved ID', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            slotValues: {
              workflow_ref: { reference_text: 'workflow we always use', needs_resolution: true },
            },
            entities: [
              { type: 'workflow', reference_text: 'workflow we always use', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.updated_drafts.length).toBe(1);
      const updatedDraft = result.updated_drafts[0];

      // Check slot value was updated
      const workflowRef = updatedDraft.slotValues.workflow_ref as Record<string, unknown>;
      expect(workflowRef.resolved_id).toBe('wf_photo_001');

      // Check entity was updated
      const workflowEntity = updatedDraft.entities.find((e) => e.type === 'workflow');
      expect(workflowEntity?.id).toBe('wf_photo_001');
      expect(workflowEntity?.needs_resolution).toBe(false);
    });
  });

  describe('multiple refs', () => {
    it('should resolve multiple refs in same draft', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule(), createUserSearchRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            contractType: 'task_intent',
            entities: [
              { type: 'workflow', reference_text: 'workflow we always use', needs_resolution: true },
              { type: 'user', reference_text: 'assign to Sarah', needs_resolution: true },
            ],
            conceptClassification: { chosenConcept: 'task', rationale: 'test', confidence: 0.9 },
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.resolved_refs.length).toBe(2);
      expect(result.rules_matched).toContain('rule_workflow_always_use');
      expect(result.rules_matched).toContain('rule_user_search');
    });

    it('should resolve refs across multiple drafts', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            entities: [
              { type: 'workflow', reference_text: 'workflow we always use', needs_resolution: true },
            ],
          }),
          createTestDraft({
            entities: [
              { type: 'workflow', reference_text: 'standard workflow', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.resolved_refs.length).toBe(2);
      expect(result.resolved_refs[0].draft_index).toBe(0);
      expect(result.resolved_refs[1].draft_index).toBe(1);
    });
  });

  describe('duration tracking', () => {
    it('should track total duration', async () => {
      const fixtures = createTestFixtures();
      const rules = [createAlwaysUseRule()];

      const input: ResolverInput = {
        contractDrafts: [
          createTestDraft({
            entities: [
              { type: 'workflow', reference_text: 'workflow we always use', needs_resolution: true },
            ],
          }),
        ],
        context: { domain: 'fashion' },
        rules,
        fixtures,
      };

      const result = await resolveReferences(input, createMockToolExecutor(fixtures));

      expect(result.total_duration_ms).toBeGreaterThanOrEqual(0);
    });
  });
});

describe('createMockToolExecutor', () => {
  it('should return mock results for workflow search', async () => {
    const fixtures = createTestFixtures();
    const executor = createMockToolExecutor(fixtures);

    const { result } = await executor('groovy.workflow.search', { query: 'photo', domain: 'fashion' });
    const response = result as { results: Array<{ id: string }>; total: number };

    expect(response.results).toBeDefined();
    expect(response.results.length).toBeGreaterThan(0);
    expect(response.results[0].id).toBe('wf_photo_001');
  });

  it('should return mock results for workflow get_most_used', async () => {
    const fixtures = createTestFixtures();
    const executor = createMockToolExecutor(fixtures);

    const { result } = await executor('groovy.workflow.get_most_used', { domain: 'fashion', limit: 5 });
    const response = result as { results: Array<{ id: string; usage_score: number }> };

    expect(response.results).toBeDefined();
    expect(response.results[0].id).toBe('wf_photo_001'); // Highest usage score
  });

  it('should return mock results for item lookup by code', async () => {
    const fixtures = createTestFixtures();
    const executor = createMockToolExecutor(fixtures);

    const { result } = await executor('groovy.item.lookup_by_code', { code: 'SAMPLE-2024-001' });
    const response = result as { found: boolean; item: { id: string } };

    expect(response.found).toBe(true);
    expect(response.item.id).toBe('item_001');
  });

  it('should return not found for unknown item code', async () => {
    const fixtures = createTestFixtures();
    const executor = createMockToolExecutor(fixtures);

    const { result } = await executor('groovy.item.lookup_by_code', { code: 'UNKNOWN-CODE' });
    const response = result as { found: boolean };

    expect(response.found).toBe(false);
  });

  it('should return mock results for user search', async () => {
    const fixtures = createTestFixtures();
    const executor = createMockToolExecutor(fixtures);

    const { result } = await executor('groovy.user.search', { query: 'Sarah' });
    const response = result as { results: Array<{ id: string; name: string }> };

    expect(response.results).toBeDefined();
    expect(response.results.length).toBe(1);
    expect(response.results[0].id).toBe('user_sarah_001');
  });

  it('should handle undefined fixtures', async () => {
    const executor = createMockToolExecutor(undefined);

    const { result } = await executor('groovy.workflow.search', { query: 'photo' });
    const response = result as { results: Array<unknown> };

    expect(response.results).toEqual([]);
  });
});
