import { mutation } from './_generated/server';
import { v } from 'convex/values';

// ===== Default Resolver Rules =====

export const DEFAULT_RESOLVER_RULES = [
  // ===== Workflow Reference Rules =====
  {
    rule_id: 'rule_workflow_always_use',
    name: 'Workflow "Always Use" Reference',
    description: 'Resolves references like "the workflow we always use" or "standard workflow"',
    applies_to_concepts: ['workflow', 'task'],
    applies_to_slots: ['workflow_ref', 'target_workflow'],
    patterns: [
      { type: 'phrase', value: 'workflow we always use', weight: 1.0, examples: ['the workflow we always use', "workflow we've always used"] },
      { type: 'phrase', value: 'standard workflow', weight: 0.9, examples: ['our standard workflow', 'the standard workflow'] },
      { type: 'phrase', value: 'usual workflow', weight: 0.9, examples: ['the usual workflow', 'our usual workflow'] },
      { type: 'keyword', value: 'always use', weight: 0.7 },
      { type: 'keyword', value: 'standard', weight: 0.5 },
    ],
    required_slots: ['workflow_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.workflow.get_most_used',
        args_template: { domain: '{{domain}}', team_id: '{{team_id}}', limit: 5 },
        max_results: 5,
        purpose: 'Get most frequently used workflows',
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
      question_template: 'Which workflow did you mean? I found these frequently used workflows:',
      include_previews: true,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.85,
      ask_min_confidence: 0.55,
    },
    examples: [
      {
        input_text: 'Start the photo shoot using the workflow we always use',
        expected_tool_calls: [{ tool_name: 'groovy.workflow.get_most_used', args: { domain: 'fashion', limit: 5 } }],
        expected_resolution: { status: 'resolved', resolved_id: 'wf_photo_001' },
      },
    ],
    domain: undefined,
    priority: 100,
  },
  {
    rule_id: 'rule_workflow_last_time',
    name: 'Workflow "Last Time" Reference',
    description: 'Resolves references like "same workflow as last time" or "last workflow"',
    applies_to_concepts: ['workflow'],
    applies_to_slots: ['workflow_ref', 'target_workflow'],
    patterns: [
      { type: 'phrase', value: 'same as last time', weight: 1.0, examples: ['same workflow as last time'] },
      { type: 'phrase', value: 'last workflow', weight: 0.9, examples: ['the last workflow', 'use last workflow'] },
      { type: 'phrase', value: 'previous workflow', weight: 0.9 },
      { type: 'phrase', value: 'workflow we used', weight: 0.8, examples: ['the workflow we used yesterday'] },
      { type: 'keyword', value: 'last time', weight: 0.6 },
      { type: 'keyword', value: 'recent', weight: 0.5 },
    ],
    required_slots: ['workflow_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.workflow.list_recent',
        args_template: { user_id: '{{user_id}}', team_id: '{{team_id}}', limit: 5 },
        max_results: 5,
        purpose: 'Get recently used workflows',
        order: 1,
      },
    ],
    ranking: {
      method: 'heuristic',
      weights: { recency: 0.7, usage: 0.1, tagMatch: 0.1, nameMatch: 0.0, contextMatch: 0.1 },
    },
    disambiguation: {
      ask_if_ambiguous: true,
      max_candidates: 3,
      question_template: 'Which workflow did you mean? Here are your recent workflows:',
      include_previews: true,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.80,
      ask_min_confidence: 0.50,
    },
    examples: [
      {
        input_text: 'Run the same workflow as last time',
        expected_tool_calls: [{ tool_name: 'groovy.workflow.list_recent', args: { limit: 5 } }],
        expected_resolution: { status: 'resolved' },
      },
    ],
    domain: undefined,
    priority: 95,
  },
  {
    rule_id: 'rule_workflow_search',
    name: 'Workflow Search Reference',
    description: 'Resolves workflow references by searching for name matches',
    applies_to_concepts: ['workflow'],
    applies_to_slots: ['workflow_ref', 'target_workflow'],
    patterns: [
      { type: 'phrase', value: 'workflow for', weight: 0.8, examples: ['the workflow for photo shoots'] },
      { type: 'phrase', value: 'workflow called', weight: 0.9, examples: ['the workflow called Sample Approval'] },
      { type: 'keyword', value: 'workflow', weight: 0.3 },
    ],
    required_slots: ['workflow_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.workflow.search',
        args_template: { query: '{{extracted_name}}', domain: '{{domain}}', limit: 10 },
        max_results: 10,
        purpose: 'Search workflows by name/description',
        order: 1,
      },
    ],
    ranking: {
      method: 'heuristic',
      weights: { recency: 0.1, usage: 0.2, tagMatch: 0.2, nameMatch: 0.4, contextMatch: 0.1 },
    },
    disambiguation: {
      ask_if_ambiguous: true,
      max_candidates: 4,
      question_template: 'I found several workflows that match. Which one did you mean?',
      include_previews: true,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.90,
      ask_min_confidence: 0.50,
    },
    examples: [
      {
        input_text: 'Start the photo shoot workflow',
        expected_tool_calls: [{ tool_name: 'groovy.workflow.search', args: { query: 'photo shoot' } }],
        expected_resolution: { status: 'resolved' },
      },
    ],
    domain: undefined,
    priority: 80,
  },

  // ===== Playbook Reference Rules =====
  {
    rule_id: 'rule_playbook_always_use',
    name: 'Playbook "Always Use" Reference',
    description: 'Resolves references like "the playbook we always use"',
    applies_to_concepts: ['playbook'],
    applies_to_slots: ['playbook_ref', 'target_playbook'],
    patterns: [
      { type: 'phrase', value: 'playbook we always use', weight: 1.0 },
      { type: 'phrase', value: 'standard playbook', weight: 0.9 },
      { type: 'phrase', value: 'usual playbook', weight: 0.9 },
      { type: 'keyword', value: 'always run', weight: 0.6 },
    ],
    required_slots: ['playbook_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.playbook.get_most_used',
        args_template: { domain: '{{domain}}', team_id: '{{team_id}}', limit: 5 },
        max_results: 5,
        purpose: 'Get most frequently used playbooks',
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
      question_template: 'Which playbook did you mean? Here are your most-used playbooks:',
      include_previews: true,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.85,
      ask_min_confidence: 0.55,
    },
    examples: [],
    domain: undefined,
    priority: 100,
  },
  {
    rule_id: 'rule_playbook_last_time',
    name: 'Playbook "Last Time" Reference',
    description: 'Resolves references like "last playbook" or "same playbook as before"',
    applies_to_concepts: ['playbook'],
    applies_to_slots: ['playbook_ref', 'target_playbook'],
    patterns: [
      { type: 'phrase', value: 'last playbook', weight: 1.0 },
      { type: 'phrase', value: 'same playbook', weight: 0.9 },
      { type: 'phrase', value: 'previous playbook', weight: 0.9 },
      { type: 'keyword', value: 'last time', weight: 0.6 },
    ],
    required_slots: ['playbook_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.playbook.list_recent',
        args_template: { user_id: '{{user_id}}', team_id: '{{team_id}}', limit: 5 },
        max_results: 5,
        purpose: 'Get recently used playbooks',
        order: 1,
      },
    ],
    ranking: {
      method: 'heuristic',
      weights: { recency: 0.7, usage: 0.1, tagMatch: 0.1, nameMatch: 0.0, contextMatch: 0.1 },
    },
    disambiguation: {
      ask_if_ambiguous: true,
      max_candidates: 3,
      question_template: 'Which playbook did you mean? Here are your recent playbooks:',
      include_previews: true,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.80,
      ask_min_confidence: 0.50,
    },
    examples: [],
    domain: undefined,
    priority: 95,
  },

  // ===== Stage/Step Reference Rules =====
  {
    rule_id: 'rule_stage_ordinal',
    name: 'Stage Ordinal Reference',
    description: 'Resolves references like "step 3" or "the second stage"',
    applies_to_concepts: ['workflow'],
    applies_to_slots: ['stage_ref', 'target_stage'],
    patterns: [
      { type: 'regex', value: 'step\\s*(\\d+)', weight: 1.0, examples: ['step 3', 'step 1'] },
      { type: 'regex', value: 'stage\\s*(\\d+)', weight: 1.0, examples: ['stage 2'] },
      { type: 'phrase', value: 'first stage', weight: 0.9 },
      { type: 'phrase', value: 'second stage', weight: 0.9 },
      { type: 'phrase', value: 'third stage', weight: 0.9 },
      { type: 'phrase', value: 'last stage', weight: 0.9 },
      { type: 'phrase', value: 'final stage', weight: 0.9 },
    ],
    required_slots: ['stage_ref', 'workflow_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.workflow.get_by_id',
        args_template: { workflow_id: '{{resolved_workflow_id}}', include_stages: true },
        max_results: 1,
        purpose: 'Get workflow stages to resolve ordinal reference',
        order: 1,
        condition: 'workflow_resolved',
      },
    ],
    ranking: {
      method: 'heuristic',
      weights: { recency: 0.0, usage: 0.0, tagMatch: 0.0, nameMatch: 0.0, contextMatch: 1.0 },
    },
    disambiguation: {
      ask_if_ambiguous: false,
      max_candidates: 0,
      question_template: '',
      include_previews: false,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.95,
      ask_min_confidence: 0.70,
    },
    examples: [
      {
        input_text: 'Change step 3 to require approval',
        expected_resolution: { status: 'resolved' },
        notes: 'Requires workflow to be resolved first',
      },
    ],
    domain: undefined,
    priority: 90,
  },

  // ===== User Reference Rules =====
  {
    rule_id: 'rule_user_search',
    name: 'User Search Reference',
    description: 'Resolves user references by name search',
    applies_to_concepts: ['task', 'workflow'],
    applies_to_slots: ['assignee_ref', 'user_ref', 'target_user'],
    patterns: [
      { type: 'phrase', value: 'assign to', weight: 0.8, examples: ['assign to Sarah'] },
      { type: 'phrase', value: 'give to', weight: 0.7 },
      { type: 'phrase', value: 'hand off to', weight: 0.7 },
      { type: 'keyword', value: '@', weight: 0.9, examples: ['@sarah'] },
    ],
    required_slots: ['user_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.user.search',
        args_template: { query: '{{extracted_name}}', team_id: '{{team_id}}', limit: 5 },
        max_results: 5,
        purpose: 'Search users by name',
        order: 1,
      },
    ],
    ranking: {
      method: 'heuristic',
      weights: { recency: 0.1, usage: 0.1, tagMatch: 0.0, nameMatch: 0.6, contextMatch: 0.2 },
    },
    disambiguation: {
      ask_if_ambiguous: true,
      max_candidates: 3,
      question_template: 'Which user did you mean?',
      include_previews: true,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.90,
      ask_min_confidence: 0.55,
    },
    examples: [],
    domain: undefined,
    priority: 85,
  },

  // ===== Item/Code Reference Rules =====
  {
    rule_id: 'rule_item_code_lookup',
    name: 'Item Code Lookup',
    description: 'Resolves item references by QR code, barcode, or SKU',
    applies_to_concepts: ['item_update', 'task'],
    applies_to_slots: ['item_ref', 'target_item'],
    patterns: [
      { type: 'regex', value: '[A-Z]{2,}-\\d{4}-\\d{3}', weight: 1.0, examples: ['SAMPLE-2024-001'] },
      { type: 'regex', value: 'SKU[:\\s]*[A-Z0-9]+', weight: 0.9, examples: ['SKU: ABC123'] },
      { type: 'keyword', value: 'scan', weight: 0.6, examples: ['I scanned this item'] },
      { type: 'keyword', value: 'barcode', weight: 0.7 },
      { type: 'keyword', value: 'QR', weight: 0.7 },
    ],
    required_slots: ['item_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.item.lookup_by_code',
        args_template: { code: '{{extracted_code}}', code_type: 'auto' },
        max_results: 1,
        purpose: 'Look up item by code',
        order: 1,
      },
    ],
    ranking: {
      method: 'heuristic',
      weights: { recency: 0.0, usage: 0.0, tagMatch: 0.0, nameMatch: 1.0, contextMatch: 0.0 },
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
    examples: [
      {
        input_text: 'Update the status for SAMPLE-2024-001',
        expected_tool_calls: [{ tool_name: 'groovy.item.lookup_by_code', args: { code: 'SAMPLE-2024-001' } }],
        expected_resolution: { status: 'resolved' },
      },
    ],
    domain: undefined,
    priority: 95,
  },

  // ===== Task Reference Rules =====
  {
    rule_id: 'rule_task_that',
    name: 'Task "That" Reference',
    description: 'Resolves references like "that task" from recent context',
    applies_to_concepts: ['task'],
    applies_to_slots: ['task_ref', 'target_task'],
    patterns: [
      { type: 'phrase', value: 'that task', weight: 1.0 },
      { type: 'phrase', value: 'this task', weight: 0.9 },
      { type: 'phrase', value: 'the task', weight: 0.6 },
      { type: 'keyword', value: 'it', weight: 0.3 },
    ],
    required_slots: ['task_ref'],
    retrieval_plan: [
      {
        tool_name: 'groovy.task.search',
        args_template: { query: '{{context_keywords}}', assignee: '{{user_id}}', status: ['pending', 'in_progress'], limit: 5 },
        max_results: 5,
        purpose: 'Search recent tasks in context',
        order: 1,
      },
    ],
    ranking: {
      method: 'heuristic',
      weights: { recency: 0.5, usage: 0.0, tagMatch: 0.1, nameMatch: 0.2, contextMatch: 0.2 },
    },
    disambiguation: {
      ask_if_ambiguous: true,
      max_candidates: 3,
      question_template: 'Which task are you referring to?',
      include_previews: true,
    },
    thresholds: {
      auto_resolve_min_confidence: 0.80,
      ask_min_confidence: 0.50,
    },
    examples: [],
    domain: undefined,
    priority: 70,
  },
];

