import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

// Create a dataset entry from an approved test run
export const createFromTestRun = mutation({
  args: {
    sourceRunId: v.id('testRuns'),
    tags: v.optional(v.array(v.string())),
    difficulty: v.optional(v.string()),
    category: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Get the source test run
    const testRun = await ctx.db.get(args.sourceRunId);
    if (!testRun) {
      throw new Error('Test run not found');
    }

    // Get interpreter output from stage outputs
    const interpreterOutput =
      testRun.stageOutputs?.interpreterOutput ||
      testRun.stageOutputs?.contractDrafts;

    if (!interpreterOutput) {
      throw new Error('No interpreter output found in test run');
    }

    // Get primary contract type from drafts
    const contractDrafts = testRun.stageOutputs?.contractDrafts || interpreterOutput?.contractDrafts;
    const primaryContractType = contractDrafts?.[0]?.contractType || 'unknown';

    // Build expected output structure
    const expectedOutput = {
      contractDrafts: contractDrafts || [],
      routingEcho: interpreterOutput?.routingEcho,
      meta: interpreterOutput?.meta,
    };

    // Create the dataset entry
    const now = new Date().toISOString();
    const entryId = await ctx.db.insert('datasetEntries', {
      sourceRunId: args.sourceRunId,
      sourceTestNumber: testRun.testNumber,
      inputText: testRun.inputText,
      domain: testRun.domain || 'multi',
      context: testRun.context,
      expectedOutput,
      contractType: primaryContractType,
      tags: args.tags || [],
      difficulty: args.difficulty,
      category: args.category,
      status: 'draft',
      notes: args.notes,
      createdAt: now,
      updatedAt: now,
    });

    return entryId;
  },
});

// Create a dataset entry manually
export const create = mutation({
  args: {
    inputText: v.string(),
    domain: v.string(),
    context: v.optional(v.any()),
    expectedOutput: v.object({
      contractDrafts: v.any(),
      routingEcho: v.optional(v.any()),
      meta: v.optional(v.any()),
    }),
    contractType: v.string(),
    tags: v.optional(v.array(v.string())),
    difficulty: v.optional(v.string()),
    category: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();
    const entryId = await ctx.db.insert('datasetEntries', {
      sourceRunId: undefined as any, // No source run for manual entries
      inputText: args.inputText,
      domain: args.domain,
      context: args.context,
      expectedOutput: args.expectedOutput,
      contractType: args.contractType,
      tags: args.tags || [],
      difficulty: args.difficulty,
      category: args.category,
      status: 'draft',
      notes: args.notes,
      createdAt: now,
      updatedAt: now,
    });

    return entryId;
  },
});

