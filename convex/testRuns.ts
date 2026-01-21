import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

// Get the next test number
export const getNextTestNumber = query({
  args: {},
  handler: async (ctx) => {
    const latestRun = await ctx.db
      .query('testRuns')
      .withIndex('by_test_number')
      .order('desc')
      .first();
    return (latestRun?.testNumber ?? 0) + 1;
  },
});

// Create a new test run with auto-increment test number
export const create = mutation({
  args: {
    inputText: v.string(),
    domain: v.optional(v.string()),
    context: v.optional(v.any()),
    config: v.optional(v.any()),
    folderId: v.optional(v.id('folders')),
    generatedScenario: v.optional(v.object({
      expectedBehavior: v.string(),
      testCategory: v.string(),
      difficulty: v.string(),
      oracleTestCase: v.optional(v.any()), // Oracle test case with expected outputs
    })),
    toolsetId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Get next test number
    const latestRun = await ctx.db
      .query('testRuns')
      .withIndex('by_test_number')
      .order('desc')
      .first();
    const testNumber = (latestRun?.testNumber ?? 0) + 1;

    const runId = await ctx.db.insert('testRuns', {
      testNumber,
      inputText: args.inputText,
      domain: args.domain,
      context: args.context,
      config: args.config,
      folderId: args.folderId,
      status: 'running',
      startedAt: new Date().toISOString(),
      generatedScenario: args.generatedScenario,
    });
    return { runId, testNumber };
  },
});

// Get a test run by ID
export const get = query({
  args: { id: v.id('testRuns') },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

// List recent test runs
export const list = query({
  args: {
    limit: v.optional(v.number()),
    status: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;

    if (args.status) {
      const status = args.status;
      return await ctx.db
        .query('testRuns')
        .withIndex('by_status', (q) => q.eq('status', status))
        .order('desc')
        .take(limit);
    }

    return await ctx.db.query('testRuns').order('desc').take(limit);
  },
});

// Update test run status
export const updateStatus = mutation({
  args: {
    id: v.id('testRuns'),
    status: v.string(),
    currentStage: v.optional(v.string()),
    error: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const updates: Record<string, unknown> = {
      status: args.status,
    };

    if (args.currentStage !== undefined) {
      updates.currentStage = args.currentStage;
    }

    if (args.error !== undefined) {
      updates.error = args.error;
    }

    if (args.status === 'completed' || args.status === 'failed' || args.status === 'cancelled') {
      updates.completedAt = new Date().toISOString();
    }

    await ctx.db.patch(args.id, updates);
  },
});

// Update final outputs
export const updateOutputs = mutation({
  args: {
    id: v.id('testRuns'),
    finalIntentSpec: v.optional(v.any()),
    finalActionPlan: v.optional(v.any()),
    finalStateDiff: v.optional(v.any()),
    totalDurationMs: v.optional(v.number()),
    totalTokens: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const updates: Record<string, unknown> = {};

    if (args.finalIntentSpec !== undefined) {
      updates.finalIntentSpec = args.finalIntentSpec;
    }
    if (args.finalActionPlan !== undefined) {
      updates.finalActionPlan = args.finalActionPlan;
    }
    if (args.finalStateDiff !== undefined) {
      updates.finalStateDiff = args.finalStateDiff;
    }
    if (args.totalDurationMs !== undefined) {
      updates.totalDurationMs = args.totalDurationMs;
    }
    if (args.totalTokens !== undefined) {
      updates.totalTokens = args.totalTokens;
    }

    await ctx.db.patch(args.id, updates);
  },
});

// Get runs by domain
export const getByDomain = query({
  args: {
    domain: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    return await ctx.db
      .query('testRuns')
      .withIndex('by_domain', (q) => q.eq('domain', args.domain))
      .order('desc')
      .take(limit);
  },
});

// Delete a test run and all related data
export const remove = mutation({
  args: { id: v.id('testRuns') },
  handler: async (ctx, args) => {
    // Delete related checkpoints
    const checkpoints = await ctx.db
      .query('checkpoints')
      .withIndex('by_run', (q) => q.eq('runId', args.id))
      .collect();

    for (const checkpoint of checkpoints) {
      await ctx.db.delete(checkpoint._id);
    }

    // Delete related model outputs
    const outputs = await ctx.db
      .query('modelOutputs')
      .withIndex('by_run', (q) => q.eq('runId', args.id))
      .collect();

    for (const output of outputs) {
      // Delete related ratings
      const ratings = await ctx.db
        .query('qualityRatings')
        .withIndex('by_output', (q) => q.eq('outputId', output._id))
        .collect();

      for (const rating of ratings) {
        await ctx.db.delete(rating._id);
      }

      await ctx.db.delete(output._id);
    }

    // Delete pending questions
    const questions = await ctx.db
      .query('pendingQuestions')
      .withIndex('by_run', (q) => q.eq('runId', args.id))
      .collect();

    for (const question of questions) {
      await ctx.db.delete(question._id);
    }

    // Delete approval requests
    const approvals = await ctx.db
      .query('approvalRequests')
      .withIndex('by_run', (q) => q.eq('runId', args.id))
      .collect();

    for (const approval of approvals) {
      await ctx.db.delete(approval._id);
    }

    // Delete the test run itself
    await ctx.db.delete(args.id);
  },
});

// Update all stage outputs at once
export const updateStageOutputs = mutation({
  args: {
    id: v.id('testRuns'),
    stageOutputs: v.object({
      contextPack: v.optional(v.any()),
      intentSpec: v.optional(v.any()),
      assessmentReport: v.optional(v.any()),
      gapReport: v.optional(v.any()),
      userQuestions: v.optional(v.any()),
      actionPlan: v.optional(v.any()),
      verificationReport: v.optional(v.any()),
      // Tool injection provenance
      toolset_id_used: v.optional(v.string()),
      tool_names_used: v.optional(v.array(v.string())),
      tool_token_estimate: v.optional(v.number()),
      toolset_name: v.optional(v.string()),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      stageOutputs: args.stageOutputs,
    });
  },
});

// Store evaluation results from LLM judge
export const storeEvaluation = mutation({
  args: {
    id: v.id('testRuns'),
    evaluation: v.object({
      overallScore: v.number(),
      stageScores: v.any(),
      feedback: v.string(),
      suggestions: v.array(v.string()),
      evaluatedAt: v.string(),
      judgeModel: v.string(),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      evaluation: args.evaluation,
    });
  },
});

// Get test run by test number
export const getByTestNumber = query({
  args: { testNumber: v.number() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('testRuns')
      .withIndex('by_test_number', (q) => q.eq('testNumber', args.testNumber))
      .first();
  },
});

// List recent tests with evaluation scores
export const listWithEvaluations = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = args.limit || 20;
    return await ctx.db
      .query('testRuns')
      .order('desc')
      .take(limit);
  },
});

