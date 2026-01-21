import { mutation, query } from './_generated/server';
import { v } from 'convex/values';

// ===== Resolver Rule Types =====

export interface ResolverRulePattern {
  type: 'phrase' | 'regex' | 'keyword';
  value: string;
  weight: number;
  examples?: string[];
}

export interface RetrievalPlanStep {
  tool_name: string;
  args_template: Record<string, unknown>;
  max_results: number;
  purpose: string;
  order: number;
  condition?: string;
}

export interface RankingConfig {
  method: 'heuristic' | 'llm' | 'hybrid';
  weights: {
    recency: number;
    usage: number;
    tagMatch: number;
    nameMatch: number;
    contextMatch: number;
  };
  llm_prompt_template?: string;
}

export interface DisambiguationConfig {
  ask_if_ambiguous: boolean;
  max_candidates: number;
  question_template: string;
  include_previews: boolean;
}

export interface ThresholdConfig {
  auto_resolve_min_confidence: number;
  ask_min_confidence: number;
  min_pattern_score?: number;
}

export interface ResolverRuleExample {
  input_text: string;
  context?: Record<string, unknown>;
  expected_tool_calls?: Array<{
    tool_name: string;
    args: Record<string, unknown>;
  }>;
  expected_resolution?: {
    resolved_id?: string;
    candidates?: Array<Record<string, unknown>>;
    status: 'resolved' | 'ambiguous' | 'missing';
  };
  notes?: string;
}

// ===== Queries =====

/**
 * List all resolver rules with optional filtering
 */
export const listRules = query({
  args: {
    activeOnly: v.optional(v.boolean()),
    domain: v.optional(v.string()),
    concept: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let query = ctx.db.query('resolverRules');

    if (args.activeOnly !== false) {
      // Default to active only
      query = query.filter((q) => q.eq(q.field('is_active'), true));
    }

    if (args.domain) {
      query = query.filter((q) =>
        q.or(
          q.eq(q.field('domain'), args.domain),
          q.eq(q.field('domain'), undefined)
        )
      );
    }

    const rules = await query.collect();

    // Filter by concept if specified
    if (args.concept) {
      return rules.filter((rule) =>
        rule.applies_to_concepts.includes(args.concept!)
      );
    }

    // Sort by priority (descending)
    return rules.sort((a, b) => b.priority - a.priority);
  },
});

/**
 * Get a single resolver rule by ID
 */
export const getRule = query({
  args: {
    rule_id: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('resolverRules')
      .withIndex('by_rule_id', (q) => q.eq('rule_id', args.rule_id))
      .first();
  },
});

/**
 * Get rules that apply to specific concepts/slots
 */
export const getRulesForSlots = query({
  args: {
    concepts: v.array(v.string()),
    slots: v.array(v.string()),
    domain: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let query = ctx.db
      .query('resolverRules')
      .filter((q) => q.eq(q.field('is_active'), true));

    if (args.domain) {
      query = query.filter((q) =>
        q.or(
          q.eq(q.field('domain'), args.domain),
          q.eq(q.field('domain'), undefined)
        )
      );
    }

    const rules = await query.collect();

    // Filter by concepts or slots
    const matchingRules = rules.filter((rule) => {
      const conceptMatch = rule.applies_to_concepts.some((c) =>
        args.concepts.includes(c)
      );
      const slotMatch = rule.applies_to_slots.some((s) =>
        args.slots.includes(s)
      );
      return conceptMatch || slotMatch;
    });

    // Sort by priority
    return matchingRules.sort((a, b) => b.priority - a.priority);
  },
});

/**
 * Get default rules for a domain
 */
export const getDefaultRulesByDomain = query({
  args: {
    domain: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let query = ctx.db
      .query('resolverRules')
      .filter((q) => q.eq(q.field('is_active'), true));

    if (args.domain) {
      query = query.filter((q) =>
        q.or(
          q.eq(q.field('domain'), args.domain),
          q.eq(q.field('domain'), undefined)
        )
      );
    } else {
      // Global rules only
      query = query.filter((q) => q.eq(q.field('domain'), undefined));
    }

    const rules = await query.collect();
    return rules.sort((a, b) => b.priority - a.priority);
  },
});