// Get a dataset entry by ID
export const get = query({
  args: { id: v.id('datasetEntries') },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

// List dataset entries with filtering
export const list = query({
  args: {
    status: v.optional(v.string()),
    domain: v.optional(v.string()),
    contractType: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    const { domain, status, contractType } = args;

    let entries;

    // Apply indexed filter based on priority
    if (domain) {
      entries = await ctx.db
        .query('datasetEntries')
        .withIndex('by_domain', (q) => q.eq('domain', domain))
        .order('desc')
        .take(limit * 2);
    } else if (status) {
      entries = await ctx.db
        .query('datasetEntries')
        .withIndex('by_status', (q) => q.eq('status', status))
        .order('desc')
        .take(limit * 2);
    } else if (contractType) {
      entries = await ctx.db
        .query('datasetEntries')
        .withIndex('by_contract_type', (q) => q.eq('contractType', contractType))
        .order('desc')
        .take(limit * 2);
    } else {
      entries = await ctx.db.query('datasetEntries').order('desc').take(limit * 2);
    }

    // Apply additional filters in memory
    let filtered = entries;
    if (status && domain) {
      filtered = entries.filter((e) => e.status === status);
    }
    if (contractType && (domain || status)) {
      filtered = filtered.filter((e) => e.contractType === contractType);
    }

    return filtered.slice(0, limit);
  },
});

// List curated entries for export
export const listCurated = query({
  args: {
    domain: v.optional(v.string()),
    contractType: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 100;
    const { domain, contractType } = args;

    let entries;
    if (domain) {
      entries = await ctx.db
        .query('datasetEntries')
        .withIndex('by_domain_status', (q) => q.eq('domain', domain).eq('status', 'curated'))
        .take(limit);
    } else {
      entries = await ctx.db
        .query('datasetEntries')
        .withIndex('by_status', (q) => q.eq('status', 'curated'))
        .take(limit * 2);
    }

    // Filter by contract type in memory if needed
    if (contractType) {
      entries = entries.filter((e) => e.contractType === contractType);
    }

    return entries.slice(0, limit);
  },
});

// Update dataset entry status
export const updateStatus = mutation({
  args: {
    id: v.id('datasetEntries'),
    status: v.string(), // 'draft' | 'curated' | 'deprecated'
    curatedBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const updates: Record<string, unknown> = {
      status: args.status,
      updatedAt: new Date().toISOString(),
    };

    if (args.status === 'curated') {
      updates.curatedBy = args.curatedBy;
      updates.curatedAt = new Date().toISOString();
    }

    await ctx.db.patch(args.id, updates);
  },
});

// Update dataset entry tags
export const updateTags = mutation({
  args: {
    id: v.id('datasetEntries'),
    tags: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      tags: args.tags,
      updatedAt: new Date().toISOString(),
    });
  },
});

// Update expected output (edit the golden response)
export const updateExpectedOutput = mutation({
  args: {
    id: v.id('datasetEntries'),
    expectedOutput: v.object({
      contractDrafts: v.any(),
      routingEcho: v.optional(v.any()),
      meta: v.optional(v.any()),
    }),
  },
  handler: async (ctx, args) => {
    const entry = await ctx.db.get(args.id);
    if (!entry) return;

    await ctx.db.patch(args.id, {
      expectedOutput: args.expectedOutput,
      editedOutput: args.expectedOutput, // Track that this was edited
      updatedAt: new Date().toISOString(),
    });
  },
});

// Update quality score
export const updateQuality = mutation({
  args: {
    id: v.id('datasetEntries'),
    qualityScore: v.number(),
    qualityNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      qualityScore: args.qualityScore,
      qualityNotes: args.qualityNotes,
      updatedAt: new Date().toISOString(),
    });
  },
});

