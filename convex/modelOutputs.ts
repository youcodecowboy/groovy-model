import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

// Create a model output
export const create = mutation({
  args: {
    runId: v.id('testRuns'),
    modelId: v.string(),
    stage: v.string(),
    output: v.any(),
    latencyMs: v.number(),
    tokenCount: v.number(),
    success: v.boolean(),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const outputId = await ctx.db.insert('modelOutputs', {
      runId: args.runId,
      modelId: args.modelId,
      stage: args.stage,
      output: args.output,
      latencyMs: args.latencyMs,
      tokenCount: args.tokenCount,
      success: args.success,
      errorMessage: args.errorMessage,
      createdAt: new Date().toISOString(),
    });
    return outputId;
  },
});

// Get outputs for a run
export const getByRun = query({
  args: { runId: v.id('testRuns') },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('modelOutputs')
      .withIndex('by_run', (q) => q.eq('runId', args.runId))
      .collect();
  },
});

// Get outputs by model
export const getByModel = query({
  args: {
    modelId: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 100;
    return await ctx.db
      .query('modelOutputs')
      .withIndex('by_model', (q) => q.eq('modelId', args.modelId))
      .order('desc')
      .take(limit);
  },
});

// Compare outputs from multiple models for the same run
export const compareByRun = query({
  args: { runId: v.id('testRuns') },
  handler: async (ctx, args) => {
    const outputs = await ctx.db
      .query('modelOutputs')
      .withIndex('by_run', (q) => q.eq('runId', args.runId))
      .collect();

    // Group by model
    const byModel: Record<string, typeof outputs> = {};
    for (const output of outputs) {
      if (!byModel[output.modelId]) {
        byModel[output.modelId] = [];
      }
      byModel[output.modelId].push(output);
    }

    return {
      runId: args.runId,
      models: Object.keys(byModel),
      outputsByModel: byModel,
      totalOutputs: outputs.length,
    };
  },
});

// Get model performance stats
export const getModelStats = query({
  args: { modelId: v.string() },
  handler: async (ctx, args) => {
    const outputs = await ctx.db
      .query('modelOutputs')
      .withIndex('by_model', (q) => q.eq('modelId', args.modelId))
      .collect();

    if (outputs.length === 0) {
      return null;
    }

    const successCount = outputs.filter((o) => o.success).length;
    const totalLatency = outputs.reduce((sum, o) => sum + o.latencyMs, 0);
    const totalTokens = outputs.reduce((sum, o) => sum + o.tokenCount, 0);

    return {
      modelId: args.modelId,
      totalRuns: outputs.length,
      successRate: successCount / outputs.length,
      averageLatencyMs: totalLatency / outputs.length,
      averageTokens: totalTokens / outputs.length,
      totalTokens,
    };
  },
});

// Rate an output
export const rate = mutation({
  args: {
    outputId: v.id('modelOutputs'),
    rating: v.number(),
    notes: v.optional(v.string()),
    dimensions: v.optional(
      v.object({
        accuracy: v.number(),
        completeness: v.number(),
        relevance: v.number(),
        clarity: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    // Validate rating is 1-5
    if (args.rating < 1 || args.rating > 5) {
      throw new Error('Rating must be between 1 and 5');
    }

    const ratingId = await ctx.db.insert('qualityRatings', {
      outputId: args.outputId,
      rating: args.rating,
      notes: args.notes,
      dimensions: args.dimensions,
      createdAt: new Date().toISOString(),
    });
    return ratingId;
  },
});

// Get ratings for an output
export const getRatings = query({
  args: { outputId: v.id('modelOutputs') },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('qualityRatings')
      .withIndex('by_output', (q) => q.eq('outputId', args.outputId))
      .collect();
  },
});