// ===== Default Fixtures =====

export const DEFAULT_RESOLVER_FIXTURES = [
  {
    fixture_id: 'fixture_fashion_demo',
    name: 'Fashion Demo Fixture',
    description: 'Demo data for fashion domain resolver testing',
    domain: 'fashion',
    workflows: [
      {
        id: 'wf_photo_001',
        name: 'Photo Shoot Workflow',
        description: 'Standard workflow for fashion photo shoots',
        tags: ['photo', 'shoot', 'fashion'],
        domain: 'fashion',
        stages: [
          { stage_id: 'prep', name: 'Preparation', order: 1 },
          { stage_id: 'shoot', name: 'Shoot Day', order: 2 },
          { stage_id: 'review', name: 'Review & Select', order: 3 },
          { stage_id: 'edit', name: 'Editing', order: 4 },
          { stage_id: 'approve', name: 'Final Approval', order: 5 },
        ],
        usage_count: 150,
        usage_score: 95,
        last_used_at: '2024-01-15T10:00:00Z',
      },
      {
        id: 'wf_sample_001',
        name: 'Sample Request Workflow',
        description: 'Workflow for requesting and tracking samples',
        tags: ['sample', 'request', 'tracking'],
        domain: 'fashion',
        stages: [
          { stage_id: 'request', name: 'Request', order: 1 },
          { stage_id: 'source', name: 'Sourcing', order: 2 },
          { stage_id: 'ship', name: 'Shipping', order: 3 },
          { stage_id: 'receive', name: 'Received', order: 4 },
        ],
        usage_count: 120,
        usage_score: 80,
        last_used_at: '2024-01-14T15:30:00Z',
      },
      {
        id: 'wf_approval_001',
        name: 'Design Approval Workflow',
        description: 'Multi-stage design approval process',
        tags: ['design', 'approval'],
        domain: 'fashion',
        stages: [
          { stage_id: 'draft', name: 'Draft', order: 1 },
          { stage_id: 'team_review', name: 'Team Review', order: 2 },
          { stage_id: 'director_review', name: 'Director Review', order: 3 },
          { stage_id: 'approved', name: 'Approved', order: 4 },
        ],
        usage_count: 80,
        usage_score: 60,
        last_used_at: '2024-01-13T09:00:00Z',
      },
    ],
    playbooks: [
      {
        id: 'pb_sample_track_001',
        name: 'Sample Tracking Automation',
        description: 'Automatically track sample status updates',
        tags: ['sample', 'tracking', 'automation'],
        domain: 'fashion',
        trigger_type: 'event',
        run_count: 200,
        usage_score: 90,
        last_used_at: '2024-01-15T11:00:00Z',
      },
      {
        id: 'pb_daily_status_001',
        name: 'Daily Status Report',
        description: 'Generate and send daily status reports',
        tags: ['status', 'report', 'daily'],
        domain: 'fashion',
        trigger_type: 'scheduled',
        run_count: 100,
        usage_score: 70,
        last_used_at: '2024-01-15T08:00:00Z',
      },
    ],
    users: [
      { id: 'user_sarah_001', name: 'Sarah Johnson', email: 'sarah@example.com', role: 'designer', team_id: 'team_design_001' },
      { id: 'user_mike_001', name: 'Mike Chen', email: 'mike@example.com', role: 'photographer', team_id: 'team_photo_001' },
      { id: 'user_emma_001', name: 'Emma Davis', email: 'emma@example.com', role: 'manager', team_id: 'team_design_001' },
    ],
    teams: [
      { id: 'team_design_001', name: 'Design Team', domain: 'fashion', member_count: 8 },
      { id: 'team_photo_001', name: 'Photography Team', domain: 'fashion', member_count: 5 },
    ],
    items: [
      {
        id: 'item_sample_001',
        code: 'SAMPLE-2024-001',
        code_type: 'qr',
        name: 'FW24 Denim Jacket Sample',
        type: 'sample',
        status: 'in_transit',
        location: { id: 'loc_ny', name: 'NY Showroom' },
      },
      {
        id: 'item_sample_002',
        code: 'SAMPLE-2024-002',
        code_type: 'qr',
        name: 'SS24 Silk Blouse Sample',
        type: 'sample',
        status: 'received',
        location: { id: 'loc_la', name: 'LA Office' },
      },
    ],
    usage_stats: {
      workflow_usage: {
        wf_photo_001: 150,
        wf_sample_001: 120,
        wf_approval_001: 80,
      },
      playbook_usage: {
        pb_sample_track_001: 200,
        pb_daily_status_001: 100,
      },
    },
    aliases: {
      workflows: {
        'photo shoot': 'wf_photo_001',
        'sample tracking': 'wf_sample_001',
      },
      users: {
        'sarah': 'user_sarah_001',
        'sj': 'user_sarah_001',
        'mike': 'user_mike_001',
      },
    },
  },
];