// Delete a dataset entry
export const remove = mutation({
  args: { id: v.id('datasetEntries') },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

// Get entries by source run
export const getBySourceRun = query({
  args: { sourceRunId: v.id('testRuns') },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('datasetEntries')
      .withIndex('by_source_run', (q) => q.eq('sourceRunId', args.sourceRunId))
      .collect();
  },
});

// Get dataset statistics
export const getStats = query({
  args: {},
  handler: async (ctx) => {
    const allEntries = await ctx.db.query('datasetEntries').take(1000);

    const stats = {
      total: allEntries.length,
      byStatus: {} as Record<string, number>,
      byDomain: {} as Record<string, number>,
      byContractType: {} as Record<string, number>,
      avgQualityScore: 0,
    };

    let qualitySum = 0;
    let qualityCount = 0;

    for (const entry of allEntries) {
      // Count by status
      stats.byStatus[entry.status] = (stats.byStatus[entry.status] || 0) + 1;

      // Count by domain
      stats.byDomain[entry.domain] = (stats.byDomain[entry.domain] || 0) + 1;

      // Count by contract type
      stats.byContractType[entry.contractType] =
        (stats.byContractType[entry.contractType] || 0) + 1;

      // Sum quality scores
      if (entry.qualityScore !== undefined) {
        qualitySum += entry.qualityScore;
        qualityCount++;
      }
    }

    if (qualityCount > 0) {
      stats.avgQualityScore = Math.round((qualitySum / qualityCount) * 100) / 100;
    }

    return stats;
  },
});

// Export curated dataset in training format
export const exportForTraining = query({
  args: {
    domain: v.optional(v.string()),
    format: v.optional(v.string()), // 'jsonl' | 'json'
  },
  handler: async (ctx, args) => {
    const { domain } = args;

    let entries;
    if (domain) {
      entries = await ctx.db
        .query('datasetEntries')
        .withIndex('by_domain_status', (q) => q.eq('domain', domain).eq('status', 'curated'))
        .collect();
    } else {
      entries = await ctx.db
        .query('datasetEntries')
        .withIndex('by_status', (q) => q.eq('status', 'curated'))
        .collect();
    }

    // Transform to training format
    return entries.map((entry) => ({
      input: {
        text: entry.inputText,
        domain: entry.domain,
        context: entry.context,
      },
      output: entry.editedOutput || entry.expectedOutput,
      metadata: {
        sourceTestNumber: entry.sourceTestNumber,
        contractType: entry.contractType,
        tags: entry.tags,
        difficulty: entry.difficulty,
        qualityScore: entry.qualityScore,
      },
    }));
  },
});

// ===== NEW: Observed/Gold/Diff Mutations =====

// Set observed data from a pipeline run
export const setObserved = mutation({
  args: {
    id: v.id('datasetEntries'),
    observed: v.object({
      contractDrafts: v.any(),
      clarifyingQuestions: v.optional(v.array(v.any())),
      actionPlan: v.optional(v.any()),
      expectedDiff: v.optional(v.any()),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      observed: args.observed,
      updatedAt: new Date().toISOString(),
    });
  },
});

// Set gold (reference) data - manually curated
export const setGold = mutation({
  args: {
    id: v.id('datasetEntries'),
    gold: v.object({
      contractDrafts: v.any(),
      clarifyingQuestions: v.optional(v.array(v.any())),
      actionPlan: v.optional(v.any()),
      expectedDiff: v.optional(v.any()),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      gold: args.gold,
      updatedAt: new Date().toISOString(),
    });
  },
});

// Store a computed diff (called from client after computing)
export const storeDiff = mutation({
  args: {
    id: v.id('datasetEntries'),
    diff: v.object({
      diffId: v.string(),
      computedAt: v.string(),
      slotDiffs: v.array(v.any()),
      questionDiffs: v.array(v.any()),
      planStepDiffs: v.array(v.any()),
      assumptionDiffs: v.optional(v.array(v.any())),
      slotMatchScore: v.number(),
      questionMatchScore: v.number(),
      planMatchScore: v.number(),
      overallScore: v.number(),
      summary: v.string(),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      diff: args.diff,
      qualityScore: args.diff.overallScore, // Also update qualityScore for backwards compatibility
      updatedAt: new Date().toISOString(),
    });
  },
});

// Approve observed as gold (copy observed to gold, mark as curated) - LEGACY
export const approveObservedAsGold = mutation({
  args: {
    id: v.id('datasetEntries'),
    curatedBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const entry = await ctx.db.get(args.id);
    if (!entry) {
      throw new Error('Dataset entry not found');
    }

    if (!entry.observed) {
      throw new Error('No observed data to approve');
    }

    const now = new Date().toISOString();
    await ctx.db.patch(args.id, {
      gold: {
        ...entry.observed,
        meta: {
          curatedAt: now,
          curatedBy: args.curatedBy,
          sectionsPresent: ['contractDrafts', 'clarifyingQuestions', 'actionPlan', 'expectedStateDiff', 'compilerOutput'],
        },
      },
      status: 'curated',
      curatedBy: args.curatedBy,
      curatedAt: now,
      updatedAt: now,
      // Clear diff since observed == gold now
      diff: {
        diffId: `diff_approved_${Date.now()}`,
        computedAt: now,
        slotDiffs: [],
        questionDiffs: [],
        planStepDiffs: [],
        assumptionDiffs: [],
        slotMatchScore: 1,
        questionMatchScore: 1,
        planMatchScore: 1,
        overallScore: 1,
        summary: 'Exact match (approved as gold)',
        slotsScore: 1,
        questionsScore: 1,
        expectedStateDiffScore: 1,
        compilerScore: 1,
        toolCallsScore: 1,
        assumptionsScore: 1,
        routingScore: 1,
      },
      qualityScore: 1,
      diffStatus: 'fresh',
      diffUpdatedAt: now,
      needsDiff: false,
      goldCompleteness: {
        sectionsPresent: ['slots', 'questions', 'expectedStateDiff', 'compilerOutput', 'assumptions'],
        totalSections: 7,
        completionPercent: 71,
      },
    });
  },
});

// ===== STEP 3A: Section-Based Promotion =====

const GOLD_SECTION_MAP = {
  slots: 'contractDrafts',
  questions: 'clarifyingQuestions',
  expectedStateDiff: 'expectedStateDiff',
  compilerOutput: 'compilerOutput',
  toolCalls: 'actionPlan', // Extract tool_calls from actionPlan
  assumptions: 'contractDrafts', // Extract assumptions from contractDrafts
  routing: 'routing',
  full: 'full',
} as const;

// Promote a specific section from observed to gold
export const promoteSectionToGold = mutation({
  args: {
    id: v.id('datasetEntries'),
    section: v.string(), // 'slots' | 'questions' | 'expectedStateDiff' | 'compilerOutput' | 'toolCalls' | 'assumptions' | 'routing' | 'full'
    curatedBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const entry = await ctx.db.get(args.id);
    if (!entry) {
      throw new Error('Dataset entry not found');
    }

    if (!entry.observed) {
      throw new Error('No observed data to promote');
    }

    const now = new Date().toISOString();
    const currentGold = entry.gold || {};
    let newGold: Record<string, unknown>;

    if (args.section === 'full') {
      // Full promotion - copy everything
      newGold = {
        ...entry.observed,
        meta: {
          curatedAt: now,
          curatedBy: args.curatedBy,
          sectionsPresent: ['slots', 'questions', 'expectedStateDiff', 'compilerOutput', 'toolCalls', 'assumptions', 'routing'],
        },
      };
    } else {
      // Section-specific promotion
      newGold = { ...currentGold };

      switch (args.section) {
        case 'slots':
          // Copy contractDrafts (contains slotValues)
          newGold.contractDrafts = entry.observed.contractDrafts;
          // Also extract just the slots
          if (entry.observed.contractDrafts?.[0]?.slotValues) {
            newGold.slots = entry.observed.contractDrafts[0].slotValues;
          }
          break;

        case 'questions':
          newGold.clarifyingQuestions = entry.observed.clarifyingQuestions;
          newGold.questions = entry.observed.clarifyingQuestions ||
            entry.observed.contractDrafts?.flatMap((d: any) => d.openQuestions || []);
          break;

        case 'expectedStateDiff':
          newGold.expectedStateDiff = entry.observed.expectedStateDiff;
          break;

        case 'compilerOutput':
          newGold.compilerOutput = entry.observed.compilerOutput;
          break;

        case 'toolCalls':
          newGold.actionPlan = entry.observed.actionPlan;
          newGold.toolCalls = entry.observed.actionPlan?.tool_calls || [];
          break;

        case 'assumptions':
          // Extract assumptions from contractDrafts
          const assumptions = entry.observed.contractDrafts?.flatMap((d: any) => d.assumptions || []) || [];
          newGold.assumptions = assumptions;
          // Also update contractDrafts with assumptions if not already there
          if (!newGold.contractDrafts && entry.observed.contractDrafts) {
            newGold.contractDrafts = entry.observed.contractDrafts;
          }
          break;

        case 'routing':
          newGold.routing = entry.observed.routing || {
            domain: entry.domain,
          };
          break;
      }

      // Update metadata
      const existingSections = (currentGold as any).meta?.sectionsPresent || [];
      const newSectionsPresent = [...new Set([...existingSections, args.section])];
      newGold.meta = {
        ...((currentGold as any).meta || {}),
        curatedAt: now,
        curatedBy: args.curatedBy,
        sectionsPresent: newSectionsPresent,
      };
    }

    // Compute gold completeness
    const allSections = ['slots', 'questions', 'expectedStateDiff', 'compilerOutput', 'toolCalls', 'assumptions', 'routing'];
    const presentSections = (newGold.meta as any)?.sectionsPresent || [];
    const goldCompleteness = {
      sectionsPresent: presentSections,
      totalSections: allSections.length,
      completionPercent: Math.round((presentSections.length / allSections.length) * 100),
    };

    await ctx.db.patch(args.id, {
      gold: newGold,
      updatedAt: now,
      needsDiff: true,
      diffStatus: 'stale',
      goldCompleteness,
    });

    return { promotedSection: args.section, goldCompleteness };
  },
});

// STEP 3A: Mark entry as needing diff recomputation
export const markNeedsDiff = mutation({
  args: {
    id: v.id('datasetEntries'),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      needsDiff: true,
      diffStatus: 'stale',
      updatedAt: new Date().toISOString(),
    });
  },
});