// ===== Mutations =====

/**
 * Create a new resolver rule
 */
export const createRule = mutation({
  args: {
    rule_id: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    applies_to_concepts: v.array(v.string()),
    applies_to_slots: v.array(v.string()),
    patterns: v.array(
      v.object({
        type: v.string(),
        value: v.string(),
        weight: v.number(),
        examples: v.optional(v.array(v.string())),
      })
    ),
    required_slots: v.array(v.string()),
    retrieval_plan: v.array(
      v.object({
        tool_name: v.string(),
        args_template: v.any(),
        max_results: v.number(),
        purpose: v.string(),
        order: v.number(),
        condition: v.optional(v.string()),
      })
    ),
    ranking: v.object({
      method: v.string(),
      weights: v.object({
        recency: v.number(),
        usage: v.number(),
        tagMatch: v.number(),
        nameMatch: v.number(),
        contextMatch: v.number(),
      }),
      llm_prompt_template: v.optional(v.string()),
    }),
    disambiguation: v.object({
      ask_if_ambiguous: v.boolean(),
      max_candidates: v.number(),
      question_template: v.string(),
      include_previews: v.boolean(),
    }),
    thresholds: v.object({
      auto_resolve_min_confidence: v.number(),
      ask_min_confidence: v.number(),
      min_pattern_score: v.optional(v.number()),
    }),
    examples: v.array(
      v.object({
        input_text: v.string(),
        context: v.optional(v.any()),
        expected_tool_calls: v.optional(
          v.array(
            v.object({
              tool_name: v.string(),
              args: v.any(),
            })
          )
        ),
        expected_resolution: v.optional(
          v.object({
            resolved_id: v.optional(v.string()),
            candidates: v.optional(v.array(v.any())),
            status: v.string(),
          })
        ),
        notes: v.optional(v.string()),
      })
    ),
    domain: v.optional(v.string()),
    priority: v.number(),
    created_by: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();

    // Check for duplicate rule_id
    const existing = await ctx.db
      .query('resolverRules')
      .withIndex('by_rule_id', (q) => q.eq('rule_id', args.rule_id))
      .first();

    if (existing) {
      throw new Error(`Resolver rule with id '${args.rule_id}' already exists`);
    }

    const ruleId = await ctx.db.insert('resolverRules', {
      ...args,
      is_active: true,
      version: 1,
      created_at: now,
      updated_at: now,
    });

    return { _id: ruleId, rule_id: args.rule_id };
  },
});

/**
 * Update an existing resolver rule
 */
