import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

// List all contracts
export const listAll = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query('entityContracts').collect();
  },
});

// Get active contract for an entity type
export const getActiveContract = query({
  args: { entityType: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('entityContracts')
      .withIndex('by_entity_active', (q) =>
        q.eq('entityType', args.entityType).eq('isActive', true)
      )
      .first();
  },
});

// Get all versions for an entity type
export const getVersions = query({
  args: { entityType: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('entityContracts')
      .withIndex('by_entity_type', (q) => q.eq('entityType', args.entityType))
      .order('desc')
      .collect();
  },
});

// Get specific version
export const getVersion = query({
  args: {
    entityType: v.string(),
    version: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('entityContracts')
      .withIndex('by_entity_version', (q) =>
        q.eq('entityType', args.entityType).eq('version', args.version)
      )
      .first();
  },
});

// List all entity types with their active versions
export const listAllEntityTypes = query({
  args: {},
  handler: async (ctx) => {
    const contracts = await ctx.db.query('entityContracts').collect();

    // Group by entity type
    const byType = new Map<
      string,
      { activeVersion: number | null; totalVersions: number }
    >();

    for (const contract of contracts) {
      const existing = byType.get(contract.entityType) || {
        activeVersion: null,
        totalVersions: 0,
      };
      existing.totalVersions++;
      if (contract.isActive) {
        existing.activeVersion = contract.version;
      }
      byType.set(contract.entityType, existing);
    }

    return Array.from(byType.entries()).map(([entityType, data]) => ({
      entityType,
      ...data,
    }));
  },
});

// Get multiple contracts by entity types (for batch loading)
export const getContractsByTypes = query({
  args: { entityTypes: v.array(v.string()) },
  handler: async (ctx, args) => {
    const contracts = [];
    for (const entityType of args.entityTypes) {
      const contract = await ctx.db
        .query('entityContracts')
        .withIndex('by_entity_active', (q) =>
          q.eq('entityType', entityType).eq('isActive', true)
        )
        .first();
      if (contract) {
        contracts.push(contract);
      }
    }
    return contracts;
  },
});

// Create a new contract version
export const create = mutation({
  args: {
    entityType: v.string(),
    schema: v.object({
      type: v.literal('object'),
      properties: v.any(),
      required: v.array(v.string()),
      definitions: v.optional(v.any()),
    }),
    compactDescription: v.string(),
    fieldDescriptions: v.any(),
    inferenceHints: v.optional(v.any()),
    description: v.optional(v.string()),
    createdBy: v.optional(v.string()),
    setActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    // Get current max version for this entity type
    const existing = await ctx.db
      .query('entityContracts')
      .withIndex('by_entity_type', (q) => q.eq('entityType', args.entityType))
      .order('desc')
      .first();

    const newVersion = existing ? existing.version + 1 : 1;
    const shouldActivate = args.setActive ?? !existing; // Auto-activate if first version

    // If activating, deactivate current active version
    if (shouldActivate && existing?.isActive) {
      const activeContract = await ctx.db
        .query('entityContracts')
        .withIndex('by_entity_active', (q) =>
          q.eq('entityType', args.entityType).eq('isActive', true)
        )
        .first();
      if (activeContract) {
        await ctx.db.patch(activeContract._id, { isActive: false });
      }
    }

    // Estimate token count (~4 chars per token)
    const tokenCount = Math.ceil(args.compactDescription.length / 4);

    const contractId = await ctx.db.insert('entityContracts', {
      entityType: args.entityType,
      version: newVersion,
      versionLabel: `v${newVersion}`,
      isActive: shouldActivate,
      schema: args.schema,
      compactDescription: args.compactDescription,
      fieldDescriptions: args.fieldDescriptions,
      inferenceHints: args.inferenceHints,
      description: args.description,
      createdBy: args.createdBy,
      parentVersion: existing?.version,
      createdAt: new Date().toISOString(),
      tokenCount,
    });

    return { contractId, version: newVersion };
  },
});

// Update an existing contract (creates new version)
export const update = mutation({
  args: {
    id: v.id('entityContracts'),
    schema: v.optional(
      v.object({
        type: v.literal('object'),
        properties: v.any(),
        required: v.array(v.string()),
        definitions: v.optional(v.any()),
      })
    ),
    compactDescription: v.optional(v.string()),
    fieldDescriptions: v.optional(v.any()),
    inferenceHints: v.optional(v.any()),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const filtered: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        filtered[key] = value;
      }
    }

    // Update token count if description changed
    if (updates.compactDescription) {
      filtered.tokenCount = Math.ceil(updates.compactDescription.length / 4);
    }

    await ctx.db.patch(id, filtered);
  },
});

// Set active version for an entity type
export const setActive = mutation({
  args: {
    entityType: v.string(),
    version: v.number(),
  },
  handler: async (ctx, args) => {
    // Deactivate current active
    const currentActive = await ctx.db
      .query('entityContracts')
      .withIndex('by_entity_active', (q) =>
        q.eq('entityType', args.entityType).eq('isActive', true)
      )
      .first();

    if (currentActive) {
      await ctx.db.patch(currentActive._id, { isActive: false });
    }

    // Activate the requested version
    const toActivate = await ctx.db
      .query('entityContracts')
      .withIndex('by_entity_version', (q) =>
        q.eq('entityType', args.entityType).eq('version', args.version)
      )
      .first();

    if (toActivate) {
      await ctx.db.patch(toActivate._id, { isActive: true });
    }
  },
});

// Delete a contract version (cannot delete active)
export const remove = mutation({
  args: { id: v.id('entityContracts') },
  handler: async (ctx, args) => {
    const contract = await ctx.db.get(args.id);
    if (!contract) return;

    if (contract.isActive) {
      throw new Error('Cannot delete active contract version');
    }

    await ctx.db.delete(args.id);
  },
});

// Seed initial contracts
export const seed = mutation({
  args: {
    contracts: v.array(
      v.object({
        entityType: v.string(),
        schema: v.object({
          type: v.literal('object'),
          properties: v.any(),
          required: v.array(v.string()),
          definitions: v.optional(v.any()),
        }),
        compactDescription: v.string(),
        fieldDescriptions: v.any(),
        inferenceHints: v.optional(v.any()),
        description: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const results = [];

    for (const contract of args.contracts) {
      // Check if already exists
      const existing = await ctx.db
        .query('entityContracts')
        .withIndex('by_entity_type', (q) => q.eq('entityType', contract.entityType))
        .first();

      if (existing) {
        results.push({ entityType: contract.entityType, status: 'skipped' });
        continue;
      }

      const tokenCount = Math.ceil(contract.compactDescription.length / 4);

      await ctx.db.insert('entityContracts', {
        entityType: contract.entityType,
        version: 1,
        versionLabel: 'v1',
        isActive: true,
        schema: contract.schema,
        compactDescription: contract.compactDescription,
        fieldDescriptions: contract.fieldDescriptions,
        inferenceHints: contract.inferenceHints,
        description: contract.description,
        createdAt: new Date().toISOString(),
        tokenCount,
      });

      results.push({ entityType: contract.entityType, status: 'created' });
    }

    return results;
  },
});