// Update pipeline metadata (for non-blocking runs)
export const updatePipelineMetadata = mutation({
  args: {
    id: v.id('testRuns'),
    pipelineMetadata: v.object({
      completedWithGaps: v.boolean(),
      gapsEncountered: v.number(),
      requiredGapsCount: v.number(),
      questionsGenerated: v.optional(v.any()),
      assumptionsMade: v.array(v.string()),
      wouldHaveBlocked: v.boolean(),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      pipelineMetadata: args.pipelineMetadata,
    });
  },
});

// Update stage confidence scores
export const updateStageConfidence = mutation({
  args: {
    id: v.id('testRuns'),
    stage: v.string(),
    confidence: v.object({
      score: v.number(),
      reasoning: v.string(),
      flaggedItems: v.array(v.string()),
    }),
  },
  handler: async (ctx, args) => {
    const testRun = await ctx.db.get(args.id);
    if (!testRun) return;

    const stageConfidence = testRun.stageConfidence || {};
    (stageConfidence as Record<string, unknown>)[args.stage] = args.confidence;

    await ctx.db.patch(args.id, {
      stageConfidence,
    });
  },
});

// Update context analysis
export const updateContextAnalysis = mutation({
  args: {
    id: v.id('testRuns'),
    contextAnalysis: v.object({
      missingContext: v.array(v.object({
        field: v.string(),
        reason: v.string(),
        impact: v.string(),
      })),
      assumptionsMade: v.array(v.object({
        assumption: v.string(),
        confidence: v.number(),
        verificationNeeded: v.boolean(),
      })),
      questionsNotAsked: v.array(v.object({
        question: v.string(),
        wouldImprove: v.string(),
      })),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      contextAnalysis: args.contextAnalysis,
    });
  },
});

