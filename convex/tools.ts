import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

// ===== Tool Queries =====

export const listTools = query({
  args: {
    activeOnly: v.optional(v.boolean()),
    tags: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    let tools = await ctx.db.query('tools').collect();

    if (args.activeOnly) {
      tools = tools.filter(t => t.is_active);
    }

    if (args.tags && args.tags.length > 0) {
      tools = tools.filter(t =>
        args.tags!.some(tag => t.tags.includes(tag))
      );
    }

    return tools.sort((a, b) => a.tool_name.localeCompare(b.tool_name));
  },
});

export const getToolByName = query({
  args: { tool_name: v.string() },
  handler: async (ctx, args) => {
    const tools = await ctx.db
      .query('tools')
      .withIndex('by_tool_name', (q) => q.eq('tool_name', args.tool_name))
      .collect();
    return tools[0] ?? null;
  },
});

export const getToolsByNames = query({
  args: { tool_names: v.array(v.string()) },
  handler: async (ctx, args) => {
    const tools = await ctx.db.query('tools').collect();
    return tools.filter(t => args.tool_names.includes(t.tool_name));
  },
});

export const getToolsBySideEffects = query({
  args: { side_effects: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('tools')
      .withIndex('by_side_effects', (q) => q.eq('side_effects', args.side_effects))
      .collect();
  },
});

export const getToolsByRiskLevel = query({
  args: { risk_level: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('tools')
      .withIndex('by_risk_level', (q) => q.eq('risk_level', args.risk_level))
      .collect();
  },
});

// ===== Tool Mutations =====

export const createTool = mutation({
  args: {
    tool_name: v.string(),
    title: v.string(),
    description: v.string(),
    args_schema_json: v.any(),
    returns_schema_json: v.any(),
    side_effects: v.string(),
    risk_level: v.string(),
    required_permissions: v.array(v.string()),
    tags: v.array(v.string()),
    examples: v.array(v.object({
      args: v.any(),
      returns: v.any(),
      description: v.optional(v.string()),
    })),
    version: v.optional(v.string()),
    is_active: v.optional(v.boolean()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Check for duplicate tool_name
    const existing = await ctx.db
      .query('tools')
      .withIndex('by_tool_name', (q) => q.eq('tool_name', args.tool_name))
      .first();

    if (existing) {
      throw new Error(`Tool with name "${args.tool_name}" already exists`);
    }

    const now = new Date().toISOString();
    return await ctx.db.insert('tools', {
      ...args,
      version: args.version ?? 'v1',
      is_active: args.is_active ?? true,
      created_at: now,
      updated_at: now,
    });
  },
});

export const updateTool = mutation({
  args: {
    id: v.id('tools'),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    args_schema_json: v.optional(v.any()),
    returns_schema_json: v.optional(v.any()),
    side_effects: v.optional(v.string()),
    risk_level: v.optional(v.string()),
    required_permissions: v.optional(v.array(v.string())),
    tags: v.optional(v.array(v.string())),
    examples: v.optional(v.array(v.object({
      args: v.any(),
      returns: v.any(),
      description: v.optional(v.string()),
    }))),
    version: v.optional(v.string()),
    is_active: v.optional(v.boolean()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const tool = await ctx.db.get(id);

    if (!tool) {
      throw new Error(`Tool not found: ${id}`);
    }

    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, v]) => v !== undefined)
    );

    await ctx.db.patch(id, {
      ...filteredUpdates,
      updated_at: new Date().toISOString(),
    });

    return id;
  },
});

export const deleteTool = mutation({
  args: { id: v.id('tools') },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
    return { success: true };
  },
});

export const setToolActive = mutation({
  args: {
    id: v.id('tools'),
    is_active: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      is_active: args.is_active,
      updated_at: new Date().toISOString(),
    });
    return args.id;
  },
});

// ===== Toolset Queries =====

export const listToolsets = query({
  args: {
    domain: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.domain) {
      return await ctx.db
        .query('toolsets')
        .withIndex('by_domain', (q) => q.eq('domain', args.domain))
        .collect();
    }
    return await ctx.db.query('toolsets').collect();
  },
});

export const getToolsetById = query({
  args: { toolset_id: v.string() },
  handler: async (ctx, args) => {
    const toolsets = await ctx.db
      .query('toolsets')
      .withIndex('by_toolset_id', (q) => q.eq('toolset_id', args.toolset_id))
      .collect();
    return toolsets[0] ?? null;
  },
});