// STEP 3A: Update dataset labels (separate from stage flags)
export const updateDatasetLabels = mutation({
  args: {
    id: v.id('datasetEntries'),
    reasonCodes: v.array(v.string()),
    tags: v.array(v.string()),
    notes: v.optional(v.string()),
    labeledBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();
    await ctx.db.patch(args.id, {
      datasetLabels: {
        reasonCodes: args.reasonCodes,
        tags: args.tags,
        notes: args.notes,
        labeledAt: now,
        labeledBy: args.labeledBy,
      },
      updatedAt: now,
    });
  },
});

// STEP 3A: Update gold questions specifically
export const updateGoldQuestions = mutation({
  args: {
    id: v.id('datasetEntries'),
    questions: v.array(v.object({
      id: v.string(),
      slot: v.string(),
      question: v.string(),
      priority: v.string(),
    })),
    curatedBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const entry = await ctx.db.get(args.id);
    if (!entry) {
      throw new Error('Dataset entry not found');
    }

    const now = new Date().toISOString();
    const currentGold = entry.gold || {};
    const existingSections = (currentGold as any).meta?.sectionsPresent || [];
    const newSectionsPresent = [...new Set([...existingSections, 'questions'])];

    await ctx.db.patch(args.id, {
      gold: {
        ...currentGold,
        clarifyingQuestions: args.questions,
        questions: args.questions,
        meta: {
          ...((currentGold as any).meta || {}),
          curatedAt: now,
          curatedBy: args.curatedBy,
          sectionsPresent: newSectionsPresent,
        },
      },
      updatedAt: now,
      needsDiff: true,
      diffStatus: 'stale',
    });
  },
});