// Get domain statistics for judge context enrichment
export const getDomainStats = query({
  args: { domain: v.string() },
  handler: async (ctx, args) => {
    const runs = await ctx.db
      .query('testRuns')
      .withIndex('by_domain', (q) => q.eq('domain', args.domain))
      .take(100);

    const completedRuns = runs.filter(r => r.status === 'completed');
    const evaluatedRuns = runs.filter(r => r.evaluation);

    const avgScore = evaluatedRuns.length > 0
      ? evaluatedRuns.reduce((sum, r) => sum + (r.evaluation?.overallScore || 0), 0) / evaluatedRuns.length
      : 0;

    // Find common patterns in successful vs failed runs
    const successfulRuns = runs.filter(r => r.status === 'completed' && (r.evaluation?.overallScore || 0) >= 70);
    const failedRuns = runs.filter(r => r.status === 'failed' || (r.evaluation?.overallScore || 0) < 50);

    return {
      totalRuns: runs.length,
      completedRuns: completedRuns.length,
      avgScore: Math.round(avgScore * 10) / 10,
      successRate: runs.length > 0 ? Math.round((completedRuns.length / runs.length) * 100) : 0,
      highScoreCount: successfulRuns.length,
      lowScoreCount: failedRuns.length,
    };
  },
});

// Get similar previous runs for judge context
export const getSimilarRuns = query({
  args: {
    domain: v.string(),
    lookbackDays: v.optional(v.number()),
    maxResults: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const lookbackDays = args.lookbackDays || 30;
    const maxResults = args.maxResults || 10;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - lookbackDays);
    const cutoffStr = cutoffDate.toISOString();

    const runs = await ctx.db
      .query('testRuns')
      .withIndex('by_domain', (q) => q.eq('domain', args.domain))
      .order('desc')
      .take(maxResults * 2); // Get extra to filter by date

    return runs
      .filter(r => r.startedAt >= cutoffStr)
      .slice(0, maxResults)
      .map(r => ({
        testNumber: r.testNumber,
        inputText: r.inputText.slice(0, 200), // Truncate for context
        status: r.status,
        score: r.evaluation?.overallScore,
        completedWithGaps: r.pipelineMetadata?.completedWithGaps,
        startedAt: r.startedAt,
      }));
  },
});

// Move a test to a folder
export const moveToFolder = mutation({
  args: {
    id: v.id('testRuns'),
    folderId: v.optional(v.id('folders')),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      folderId: args.folderId,
    });
  },
});

// List tests by folder
export const listByFolder = query({
  args: {
    folderId: v.optional(v.id('folders')),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;

    if (args.folderId) {
      return await ctx.db
        .query('testRuns')
        .withIndex('by_folder', (q) => q.eq('folderId', args.folderId))
        .order('desc')
        .take(limit);
    }

    // Get unfiled tests (no folderId)
    return await ctx.db
      .query('testRuns')
      .withIndex('by_folder', (q) => q.eq('folderId', undefined))
      .order('desc')
      .take(limit);
  },
});

// ============================================
// STAGE FLAGGING AND APPROVAL WORKFLOW
// ============================================

// Update stage flag for a test run (STEP 3A: Enhanced with reason codes)
export const updateStageFlag = mutation({
  args: {
    id: v.id('testRuns'),
    stage: v.string(),
    flag: v.string(), // 'good' | 'bad' | 'neutral' | 'warn' (legacy compat)
    annotation: v.optional(v.string()), // legacy compat
    // STEP 3A: Enhanced fields
    status: v.optional(v.string()), // 'good' | 'bad' | 'neutral' | 'warn'
    reasons: v.optional(v.array(v.string())), // ReasonCode[]
    notes: v.optional(v.string()),
    flaggedBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const testRun = await ctx.db.get(args.id);
    if (!testRun) return;

    const stageFlags = testRun.stageFlags || {};
    const now = new Date().toISOString();

    // Build enhanced flag object
    (stageFlags as Record<string, unknown>)[args.stage] = {
      // Legacy fields (for backwards compat)
      flag: args.status || args.flag,
      annotation: args.notes || args.annotation,
      // STEP 3A: Enhanced fields
      status: args.status || args.flag,
      reasons: args.reasons || [],
      notes: args.notes || args.annotation,
      flaggedAt: now,
      flaggedBy: args.flaggedBy,
    };

    await ctx.db.patch(args.id, { stageFlags });
  },
});