// ===== Seed Mutation =====

export const seedDefaultResolverRules = mutation({
  args: {
    force: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();
    const results = {
      rulesCreated: 0,
      rulesSkipped: 0,
      fixturesCreated: 0,
      fixturesSkipped: 0,
      errors: [] as string[],
    };

    // Seed rules
    for (const ruleDef of DEFAULT_RESOLVER_RULES) {
      const existing = await ctx.db
        .query('resolverRules')
        .withIndex('by_rule_id', (q) => q.eq('rule_id', ruleDef.rule_id))
        .first();

      if (existing && !args.force) {
        results.rulesSkipped++;
        continue;
      }

      if (existing && args.force) {
        await ctx.db.patch(existing._id, {
          ...ruleDef,
          is_active: true,
          version: existing.version + 1,
          updated_at: now,
        });
        results.rulesCreated++;
      } else {
        await ctx.db.insert('resolverRules', {
          ...ruleDef,
          is_active: true,
          version: 1,
          created_at: now,
          updated_at: now,
        });
        results.rulesCreated++;
      }
    }

    // Seed fixtures
    for (const fixtureDef of DEFAULT_RESOLVER_FIXTURES) {
      const existing = await ctx.db
        .query('resolverFixtures')
        .withIndex('by_fixture_id', (q) => q.eq('fixture_id', fixtureDef.fixture_id))
        .first();

      if (existing && !args.force) {
        results.fixturesSkipped++;
        continue;
      }

      if (existing && args.force) {
        await ctx.db.patch(existing._id, {
          ...fixtureDef,
          is_active: true,
          updated_at: now,
        });
        results.fixturesCreated++;
      } else {
        await ctx.db.insert('resolverFixtures', {
          ...fixtureDef,
          is_active: true,
          created_at: now,
          updated_at: now,
        });
        results.fixturesCreated++;
      }
    }

    return results;
  },
});

// Query to check resolver seed status
export const getResolverSeedStatus = mutation({
  args: {},
  handler: async (ctx) => {
    const ruleCount = (await ctx.db.query('resolverRules').collect()).length;
    const fixtureCount = (await ctx.db.query('resolverFixtures').collect()).length;

    return {
      totalRules: ruleCount,
      totalFixtures: fixtureCount,
      expectedRules: DEFAULT_RESOLVER_RULES.length,
      expectedFixtures: DEFAULT_RESOLVER_FIXTURES.length,
      needsSeed: ruleCount === 0 || fixtureCount === 0,
    };
  },
});