// Create a dataset entry with observed data from a test run (STEP 3A: Enhanced)
export const createWithObserved = mutation({
  args: {
    sourceRunId: v.id('testRuns'),
    tags: v.optional(v.array(v.string())),
    difficulty: v.optional(v.string()),
    category: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Get the source test run
    const testRun = await ctx.db.get(args.sourceRunId);
    if (!testRun) {
      throw new Error('Test run not found');
    }

    // Extract interpreter output
    const interpreterOutput = testRun.stageOutputs?.interpreterOutput;
    const contractDrafts = testRun.stageOutputs?.contractDrafts || interpreterOutput?.contractDrafts || [];
    const primaryContractType = contractDrafts[0]?.contractType || 'unknown';

    // Flatten clarifying questions from all drafts
    const clarifyingQuestions = contractDrafts.flatMap((draft: any) =>
      (draft.openQuestions || []).map((q: any) => ({
        id: q.id,
        slot: q.slot,
        question: q.question,
        priority: q.priority,
      }))
    );

    // Extract assumptions from all drafts
    const assumptions = contractDrafts.flatMap((draft: any) =>
      (draft.assumptions || []).map((a: any) => ({
        id: a.id,
        description: a.description,
        forSlot: a.forSlot,
        confidence: a.confidence,
      }))
    );

    // Extract tool calls from action plan
    const toolCalls = testRun.stageOutputs?.actionPlan?.tool_calls || [];

    // Extract slots from first draft
    const slots = contractDrafts[0]?.slotValues || {};

    const now = new Date().toISOString();

    // Build observed data structure (STEP 3A: Section-based)
    const observed = {
      // Core sections
      contractDrafts,
      clarifyingQuestions: clarifyingQuestions.length > 0 ? clarifyingQuestions : undefined,
      actionPlan: testRun.stageOutputs?.actionPlan,
      expectedDiff: testRun.finalStateDiff,
      // STEP 2: ExpectedStateDiff and Compiler
      expectedStateDiff: testRun.stageOutputs?.expectedStateDiff,
      compilerOutput: testRun.stageOutputs?.compilerOutput,
      // STEP 3A: Explicit section data
      slots,
      questions: clarifyingQuestions.length > 0 ? clarifyingQuestions : undefined,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      assumptions: assumptions.length > 0 ? assumptions : undefined,
      routing: interpreterOutput?.routingEcho || { domain: testRun.domain },
      // Metadata
      meta: {
        capturedAt: now,
        modelVersions: testRun.injectedContextRefs?.prompts,
      },
    };

    // Build legacy expectedOutput for backwards compatibility
    const expectedOutput = {
      contractDrafts,
      routingEcho: interpreterOutput?.routingEcho,
      meta: interpreterOutput?.meta,
    };

    // STEP 3A: Build provenance from test run
    const provenance = {
      runId: args.sourceRunId,
      modelVersions: testRun.injectedContextRefs?.prompts,
      toolsetIdUsed: testRun.stageOutputs?.toolset_id_used,
      tokenCounts: {
        total: testRun.totalTokens,
      },
      timestamps: {
        runStartedAt: testRun.startedAt,
        runCompletedAt: testRun.completedAt,
        entryCreatedAt: now,
      },
      stageFlags: testRun.stageFlags, // Copy stage flags from test run
    };

    const entryId = await ctx.db.insert('datasetEntries', {
      sourceRunId: args.sourceRunId,
      sourceTestNumber: testRun.testNumber,
      inputText: testRun.inputText,
      domain: testRun.domain || 'multi',
      context: testRun.context,
      observed,
      expectedOutput,
      contractType: primaryContractType,
      tags: args.tags || [],
      difficulty: args.difficulty,
      category: args.category,
      status: 'draft',
      notes: args.notes,
      // STEP 3A: New fields
      provenance,
      diffStatus: 'missing',
      needsDiff: false, // No gold yet
      toolset_id: testRun.stageOutputs?.toolset_id_used,
      createdAt: now,
      updatedAt: now,
    });

    return entryId;
  },
});

