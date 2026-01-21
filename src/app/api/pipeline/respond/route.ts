import { NextRequest, NextResponse } from 'next/server';
import { jsonCompletion } from '@/lib/together/client';
import type { ActionPlan, VerificationReport } from '@/lib/pipeline';

interface RespondRequest {
  runId: string;
  previousResult: {
    contextPack: unknown;
    intentSpec: unknown;
    assessmentReport: unknown;
    gapReport: unknown;
    checkpoints: unknown[];
    trace: { total_tokens: number };
  };
  answers: Array<{ questionId: string; value: string }>;
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  try {
    const body: RespondRequest = await request.json();
    const { runId, previousResult, answers } = body;

    let totalTokens = previousResult.trace?.total_tokens || 0;
    const checkpoints = [...(previousResult.checkpoints || [])];

    // Stage 6: Planner (with user answers)
    const planStart = Date.now();
    const planResult = await jsonCompletion<ActionPlan>(
      [
        {
          role: 'system',
          content: `You are an action planning agent. Create a step-by-step execution plan.
The user has provided additional information to clarify gaps.
Return JSON with this structure:
{
  "steps": [{"id": "string", "action": "string", "target": "string", "parameters": {}, "dependencies": ["string"]}],
  "estimated_impact": "string",
  "rollback_possible": boolean
}`,
        },
        {
          role: 'user',
          content: JSON.stringify({
            context: previousResult.contextPack,
            intent: previousResult.intentSpec,
            assessment: previousResult.assessmentReport,
            userAnswers: answers,
          }),
        },
      ]
    );

    const actionPlan = planResult.data;
    totalTokens += planResult.usage.prompt_tokens + planResult.usage.completion_tokens;
    checkpoints.push({
      stage: 'plan',
      decision: 'proceed',
      duration_ms: Date.now() - planStart,
      token_count: planResult.usage.prompt_tokens + planResult.usage.completion_tokens,
      model_id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    });

    // Stage 7: Verifier
    const verifyStart = Date.now();
    const verifyResult = await jsonCompletion<VerificationReport>(
      [
        {
          role: 'system',
          content: `You are a verification agent. Validate the action plan against the original intent.
Return JSON with this structure:
{
  "status": "valid" | "invalid" | "needs_review",
  "checks": [{"name": "string", "passed": boolean, "message": "string"}],
  "summary": "string"
}`,
        },
        {
          role: 'user',
          content: JSON.stringify({
            intent: previousResult.intentSpec,
            plan: actionPlan,
            assessment: previousResult.assessmentReport,
          }),
        },
      ]
    );

    const verificationReport = verifyResult.data;
    totalTokens += verifyResult.usage.prompt_tokens + verifyResult.usage.completion_tokens;
    checkpoints.push({
      stage: 'verify',
      decision: verificationReport.status === 'valid' ? 'proceed' : 'ask_user',
      duration_ms: Date.now() - verifyStart,
      token_count: verifyResult.usage.prompt_tokens + verifyResult.usage.completion_tokens,
      model_id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    });

    const needsApproval =
      (previousResult.assessmentReport as { approval_required?: boolean })?.approval_required ||
      verificationReport.status === 'needs_review';

    return NextResponse.json({
      runId,
      status: needsApproval ? 'awaiting_approval' : 'completed',
      currentStage: 'verify',
      checkpoints,
      contextPack: previousResult.contextPack,
      intentSpec: previousResult.intentSpec,
      assessmentReport: previousResult.assessmentReport,
      gapReport: previousResult.gapReport,
      actionPlan,
      verificationReport,
      trace: {
        trace_id: runId,
        status: needsApproval ? 'awaiting_approval' : 'completed',
        total_duration_ms: Date.now() - startTime,
        total_tokens: totalTokens,
      },
    });
  } catch (error) {
    console.error('Respond error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error occurred' },
      { status: 500 }
    );
  }
}
