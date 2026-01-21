import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

// Get the active prompt for an agent
export const getActivePrompt = query({
  args: { agentName: v.string() },
  handler: async (ctx, args) => {
    const prompts = await ctx.db
      .query('agentPrompts')
      .withIndex('by_agent_active', (q) =>
        q.eq('agentName', args.agentName).eq('isActive', true)
      )
      .collect();

    return prompts[0] || null;
  },
});

// Get all versions for an agent
export const getVersionHistory = query({
  args: { agentName: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('agentPrompts')
      .withIndex('by_agent', (q) => q.eq('agentName', args.agentName))
      .order('desc')
      .collect();
  },
});

// Get a specific version
export const getVersion = query({
  args: {
    agentName: v.string(),
    version: v.number(),
  },
  handler: async (ctx, args) => {
    const prompts = await ctx.db
      .query('agentPrompts')
      .withIndex('by_agent_version', (q) =>
        q.eq('agentName', args.agentName).eq('version', args.version)
      )
      .collect();

    return prompts[0] || null;
  },
});

// List all agents with their active versions
export const listAllAgents = query({
  args: {},
  handler: async (ctx) => {
    const allPrompts = await ctx.db.query('agentPrompts').collect();

    // Group by agent name and find active version
    const agentMap = new Map<string, {
      agentName: string;
      activeVersion: number | null;
      totalVersions: number;
      lastUpdated: string;
    }>();

    for (const prompt of allPrompts) {
      const existing = agentMap.get(prompt.agentName);
      if (!existing) {
        agentMap.set(prompt.agentName, {
          agentName: prompt.agentName,
          activeVersion: prompt.isActive ? prompt.version : null,
          totalVersions: 1,
          lastUpdated: prompt.createdAt,
        });
      } else {
        existing.totalVersions++;
        if (prompt.isActive) {
          existing.activeVersion = prompt.version;
        }
        if (prompt.createdAt > existing.lastUpdated) {
          existing.lastUpdated = prompt.createdAt;
        }
      }
    }

    return Array.from(agentMap.values()).sort((a, b) =>
      a.agentName.localeCompare(b.agentName)
    );
  },
});

// Create a new version (never overwrites existing)
export const createVersion = mutation({
  args: {
    agentName: v.string(),
    systemPrompt: v.string(),
    description: v.optional(v.string()),
    createdBy: v.optional(v.string()),
    activateImmediately: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    // Get current highest version for this agent
    const existingVersions = await ctx.db
      .query('agentPrompts')
      .withIndex('by_agent', (q) => q.eq('agentName', args.agentName))
      .order('desc')
      .collect();

    const latestVersion = existingVersions[0];
    const newVersion = (latestVersion?.version ?? 0) + 1;

    // If activating immediately, deactivate current active version
    if (args.activateImmediately) {
      const currentActive = existingVersions.find(p => p.isActive);
      if (currentActive) {
        await ctx.db.patch(currentActive._id, { isActive: false });
      }
    }

    // Create the new version
    const promptId = await ctx.db.insert('agentPrompts', {
      agentName: args.agentName,
      version: newVersion,
      versionLabel: `v${newVersion}`,
      isActive: args.activateImmediately ?? false,
      systemPrompt: args.systemPrompt,
      createdAt: new Date().toISOString(),
      createdBy: args.createdBy,
      description: args.description,
      parentVersion: latestVersion?.version,
      changeSummary: latestVersion
        ? `Updated from v${latestVersion.version}`
        : 'Initial version',
    });

    return { promptId, version: newVersion };
  },
});

// Set a version as active (deactivates current active)
export const setActiveVersion = mutation({
  args: {
    agentName: v.string(),
    version: v.number(),
  },
  handler: async (ctx, args) => {
    // Deactivate current active version
    const currentActive = await ctx.db
      .query('agentPrompts')
      .withIndex('by_agent_active', (q) =>
        q.eq('agentName', args.agentName).eq('isActive', true)
      )
      .collect();

    for (const prompt of currentActive) {
      await ctx.db.patch(prompt._id, { isActive: false });
    }

    // Activate the target version
    const targetVersions = await ctx.db
      .query('agentPrompts')
      .withIndex('by_agent_version', (q) =>
        q.eq('agentName', args.agentName).eq('version', args.version)
      )
      .collect();

    const targetVersion = targetVersions[0];
    if (!targetVersion) {
      throw new Error(`Version ${args.version} not found for agent ${args.agentName}`);
    }

    await ctx.db.patch(targetVersion._id, { isActive: true });

    return { activated: targetVersion._id, version: args.version };
  },
});

// Update prompt stats after a run
export const updatePromptStats = mutation({
  args: {
    agentName: v.string(),
    score: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const activePrompts = await ctx.db
      .query('agentPrompts')
      .withIndex('by_agent_active', (q) =>
        q.eq('agentName', args.agentName).eq('isActive', true)
      )
      .collect();

    const activePrompt = activePrompts[0];
    if (!activePrompt) return;

    const currentStats = activePrompt.stats ?? {
      runsCount: 0,
      avgScore: 0,
      lastUsed: '',
    };

    const newRunsCount = currentStats.runsCount + 1;
    const newAvgScore = args.score !== undefined
      ? ((currentStats.avgScore * currentStats.runsCount) + args.score) / newRunsCount
      : currentStats.avgScore;

    await ctx.db.patch(activePrompt._id, {
      stats: {
        runsCount: newRunsCount,
        avgScore: Math.round(newAvgScore * 10) / 10,
        lastUsed: new Date().toISOString(),
      },
    });
  },
});

// Delete a version (cannot delete active version)
export const deleteVersion = mutation({
  args: {
    agentName: v.string(),
    version: v.number(),
  },
  handler: async (ctx, args) => {
    const targetVersions = await ctx.db
      .query('agentPrompts')
      .withIndex('by_agent_version', (q) =>
        q.eq('agentName', args.agentName).eq('version', args.version)
      )
      .collect();

    const targetVersion = targetVersions[0];
    if (!targetVersion) {
      throw new Error(`Version ${args.version} not found for agent ${args.agentName}`);
    }

    if (targetVersion.isActive) {
      throw new Error('Cannot delete the active version. Set another version as active first.');
    }

    await ctx.db.delete(targetVersion._id);

    return { deleted: true };
  },
});

// Seed initial prompts (for migration)
export const seedInitialPrompts = mutation({
  args: {
    prompts: v.array(v.object({
      agentName: v.string(),
      systemPrompt: v.string(),
      description: v.optional(v.string()),
    })),
  },
  handler: async (ctx, args) => {
    const results: Array<{ agentName: string; version: number }> = [];

    for (const prompt of args.prompts) {
      // Check if agent already has prompts
      const existing = await ctx.db
        .query('agentPrompts')
        .withIndex('by_agent', (q) => q.eq('agentName', prompt.agentName))
        .first();

      if (existing) {
        // Skip if already exists
        results.push({ agentName: prompt.agentName, version: existing.version });
        continue;
      }

      // Create initial version
      await ctx.db.insert('agentPrompts', {
        agentName: prompt.agentName,
        version: 1,
        versionLabel: 'v1',
        isActive: true,
        systemPrompt: prompt.systemPrompt,
        createdAt: new Date().toISOString(),
        description: prompt.description || 'Initial version',
      });

      results.push({ agentName: prompt.agentName, version: 1 });
    }

    return results;
  },
});