export const getDefaultToolset = query({
  args: { domain: v.optional(v.string()) },
  handler: async (ctx, args) => {
    // First try to find domain-specific default
    if (args.domain) {
      const domainDefault = await ctx.db
        .query('toolsets')
        .withIndex('by_domain_default', (q) =>
          q.eq('domain', args.domain).eq('is_default', true)
        )
        .first();
      if (domainDefault) return domainDefault;
    }

    // Fall back to global default (domain = undefined)
    const globalDefault = await ctx.db
      .query('toolsets')
      .withIndex('by_default', (q) => q.eq('is_default', true))
      .first();

    return globalDefault ?? null;
  },
});

export const getToolsetWithTools = query({
  args: { toolset_id: v.string() },
  handler: async (ctx, args) => {
    const toolsets = await ctx.db
      .query('toolsets')
      .withIndex('by_toolset_id', (q) => q.eq('toolset_id', args.toolset_id))
      .collect();

    const toolset = toolsets[0];
    if (!toolset) return null;

    const allTools = await ctx.db.query('tools').collect();
    const tools = allTools.filter(t => toolset.tool_names.includes(t.tool_name));

    return {
      ...toolset,
      tools,
    };
  },
});

// ===== Toolset Mutations =====

export const createToolset = mutation({
  args: {
    toolset_id: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    tool_names: v.array(v.string()),
    is_default: v.optional(v.boolean()),
    domain: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Check for duplicate toolset_id
    const existing = await ctx.db
      .query('toolsets')
      .withIndex('by_toolset_id', (q) => q.eq('toolset_id', args.toolset_id))
      .first();

    if (existing) {
      throw new Error(`Toolset with ID "${args.toolset_id}" already exists`);
    }

    // If setting as default, unset other defaults in same domain scope
    if (args.is_default) {
      const existingDefaults = await ctx.db
        .query('toolsets')
        .withIndex('by_domain_default', (q) =>
          q.eq('domain', args.domain).eq('is_default', true)
        )
        .collect();

      for (const ts of existingDefaults) {
        await ctx.db.patch(ts._id, { is_default: false, updated_at: new Date().toISOString() });
      }
    }

    const now = new Date().toISOString();
    return await ctx.db.insert('toolsets', {
      ...args,
      is_default: args.is_default ?? false,
      created_at: now,
      updated_at: now,
    });
  },
});

export const updateToolset = mutation({
  args: {
    id: v.id('toolsets'),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    tool_names: v.optional(v.array(v.string())),
    is_default: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const toolset = await ctx.db.get(id);

    if (!toolset) {
      throw new Error(`Toolset not found: ${id}`);
    }

    // If setting as default, unset other defaults in same domain scope
    if (updates.is_default === true) {
      const existingDefaults = await ctx.db
        .query('toolsets')
        .withIndex('by_domain_default', (q) =>
          q.eq('domain', toolset.domain).eq('is_default', true)
        )
        .collect();

      for (const ts of existingDefaults) {
        if (ts._id !== id) {
          await ctx.db.patch(ts._id, { is_default: false, updated_at: new Date().toISOString() });
        }
      }
    }

    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, v]) => v !== undefined)
    );

    await ctx.db.patch(id, {
      ...filteredUpdates,
      updated_at: new Date().toISOString(),
    });

    return id;
  },
});

export const deleteToolset = mutation({
  args: { id: v.id('toolsets') },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
    return { success: true };
  },
});

export const addToolsToToolset = mutation({
  args: {
    toolset_id: v.string(),
    tool_names: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const toolsets = await ctx.db
      .query('toolsets')
      .withIndex('by_toolset_id', (q) => q.eq('toolset_id', args.toolset_id))
      .collect();

    const toolset = toolsets[0];
    if (!toolset) {
      throw new Error(`Toolset not found: ${args.toolset_id}`);
    }

    const existingNames = new Set(toolset.tool_names);
    const newNames = args.tool_names.filter(n => !existingNames.has(n));

    if (newNames.length === 0) {
      return toolset._id;
    }

    await ctx.db.patch(toolset._id, {
      tool_names: [...toolset.tool_names, ...newNames],
      updated_at: new Date().toISOString(),
    });

    return toolset._id;
  },
});

export const removeToolsFromToolset = mutation({
  args: {
    toolset_id: v.string(),
    tool_names: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const toolsets = await ctx.db
      .query('toolsets')
      .withIndex('by_toolset_id', (q) => q.eq('toolset_id', args.toolset_id))
      .collect();

    const toolset = toolsets[0];
    if (!toolset) {
      throw new Error(`Toolset not found: ${args.toolset_id}`);
    }

    const toRemove = new Set(args.tool_names);
    const filtered = toolset.tool_names.filter(n => !toRemove.has(n));

    await ctx.db.patch(toolset._id, {
      tool_names: filtered,
      updated_at: new Date().toISOString(),
    });

    return toolset._id;
  },
});