export const updateRule = mutation({
  args: {
    rule_id: v.string(),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    applies_to_concepts: v.optional(v.array(v.string())),
    applies_to_slots: v.optional(v.array(v.string())),
    patterns: v.optional(
      v.array(
        v.object({
          type: v.string(),
          value: v.string(),
          weight: v.number(),
          examples: v.optional(v.array(v.string())),
        })
      )
    ),
    required_slots: v.optional(v.array(v.string())),
    retrieval_plan: v.optional(
      v.array(
        v.object({
          tool_name: v.string(),
          args_template: v.any(),
          max_results: v.number(),
          purpose: v.string(),
          order: v.number(),
          condition: v.optional(v.string()),
        })
      )
    ),
    ranking: v.optional(
      v.object({
        method: v.string(),
        weights: v.object({
          recency: v.number(),
          usage: v.number(),
          tagMatch: v.number(),
          nameMatch: v.number(),
          contextMatch: v.number(),
        }),
        llm_prompt_template: v.optional(v.string()),
      })
    ),
    disambiguation: v.optional(
      v.object({
        ask_if_ambiguous: v.boolean(),
        max_candidates: v.number(),
        question_template: v.string(),
        include_previews: v.boolean(),
      })
    ),
    thresholds: v.optional(
      v.object({
        auto_resolve_min_confidence: v.number(),
        ask_min_confidence: v.number(),
        min_pattern_score: v.optional(v.number()),
      })
    ),
    examples: v.optional(
      v.array(
        v.object({
          input_text: v.string(),
          context: v.optional(v.any()),
          expected_tool_calls: v.optional(
            v.array(
              v.object({
                tool_name: v.string(),
                args: v.any(),
              })
            )
          ),
          expected_resolution: v.optional(
            v.object({
              resolved_id: v.optional(v.string()),
              candidates: v.optional(v.array(v.any())),
              status: v.string(),
            })
          ),
          notes: v.optional(v.string()),
        })
      )
    ),
    domain: v.optional(v.string()),
    priority: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();

    const existing = await ctx.db
      .query('resolverRules')
      .withIndex('by_rule_id', (q) => q.eq('rule_id', args.rule_id))
      .first();

    if (!existing) {
      throw new Error(`Resolver rule with id '${args.rule_id}' not found`);
    }

    const { rule_id, ...updates } = args;
    const filteredUpdates: Record<string, unknown> = {};

    // Only include defined values
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        filteredUpdates[key] = value;
      }
    }

    await ctx.db.patch(existing._id, {
      ...filteredUpdates,
      version: existing.version + 1,
      updated_at: now,
    });

    return { rule_id, updated: true };
  },
});

/**
 * Delete a resolver rule
 */
export const deleteRule = mutation({
  args: {
    rule_id: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('resolverRules')
      .withIndex('by_rule_id', (q) => q.eq('rule_id', args.rule_id))
      .first();

    if (!existing) {
      throw new Error(`Resolver rule with id '${args.rule_id}' not found`);
    }

    await ctx.db.delete(existing._id);

    return { rule_id: args.rule_id, deleted: true };
  },
});

/**
 * Activate a resolver rule
 */
export const activateRule = mutation({
  args: {
    rule_id: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('resolverRules')
      .withIndex('by_rule_id', (q) => q.eq('rule_id', args.rule_id))
      .first();

    if (!existing) {
      throw new Error(`Resolver rule with id '${args.rule_id}' not found`);
    }

    await ctx.db.patch(existing._id, {
      is_active: true,
      updated_at: new Date().toISOString(),
    });

    return { rule_id: args.rule_id, is_active: true };
  },
});

/**
 * Deactivate a resolver rule
 */
export const deactivateRule = mutation({
  args: {
    rule_id: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('resolverRules')
      .withIndex('by_rule_id', (q) => q.eq('rule_id', args.rule_id))
      .first();

    if (!existing) {
      throw new Error(`Resolver rule with id '${args.rule_id}' not found`);
    }

    await ctx.db.patch(existing._id, {
      is_active: false,
      updated_at: new Date().toISOString(),
    });

    return { rule_id: args.rule_id, is_active: false };
  },
});

/**
 * Duplicate a resolver rule (for creating variations)
 */
export const duplicateRule = mutation({
  args: {
    source_rule_id: v.string(),
    new_rule_id: v.string(),
    new_name: v.string(),
  },
  handler: async (ctx, args) => {
    const source = await ctx.db
      .query('resolverRules')
      .withIndex('by_rule_id', (q) => q.eq('rule_id', args.source_rule_id))
      .first();

    if (!source) {
      throw new Error(
        `Source resolver rule with id '${args.source_rule_id}' not found`
      );
    }

    // Check new ID doesn't exist
    const existing = await ctx.db
      .query('resolverRules')
      .withIndex('by_rule_id', (q) => q.eq('rule_id', args.new_rule_id))
      .first();

    if (existing) {
      throw new Error(
        `Resolver rule with id '${args.new_rule_id}' already exists`
      );
    }

    const now = new Date().toISOString();

    // Create copy
    const { _id, _creationTime, ...sourceData } = source;
    const ruleId = await ctx.db.insert('resolverRules', {
      ...sourceData,
      rule_id: args.new_rule_id,
      name: args.new_name,
      is_active: false, // Start inactive
      version: 1,
      created_at: now,
      updated_at: now,
    });

    return { _id: ruleId, rule_id: args.new_rule_id };
  },
});

