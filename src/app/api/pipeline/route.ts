import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { jsonCompletion } from '@/lib/together/client';
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../../../../convex/_generated/api';
import { detectDomain, getCompactLingo, type Domain } from '@/lib/contracts/domainPacks';
import type {
  PipelineInput,
  PipelineRunResult,
  PipelineMetadata,
  ContextPack,
  IntentSpec,
  AssessmentReport,
  GapReport,
  UserQuestions,
  ActionPlan,
  VerificationReport,
  Checkpoint,
} from '@/lib/pipeline';

// Tool definition from Convex
interface ToolDefinition {
  tool_name: string;
  title: string;
  description: string;
  args_schema_json: Record<string, unknown>;
  returns_schema_json: Record<string, unknown>;
  side_effects: string;
  risk_level: string;
  tags: string[];
  is_active: boolean;
}

// Toolset info returned to client
interface ToolsetInfo {
  toolsetId: string;
  toolsetName: string;
  toolNames: string[];
  tools: ToolDefinition[];
  tokenEstimate: number;
}

// Router output structure
interface RouterOutput {
  detectedDomain: Domain;
  confidence: number;
  reasoning: string;
  suggestedContractTypes: string[];
  domainLingo: string;
}

// Format tools for prompt injection
function formatToolsForPrompt(tools: ToolDefinition[]): string {
  if (!tools || tools.length === 0) {
    return '(No tools available)';
  }

  return tools.map(tool => {
    const args = tool.args_schema_json as { properties?: Record<string, { type?: string; description?: string }>, required?: string[] };
    const argsList = args.properties
      ? Object.entries(args.properties).map(([name, schema]) => {
          const required = args.required?.includes(name) ? ' *' : '';
          return `    - ${name}${required}: ${schema.type || 'any'}${schema.description ? ` - ${schema.description}` : ''}`;
        }).join('\n')
      : '    (none)';

    return `### ${tool.tool_name}
${tool.description}
**Arguments:**
${argsList}
**Side Effects:** ${tool.side_effects} | **Risk:** ${tool.risk_level}`;
  }).join('\n\n');
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const runId = uuidv4();
  let totalTokens = 0;
  const checkpoints: Checkpoint[] = [];

  // Initialize Convex client for toolset lookup
  const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
  let toolsetInfo: ToolsetInfo | undefined;

  try {
    const body: PipelineInput = await request.json();
    const { input, context, options } = body;

    // Fetch toolset info if toolsetId provided
    let tools: ToolDefinition[] = [];
    if (options?.toolsetId) {
      try {
        const toolset = await convex.query(api.tools.getToolsetById, { toolset_id: options.toolsetId });
        if (toolset) {
          // Also fetch the actual tool definitions
          const toolDefs = await convex.query(api.tools.getToolsByNames, { tool_names: toolset.tool_names });
          tools = toolDefs as ToolDefinition[];
          toolsetInfo = {
            toolsetId: toolset.toolset_id,
            toolsetName: toolset.name,
            toolNames: toolset.tool_names,
            tools,
            tokenEstimate: toolset.tool_names.length * 150, // Rough estimate: 150 tokens per tool
          };
        }
      } catch (err) {
        console.warn('Failed to fetch toolset:', err);
      }
    }

    // Fall back to default toolset if not specified
    if (!toolsetInfo) {
      try {
        const defaultToolset = await convex.query(api.tools.getDefaultToolset, {});
        if (defaultToolset) {
          const toolDefs = await convex.query(api.tools.getToolsByNames, { tool_names: defaultToolset.tool_names });
          tools = toolDefs as ToolDefinition[];
          toolsetInfo = {
            toolsetId: defaultToolset.toolset_id,
            toolsetName: defaultToolset.name,
            toolNames: defaultToolset.tool_names,
            tools,
            tokenEstimate: defaultToolset.tool_names.length * 150,
          };
        }
      } catch (err) {
        console.warn('Failed to fetch default toolset:', err);
      }
    }

    // Stage 1: Context Drafter
    const contextStart = Date.now();
    const contextResult = await jsonCompletion<ContextPack>(
      [
        {
          role: 'system',
          content: `You are a context extraction agent. Extract structured context from user input.
Return JSON with this structure:
{
  "domain": "string (fashion/construction/mro/multi)",
  "raw_input": "string (the original input)",
  "entities": [{"type": "string", "value": "string", "confidence": number}],
  "temporal_refs": [{"type": "string", "value": "string"}],
  "user_context": {"userId": "string", "userRole": "string"}
}`,
        },
        {
          role: 'user',
          content: `Domain: ${context.domain}\nUser: ${context.userId} (${context.userRole})\n\nInput: ${input}`,
        },
      ],
      { model: options?.modelId }
    );

    const contextPack: ContextPack = {
      ...contextResult.data,
      raw_input: input,
      user_context: { userId: context.userId, userRole: context.userRole },
    };
    totalTokens += contextResult.usage.prompt_tokens + contextResult.usage.completion_tokens;
    checkpoints.push({
      stage: 'context',
      decision: 'proceed',
      duration_ms: Date.now() - contextStart,
      token_count: contextResult.usage.prompt_tokens + contextResult.usage.completion_tokens,
      model_id: options?.modelId || 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    });

    if (options?.stopAt === 'context') {
      return NextResponse.json({
        runId,
        status: 'completed',
        currentStage: 'context',
        checkpoints,
        contextPack,
        trace: { trace_id: runId, status: 'completed', total_duration_ms: Date.now() - startTime, total_tokens: totalTokens },
      });
    }

    // Stage 1.5: Router (cheap-first domain detection + contract type suggestion)
    const routeStart = Date.now();
    const detectedDomain = detectDomain(input);
    const domainLingo = getCompactLingo(detectedDomain, 10);

    // Suggest contract types based on input patterns
    const suggestedContractTypes: string[] = [];
    const inputLower = input.toLowerCase();
    if (inputLower.includes('create') || inputLower.includes('add') || inputLower.includes('new')) {
      suggestedContractTypes.push('task_intent', 'create_entity');
    }
    if (inputLower.includes('update') || inputLower.includes('change') || inputLower.includes('modify')) {
      suggestedContractTypes.push('update_intent');
    }
    if (inputLower.includes('find') || inputLower.includes('search') || inputLower.includes('list') || inputLower.includes('show')) {
      suggestedContractTypes.push('query_intent');
    }
    if (suggestedContractTypes.length === 0) {
      suggestedContractTypes.push('task_intent'); // Default
    }

    const routerOutput: RouterOutput = {
      detectedDomain,
      confidence: detectedDomain === 'multi' ? 0.5 : 0.8,
      reasoning: `Detected domain "${detectedDomain}" based on keyword analysis. ${
        detectedDomain !== 'multi'
          ? `Found domain-specific terms in input.`
          : 'No strong domain signals detected, using multi-domain mode.'
      } Suggested contract types: ${suggestedContractTypes.join(', ')}.`,
      suggestedContractTypes,
      domainLingo,
    };

    checkpoints.push({
      stage: 'route',
      decision: 'proceed',
      decision_reason: routerOutput.reasoning,
      duration_ms: Date.now() - routeStart,
      token_count: 0, // No LLM call for routing (cheap-first)
      output: routerOutput,
    });

    if (options?.stopAt === 'route') {
      return NextResponse.json({
        runId,
        status: 'completed',
        currentStage: 'route',
        checkpoints,
        contextPack,
        routerOutput,
        trace: { trace_id: runId, status: 'completed', total_duration_ms: Date.now() - startTime, total_tokens: totalTokens },
      });
    }

    // Stage 2: Interpreter
    const interpretStart = Date.now();
    const intentResult = await jsonCompletion<IntentSpec>(
      [
        {
          role: 'system',
          content: `You are an intent interpretation agent. Analyze the context and determine user intent.
Return JSON with this structure:
{
  "primary_intent": "string",
  "confidence": number (0-1),
  "sub_intents": ["string"],
  "constraints": ["string"],
  "expected_outcomes": ["string"]
}`,
        },
        {
          role: 'user',
          content: JSON.stringify(contextPack),
        },
      ],
      { model: options?.modelId }
    );

    const intentSpec = intentResult.data;
    totalTokens += intentResult.usage.prompt_tokens + intentResult.usage.completion_tokens;
    checkpoints.push({
      stage: 'interpret',
      decision: 'proceed',
      duration_ms: Date.now() - interpretStart,
      token_count: intentResult.usage.prompt_tokens + intentResult.usage.completion_tokens,
      model_id: options?.modelId || 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    });

    if (options?.stopAt === 'interpret') {
      return NextResponse.json({
        runId,
        status: 'completed',
        currentStage: 'interpret',
        checkpoints,
        contextPack,
        intentSpec,
        trace: { trace_id: runId, status: 'completed', total_duration_ms: Date.now() - startTime, total_tokens: totalTokens },
      });
    }

    // Stage 3: Critic (Assessment)
    let assessmentReport: AssessmentReport | undefined;
    if (!options?.skipAssessment) {
      const assessStart = Date.now();
      const assessResult = await jsonCompletion<AssessmentReport>(
        [
          {
            role: 'system',
            content: `You are a risk assessment agent. Evaluate the intent for potential risks.
Return JSON with this structure:
{
  "risk_level": "low" | "medium" | "high" | "critical",
  "concerns": [{"category": "string", "description": "string", "severity": "string"}],
  "recommendations": ["string"],
  "approval_required": boolean
}`,
          },
          {
            role: 'user',
            content: JSON.stringify({ context: contextPack, intent: intentSpec }),
          },
        ],
        { model: options?.modelId }
      );

      assessmentReport = assessResult.data;
      totalTokens += assessResult.usage.prompt_tokens + assessResult.usage.completion_tokens;
      checkpoints.push({
        stage: 'assess',
        decision: 'proceed',
        duration_ms: Date.now() - assessStart,
        token_count: assessResult.usage.prompt_tokens + assessResult.usage.completion_tokens,
        model_id: options?.modelId || 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      });
    }

    if (options?.stopAt === 'assess') {
      return NextResponse.json({
        runId,
        status: 'completed',
        currentStage: 'assess',
        checkpoints,
        contextPack,
        intentSpec,
        assessmentReport,
        trace: { trace_id: runId, status: 'completed', total_duration_ms: Date.now() - startTime, total_tokens: totalTokens },
      });
    }

    // Stage 4: Gap Detector
    const gapStart = Date.now();
    const gapResult = await jsonCompletion<GapReport>(
      [
        {
          role: 'system',
          content: `You are a gap detection agent. Identify missing information or ambiguities.
Return JSON with this structure:
{
  "gaps": [{"id": "string", "type": "missing_info" | "ambiguity" | "conflict", "description": "string", "required": boolean}],
  "can_proceed": boolean
}`,
        },
        {
          role: 'user',
          content: JSON.stringify({ context: contextPack, intent: intentSpec, assessment: assessmentReport }),
        },
      ],
      { model: options?.modelId }
    );

    const gapReport = gapResult.data;
    totalTokens += gapResult.usage.prompt_tokens + gapResult.usage.completion_tokens;
    checkpoints.push({
      stage: 'gaps',
      decision: gapReport.can_proceed ? 'proceed' : 'ask_user',
      duration_ms: Date.now() - gapStart,
      token_count: gapResult.usage.prompt_tokens + gapResult.usage.completion_tokens,
      model_id: options?.modelId || 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    });

    if (options?.stopAt === 'gaps') {
      return NextResponse.json({
        runId,
        status: 'completed',
        currentStage: 'gaps',
        checkpoints,
        contextPack,
        intentSpec,
        assessmentReport,
        gapReport,
        trace: { trace_id: runId, status: 'completed', total_duration_ms: Date.now() - startTime, total_tokens: totalTokens },
      });
    }

    // Stage 5: User Prompter - Generate questions but DON'T block pipeline
    // Questions become metadata output, not a stopping point
    let userQuestions: UserQuestions | undefined;
    let wouldHaveBlocked = false;
    const hasRequiredGaps = !gapReport.can_proceed && gapReport.gaps.some(g => g.required);

    if (hasRequiredGaps) {
      wouldHaveBlocked = true;
      const promptStart = Date.now();
      const promptResult = await jsonCompletion<UserQuestions>(
        [
          {
            role: 'system',
            content: `You are a user prompting agent. Generate questions to fill information gaps.
Return JSON with this structure:
{
  "questions": [{"id": "string", "question": "string", "type": "text" | "select" | "confirm", "options": ["string"] (optional), "required": boolean}],
  "can_proceed_without": boolean
}`,
          },
          {
            role: 'user',
            content: JSON.stringify({ gaps: gapReport.gaps, context: contextPack }),
          },
        ],
        { model: options?.modelId }
      );

      userQuestions = promptResult.data;
      totalTokens += promptResult.usage.prompt_tokens + promptResult.usage.completion_tokens;
      checkpoints.push({
        stage: 'prompt',
        decision: 'proceed_with_gaps', // Non-blocking - continue despite gaps
        duration_ms: Date.now() - promptStart,
        token_count: promptResult.usage.prompt_tokens + promptResult.usage.completion_tokens,
        model_id: options?.modelId || 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      });
    }

    if (options?.stopAt === 'prompt') {
      return NextResponse.json({
        runId,
        status: 'completed',
        currentStage: 'prompt',
        checkpoints,
        contextPack,
        intentSpec,
        assessmentReport,
        gapReport,
        userQuestions,
        trace: { trace_id: runId, status: 'completed', total_duration_ms: Date.now() - startTime, total_tokens: totalTokens },
      });
    }

    // Stage 6: Planner (with tool injection)
    const planStart = Date.now();
    const toolsPrompt = tools.length > 0
      ? `\n\n## Available Tools\nYou MUST use these tools to accomplish the user's intent. Each step should reference a tool_call.\n\n${formatToolsForPrompt(tools)}`
      : '';

    const planResult = await jsonCompletion<ActionPlan & { reasoning?: string }>(
      [
        {
          role: 'system',
          content: `You are an action planning agent. Create a step-by-step execution plan using the available tools.
${toolsPrompt}

Return JSON with this structure:
{
  "reasoning": "string - explain your thought process for choosing these tools and steps",
  "tool_calls": [{"id": "string", "tool": "string (tool_name from available tools)", "args": {}, "description": "string"}],
  "steps": [{"id": "string", "action": "string", "target": "string", "parameters": {}, "dependencies": ["string"], "tool_call_id": "string (reference to tool_calls)"}],
  "estimated_impact": "string",
  "rollback_possible": boolean
}

IMPORTANT:
- Use ONLY tools from the "Available Tools" section above
- Each step should have a corresponding tool_call
- Explain your reasoning for tool selection`,
        },
        {
          role: 'user',
          content: JSON.stringify({
            context: contextPack,
            intent: intentSpec,
            assessment: assessmentReport,
            domain: routerOutput.detectedDomain,
            domainLingo: routerOutput.domainLingo,
          }),
        },
      ],
      { model: options?.modelId }
    );

    const actionPlan = planResult.data;
    totalTokens += planResult.usage.prompt_tokens + planResult.usage.completion_tokens;
    checkpoints.push({
      stage: 'plan',
      decision: 'proceed',
      decision_reason: actionPlan.reasoning || 'Plan generated',
      duration_ms: Date.now() - planStart,
      token_count: planResult.usage.prompt_tokens + planResult.usage.completion_tokens,
      model_id: options?.modelId || 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      output: actionPlan,
    });

    if (options?.stopAt === 'plan') {
      return NextResponse.json({
        runId,
        status: 'completed',
        currentStage: 'plan',
        checkpoints,
        contextPack,
        intentSpec,
        assessmentReport,
        gapReport,
        actionPlan,
        trace: { trace_id: runId, status: 'completed', total_duration_ms: Date.now() - startTime, total_tokens: totalTokens },
      });
    }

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
          content: JSON.stringify({ intent: intentSpec, plan: actionPlan, assessment: assessmentReport }),
        },
      ],
      { model: options?.modelId }
    );

    const verificationReport = verifyResult.data;
    totalTokens += verifyResult.usage.prompt_tokens + verifyResult.usage.completion_tokens;
    checkpoints.push({
      stage: 'verify',
      decision: verificationReport.status === 'valid' ? 'proceed' : 'ask_user',
      decision_reason: verificationReport.summary,
      duration_ms: Date.now() - verifyStart,
      token_count: verifyResult.usage.prompt_tokens + verifyResult.usage.completion_tokens,
      model_id: options?.modelId || 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      output: verificationReport,
    });

    // Return final result - awaiting approval if assessment requires it
    const needsApproval = assessmentReport?.approval_required || verificationReport.status === 'needs_review';

    // Build pipeline metadata to track gaps and assumptions
    const pipelineMetadata: PipelineMetadata = {
      completedWithGaps: wouldHaveBlocked,
      gapsEncountered: gapReport.gaps.length,
      requiredGapsCount: gapReport.gaps.filter(g => g.required).length,
      questionsGenerated: userQuestions,
      assumptionsMade: gapReport.gaps
        .filter(g => g.required)
        .map(g => `Assumed default for: ${g.description}`),
      wouldHaveBlocked,
    };

    const result: PipelineRunResult & { toolsetInfo?: ToolsetInfo; routerOutput?: RouterOutput } = {
      runId,
      status: needsApproval ? 'awaiting_approval' : 'completed',
      currentStage: 'verify',
      checkpoints,
      contextPack,
      routerOutput, // Include router output
      intentSpec,
      assessmentReport,
      gapReport,
      actionPlan,
      verificationReport,
      userQuestions, // Include questions in output (non-blocking)
      trace: {
        trace_id: runId,
        status: needsApproval ? 'awaiting_approval' : 'completed',
        total_duration_ms: Date.now() - startTime,
        total_tokens: totalTokens,
      },
      pipelineMetadata,
      toolsetInfo, // Include toolset info
    };

    return NextResponse.json(result);
  } catch (error) {
    console.error('Pipeline error:', error);
    return NextResponse.json(
      {
        runId,
        status: 'failed',
        checkpoints,
        error: {
          stage: 'unknown',
          message: error instanceof Error ? error.message : 'Unknown error occurred',
        },
        trace: {
          trace_id: runId,
          status: 'failed',
          total_duration_ms: Date.now() - startTime,
          total_tokens: totalTokens,
        },
      },
      { status: 500 }
    );
  }
}
