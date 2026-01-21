import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

// Create pending questions
export const createQuestions = mutation({
  args: {
    runId: v.id('testRuns'),
    questionSetId: v.string(),
    intentId: v.string(),
    questions: v.any(),
    canProceedWithout: v.boolean(),
    defaultActionIfSkipped: v.string(),
    contextSummary: v.string(),
  },
  handler: async (ctx, args) => {
    // Update test run status to awaiting_input
    await ctx.db.patch(args.runId, { status: 'awaiting_input' });

    const id = await ctx.db.insert('pendingQuestions', {
      runId: args.runId,
      questionSetId: args.questionSetId,
      intentId: args.intentId,
      questions: args.questions,
      canProceedWithout: args.canProceedWithout,
      defaultActionIfSkipped: args.defaultActionIfSkipped,
      contextSummary: args.contextSummary,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    return id;
  },
});

// Get pending questions for a run
export const getPendingQuestions = query({
  args: { runId: v.id('testRuns') },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('pendingQuestions')
      .withIndex('by_run', (q) => q.eq('runId', args.runId))
      .filter((q) => q.eq(q.field('status'), 'pending'))
      .first();
  },
});

// Answer questions
export const answerQuestions = mutation({
  args: {
    id: v.id('pendingQuestions'),
    answers: v.any(),
  },
  handler: async (ctx, args) => {
    const questions = await ctx.db.get(args.id);
    if (!questions) {
      throw new Error('Questions not found');
    }

    await ctx.db.patch(args.id, {
      status: 'answered',
      answers: args.answers,
      answeredAt: new Date().toISOString(),
    });

    // Update test run status back to running
    await ctx.db.patch(questions.runId, { status: 'running' });

    return { runId: questions.runId };
  },
});

// Skip questions (proceed with defaults)
export const skipQuestions = mutation({
  args: { id: v.id('pendingQuestions') },
  handler: async (ctx, args) => {
    const questions = await ctx.db.get(args.id);
    if (!questions) {
      throw new Error('Questions not found');
    }

    if (!questions.canProceedWithout) {
      throw new Error('These questions cannot be skipped');
    }

    await ctx.db.patch(args.id, {
      status: 'skipped',
      answeredAt: new Date().toISOString(),
    });

    // Update test run status back to running
    await ctx.db.patch(questions.runId, { status: 'running' });

    return { runId: questions.runId };
  },
});

// Create approval request
export const createApprovalRequest = mutation({
  args: {
    runId: v.id('testRuns'),
    planId: v.string(),
    preview: v.any(),
    riskFlags: v.any(),
  },
  handler: async (ctx, args) => {
    // Update test run status to awaiting_approval
    await ctx.db.patch(args.runId, { status: 'awaiting_approval' });

    const id = await ctx.db.insert('approvalRequests', {
      runId: args.runId,
      planId: args.planId,
      preview: args.preview,
      riskFlags: args.riskFlags,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    return id;
  },
});

// Get pending approval request for a run
export const getPendingApproval = query({
  args: { runId: v.id('testRuns') },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('approvalRequests')
      .withIndex('by_run', (q) => q.eq('runId', args.runId))
      .filter((q) => q.eq(q.field('status'), 'pending'))
      .first();
  },
});

// Approve plan
export const approvePlan = mutation({
  args: {
    id: v.id('approvalRequests'),
    approvedBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const approval = await ctx.db.get(args.id);
    if (!approval) {
      throw new Error('Approval request not found');
    }

    await ctx.db.patch(args.id, {
      status: 'approved',
      approvedBy: args.approvedBy || 'user',
      resolvedAt: new Date().toISOString(),
    });

    // Update test run status to running (will continue to execution)
    await ctx.db.patch(approval.runId, { status: 'running' });

    return { runId: approval.runId, planId: approval.planId };
  },
});

// Reject plan
export const rejectPlan = mutation({
  args: {
    id: v.id('approvalRequests'),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const approval = await ctx.db.get(args.id);
    if (!approval) {
      throw new Error('Approval request not found');
    }

    await ctx.db.patch(args.id, {
      status: 'rejected',
      rejectionReason: args.reason,
      resolvedAt: new Date().toISOString(),
    });

    // Update test run status to failed
    await ctx.db.patch(approval.runId, {
      status: 'failed',
      error: { code: 'PLAN_REJECTED', message: args.reason },
    });

    return { runId: approval.runId };
  },
});

// Edit and approve plan
export const editAndApprovePlan = mutation({
  args: {
    id: v.id('approvalRequests'),
    edits: v.any(),
    approvedBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const approval = await ctx.db.get(args.id);
    if (!approval) {
      throw new Error('Approval request not found');
    }

    await ctx.db.patch(args.id, {
      status: 'edited',
      edits: args.edits,
      approvedBy: args.approvedBy || 'user',
      resolvedAt: new Date().toISOString(),
    });

    // Update test run status to running (will continue to execution with edits)
    await ctx.db.patch(approval.runId, { status: 'running' });

    return { runId: approval.runId, planId: approval.planId, edits: args.edits };
  },
});