// ===== Resolver Fixtures =====

/**
 * List resolver fixtures
 */
export const listFixtures = query({
  args: {
    domain: v.optional(v.string()),
    activeOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    let query = ctx.db.query('resolverFixtures');

    if (args.activeOnly !== false) {
      query = query.filter((q) => q.eq(q.field('is_active'), true));
    }

    if (args.domain) {
      query = query.filter((q) =>
        q.or(
          q.eq(q.field('domain'), args.domain),
          q.eq(q.field('domain'), undefined)
        )
      );
    }

    return await query.collect();
  },
});

/**
 * Get a single fixture by ID
 */
export const getFixture = query({
  args: {
    fixture_id: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('resolverFixtures')
      .withIndex('by_fixture_id', (q) => q.eq('fixture_id', args.fixture_id))
      .first();
  },
});

/**
 * Create a new resolver fixture
 */
export const createFixture = mutation({
  args: {
    fixture_id: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    domain: v.optional(v.string()),
    workflows: v.optional(v.array(v.any())),
    playbooks: v.optional(v.array(v.any())),
    tasks: v.optional(v.array(v.any())),
    users: v.optional(v.array(v.any())),
    teams: v.optional(v.array(v.any())),
    items: v.optional(v.array(v.any())),
    usage_stats: v.optional(v.any()),
    aliases: v.optional(v.any()),
    created_by: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();

    // Check for duplicate
    const existing = await ctx.db
      .query('resolverFixtures')
      .withIndex('by_fixture_id', (q) => q.eq('fixture_id', args.fixture_id))
      .first();

    if (existing) {
      throw new Error(
        `Resolver fixture with id '${args.fixture_id}' already exists`
      );
    }

    const fixtureId = await ctx.db.insert('resolverFixtures', {
      ...args,
      is_active: true,
      created_at: now,
      updated_at: now,
    });

    return { _id: fixtureId, fixture_id: args.fixture_id };
  },
});

/**
 * Update a resolver fixture
 */
export const updateFixture = mutation({
  args: {
    fixture_id: v.string(),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    domain: v.optional(v.string()),
    workflows: v.optional(v.array(v.any())),
    playbooks: v.optional(v.array(v.any())),
    tasks: v.optional(v.array(v.any())),
    users: v.optional(v.array(v.any())),
    teams: v.optional(v.array(v.any())),
    items: v.optional(v.array(v.any())),
    usage_stats: v.optional(v.any()),
    aliases: v.optional(v.any()),
    is_active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();

    const existing = await ctx.db
      .query('resolverFixtures')
      .withIndex('by_fixture_id', (q) => q.eq('fixture_id', args.fixture_id))
      .first();

    if (!existing) {
      throw new Error(
        `Resolver fixture with id '${args.fixture_id}' not found`
      );
    }

    const { fixture_id, ...updates } = args;
    const filteredUpdates: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        filteredUpdates[key] = value;
      }
    }

    await ctx.db.patch(existing._id, {
      ...filteredUpdates,
      updated_at: now,
    });

    return { fixture_id, updated: true };
  },
});

/**
 * Delete a resolver fixture
 */
export const deleteFixture = mutation({
  args: {
    fixture_id: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('resolverFixtures')
      .withIndex('by_fixture_id', (q) => q.eq('fixture_id', args.fixture_id))
      .first();

    if (!existing) {
      throw new Error(
        `Resolver fixture with id '${args.fixture_id}' not found`
      );
    }

    await ctx.db.delete(existing._id);

    return { fixture_id: args.fixture_id, deleted: true };
  },
});