// Get entries that need diff computation (have observed and gold but no diff)
export const listNeedingDiff = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    const entries = await ctx.db.query('datasetEntries').take(limit * 3);

    // Filter to entries with both observed and gold but no diff
    return entries
      .filter((e) => e.observed && e.gold && !e.diff)
      .slice(0, limit);
  },
});

// Get entries by diff score range
export const listByDiffScore = query({
  args: {
    minScore: v.optional(v.number()),
    maxScore: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    const minScore = args.minScore ?? 0;
    const maxScore = args.maxScore ?? 1;

    const entries = await ctx.db.query('datasetEntries').take(limit * 3);

    return entries
      .filter((e) => {
        const score = e.diff?.overallScore;
        return score !== undefined && score >= minScore && score <= maxScore;
      })
      .sort((a, b) => (b.diff?.overallScore || 0) - (a.diff?.overallScore || 0))
      .slice(0, limit);
  },
});

// ===== STEP 3A: Diff Storage with Per-Section Scores =====

// Store a computed diff with per-section scores (called from client after computing)
export const storeDiffWithSections = mutation({
  args: {
    id: v.id('datasetEntries'),
    diff: v.object({
      diffId: v.string(),
      computedAt: v.string(),
      slotDiffs: v.array(v.any()),
      questionDiffs: v.array(v.any()),
      planStepDiffs: v.array(v.any()),
      assumptionDiffs: v.optional(v.array(v.any())),
      // Legacy scores
      slotMatchScore: v.number(),
      questionMatchScore: v.number(),
      planMatchScore: v.number(),
      overallScore: v.number(),
      summary: v.string(),
      // STEP 3A: Per-section scores
      slotsScore: v.optional(v.number()),
      questionsScore: v.optional(v.number()),
      expectedStateDiffScore: v.optional(v.number()),
      compilerScore: v.optional(v.number()),
      toolCallsScore: v.optional(v.number()),
      assumptionsScore: v.optional(v.number()),
      routingScore: v.optional(v.number()),
      // Worst section indicator
      worstSection: v.optional(v.string()),
      worstSectionScore: v.optional(v.number()),
    }),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();
    await ctx.db.patch(args.id, {
      diff: args.diff,
      qualityScore: args.diff.overallScore, // Also update qualityScore for backwards compatibility
      diffStatus: 'fresh',
      diffUpdatedAt: now,
      needsDiff: false,
      updatedAt: now,
    });
  },
});

