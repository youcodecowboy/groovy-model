import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

// Create a checkpoint
export const create = mutation({
  args: {
    runId: v.id('testRuns'),
    stage: v.string(),
    inputContract: v.string(),
    outputContract: v.string(),
    output: v.any(),
    validation: v.any(),
    decision: v.string(),
    decisionReason: v.optional(v.string()),
    loopBackTo: v.optional(v.string()),
    loopBackFeedback: v.optional(v.string()),
    durationMs: v.number(),
    modelId: v.optional(v.string()),
    tokenCount: v.optional(v.number()),
    error: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const checkpointId = await ctx.db.insert('checkpoints', {
      runId: args.runId,
      stage: args.stage,
      inputContract: args.inputContract,
      outputContract: args.outputContract,
      output: args.output,
      validation: args.validation,
      decision: args.decision,
      decisionReason: args.decisionReason,
      loopBackTo: args.loopBackTo,
      loopBackFeedback: args.loopBackFeedback,
      durationMs: args.durationMs,
      modelId: args.modelId,
      tokenCount: args.tokenCount,
      error: args.error,
      createdAt: new Date().toISOString(),
    });
    return checkpointId;
  },
});

// Get all checkpoints for a run
export const getByRun = query({
  args: { runId: v.id('testRuns') },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('checkpoints')
      .withIndex('by_run', (q) => q.eq('runId', args.runId))
      .order('asc')
      .collect();
  },
});

// Get checkpoint for a specific stage
export const getByRunAndStage = query({
  args: {
    runId: v.id('testRuns'),
    stage: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('checkpoints')
      .withIndex('by_run_and_stage', (q) =>
        q.eq('runId', args.runId).eq('stage', args.stage)
      )
      .order('desc')
      .first();
  },
});

// Get latest checkpoint for a run
export const getLatest = query({
  args: { runId: v.id('testRuns') },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('checkpoints')
      .withIndex('by_run', (q) => q.eq('runId', args.runId))
      .order('desc')
      .first();
  },
});

// Get pipeline execution trace (summary of all checkpoints)
export const getTrace = query({
  args: { runId: v.id('testRuns') },
  handler: async (ctx, args) => {
    const checkpoints = await ctx.db
      .query('checkpoints')
      .withIndex('by_run', (q) => q.eq('runId', args.runId))
      .order('asc')
      .collect();

    // Calculate totals
    const totalDurationMs = checkpoints.reduce((sum, c) => sum + c.durationMs, 0);
    const totalTokens = checkpoints.reduce(
      (sum, c) => sum + (c.tokenCount || 0),
      0
    );

    // Get unique stages
    const stages = [...new Set(checkpoints.map((c) => c.stage))];

    return {
      runId: args.runId,
      checkpoints,
      totalDurationMs,
      totalTokens,
      stages,
      checkpointCount: checkpoints.length,
    };
  },
});