// STEP 3A: Bulk update multiple stage flags at once
export const updateStageFlagsBulk = mutation({
  args: {
    id: v.id('testRuns'),
    flags: v.array(v.object({
      stage: v.string(),
      status: v.string(),
      reasons: v.array(v.string()),
      notes: v.optional(v.string()),
    })),
    flaggedBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const testRun = await ctx.db.get(args.id);
    if (!testRun) return;

    const stageFlags = { ...(testRun.stageFlags || {}) } as Record<string, unknown>;
    const now = new Date().toISOString();

    for (const flagUpdate of args.flags) {
      stageFlags[flagUpdate.stage] = {
        flag: flagUpdate.status,
        annotation: flagUpdate.notes,
        status: flagUpdate.status,
        reasons: flagUpdate.reasons,
        notes: flagUpdate.notes,
        flaggedAt: now,
        flaggedBy: args.flaggedBy,
      };
    }

    await ctx.db.patch(args.id, { stageFlags });
  },
});

// Clear stage flag for a test run
export const clearStageFlag = mutation({
  args: {
    id: v.id('testRuns'),
    stage: v.string(),
  },
  handler: async (ctx, args) => {
    const testRun = await ctx.db.get(args.id);
    if (!testRun) return;

    const stageFlags = { ...(testRun.stageFlags || {}) } as Record<string, unknown>;
    delete stageFlags[args.stage];

    await ctx.db.patch(args.id, { stageFlags });
  },
});

// Update approval status for dataset curation
export const updateApprovalStatus = mutation({
  args: {
    id: v.id('testRuns'),
    approvalStatus: v.string(), // 'pending' | 'approved_for_dataset' | 'rejected' | 'needs_review'
    approvalNote: v.optional(v.string()),
    approvedBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const updates: Record<string, unknown> = {
      approvalStatus: args.approvalStatus,
    };

    if (args.approvalNote !== undefined) {
      updates.approvalNote = args.approvalNote;
    }

    if (args.approvedBy !== undefined) {
      updates.approvedBy = args.approvedBy;
    }

    if (args.approvalStatus === 'approved_for_dataset' || args.approvalStatus === 'rejected') {
      updates.approvedAt = new Date().toISOString();
    }

    await ctx.db.patch(args.id, updates);
  },
});

// List runs by approval status
export const listByApprovalStatus = query({
  args: {
    approvalStatus: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    return await ctx.db
      .query('testRuns')
      .withIndex('by_approval_status', (q) => q.eq('approvalStatus', args.approvalStatus))
      .order('desc')
      .take(limit);
  },
});

// Update interpreter output and contract drafts
export const updateInterpreterOutput = mutation({
  args: {
    id: v.id('testRuns'),
    interpreterOutput: v.any(),
    contractDrafts: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const testRun = await ctx.db.get(args.id);
    if (!testRun) return;

    const stageOutputs = {
      ...(testRun.stageOutputs || {}),
      interpreterOutput: args.interpreterOutput,
      contractDrafts: args.contractDrafts || args.interpreterOutput?.contractDrafts,
    };

    await ctx.db.patch(args.id, { stageOutputs });
  },
});

// Update injected context references
export const updateInjectedContextRefs = mutation({
  args: {
    id: v.id('testRuns'),
    injectedContextRefs: v.object({
      prompts: v.array(v.object({
        agentName: v.string(),
        version: v.number(),
      })),
      contracts: v.array(v.object({
        contractType: v.string(),
        version: v.optional(v.string()),
      })),
      docs: v.array(v.object({
        documentId: v.string(),
        title: v.string(),
      })),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      injectedContextRefs: args.injectedContextRefs,
    });
  },
});

// Store oracle comparison results
export const storeOracleComparison = mutation({
  args: {
    id: v.id('testRuns'),
    oracleComparison: v.object({
      overallMatch: v.number(),
      domainMatch: v.boolean(),
      contractTypeMatch: v.boolean(),
      intentScore: v.number(),
      slotComparison: v.any(),
      toolComparison: v.any(),
      questionComparison: v.any(),
      assertionResults: v.array(v.any()),
      summary: v.string(),
      criticalFailures: v.array(v.string()),
      suggestions: v.array(v.string()),
      comparedAt: v.string(),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      oracleComparison: args.oracleComparison,
    });
  },
});

// Get runs with good interpreter flags (for dataset curation candidates)
export const getGoodInterpreterRuns = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    const runs = await ctx.db.query('testRuns').order('desc').take(limit * 2);

    // Filter to runs with 'good' interpret flag
    return runs.filter(
      (r) => r.stageFlags && (r.stageFlags as Record<string, { flag: string }>).interpret?.flag === 'good'
    ).slice(0, limit);
  },
});