// STEP 3A: List entries that need diff recomputation
export const listNeedingDiffRecompute = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    const entries = await ctx.db.query('datasetEntries').take(limit * 3);

    // Filter to entries that need diff (needsDiff=true or diffStatus='stale')
    return entries
      .filter((e) => e.needsDiff === true || e.diffStatus === 'stale')
      .slice(0, limit);
  },
});

// STEP 3A: List entries by worst section
export const listByWorstSection = query({
  args: {
    section: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    const entries = await ctx.db.query('datasetEntries').take(limit * 3);

    return entries
      .filter((e) => e.diff?.worstSection === args.section)
      .sort((a, b) => (a.diff?.worstSectionScore || 0) - (b.diff?.worstSectionScore || 0))
      .slice(0, limit);
  },
});

// STEP 3A: Get entries with incomplete gold
export const listIncompleteGold = query({
  args: {
    maxCompletionPercent: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 50;
    const maxPercent = args.maxCompletionPercent ?? 100;
    const entries = await ctx.db.query('datasetEntries').take(limit * 3);

    return entries
      .filter((e) => {
        const completeness = e.goldCompleteness?.completionPercent ?? 0;
        return completeness < maxPercent && e.observed; // Has observed but incomplete gold
      })
      .sort((a, b) =>
        (a.goldCompleteness?.completionPercent || 0) - (b.goldCompleteness?.completionPercent || 0)
      )
      .slice(0, limit);
  },
});

// STEP 3A: Export entries with full training data
export const exportForTrainingWithLabels = query({
  args: {
    domain: v.optional(v.string()),
    includeLabels: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { domain } = args;

    let entries;
    if (domain) {
      entries = await ctx.db
        .query('datasetEntries')
        .withIndex('by_domain_status', (q) => q.eq('domain', domain).eq('status', 'curated'))
        .collect();
    } else {
      entries = await ctx.db
        .query('datasetEntries')
        .withIndex('by_status', (q) => q.eq('status', 'curated'))
        .collect();
    }

    // Transform to training format with STEP 3A additions
    return entries.map((entry) => ({
      input: {
        text: entry.inputText,
        domain: entry.domain,
        context: entry.context,
      },
      observed: entry.observed,
      gold: entry.gold,
      diff: entry.diff,
      metadata: {
        sourceTestNumber: entry.sourceTestNumber,
        contractType: entry.contractType,
        tags: entry.tags,
        difficulty: entry.difficulty,
        qualityScore: entry.qualityScore,
        // STEP 3A additions
        datasetLabels: args.includeLabels ? entry.datasetLabels : undefined,
        provenance: entry.provenance,
        goldCompleteness: entry.goldCompleteness,
      },
    }));
  },
});
