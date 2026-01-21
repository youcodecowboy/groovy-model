import { jsonCompletion } from '../openai/client';
import { EVALUATOR_SYSTEM_PROMPT } from './prompts';
import type { PipelineRunResult } from '../pipeline';
import {
  buildJudgeContext,
  formatContextForPrompt,
  type JudgeContext,
  type ContextProviderOptions,
  type SimilarRun,
  type DomainStats,
} from './context-provider';

export interface StageScore {
  accuracy: number;
  completeness: number;
  relevance: number;
  notes: string;
}

export interface EvaluationResult {
  overallScore: number;
  stageScores: {
    context?: StageScore;
    interpret?: StageScore;
    assess?: StageScore;
    gaps?: StageScore;
    prompt?: StageScore;
    plan?: StageScore;
    verify?: StageScore;
  };
  feedback: string;
  suggestions: string[];
  evaluatedAt: string;
  judgeModel: string;
  contextUsed?: JudgeContext;
}

export interface EvaluateOptions {
  model?: string;
  expectedBehavior?: string;
  // Context enrichment options
  contextOptions?: ContextProviderOptions;
  // Functions to fetch data from Convex
  fetchFunctions?: {
    getSimilarRuns?: (domain: string, lookbackDays: number, maxResults: number) => Promise<SimilarRun[]>;
    getDomainStats?: (domain: string) => Promise<DomainStats>;
  };
}

export async function evaluatePipelineRun(
  result: PipelineRunResult,
  rawInput: string,
  options: EvaluateOptions = {}
): Promise<EvaluationResult> {
  const { model = 'gpt-4o', expectedBehavior, contextOptions, fetchFunctions } = options;

  // Build enriched context if options provided
  let judgeContext: JudgeContext | undefined;
  let contextSection = '';

  if (contextOptions && Object.values(contextOptions).some(v => v)) {
    judgeContext = await buildJudgeContext(result, rawInput, contextOptions, fetchFunctions);
    contextSection = formatContextForPrompt(judgeContext);
  }

  const pipelineData = {
    input: rawInput,
    status: result.status,
    stages: {
      context: result.contextPack,
      interpret: result.intentSpec,
      assess: result.assessmentReport,
      gaps: result.gapReport,
      prompt: result.userQuestions,
      plan: result.actionPlan,
      verify: result.verificationReport,
    },
    trace: result.trace,
    pipelineMetadata: result.pipelineMetadata,
  };

  const userPrompt = `Evaluate this pipeline run:

**Input:** ${rawInput}

${expectedBehavior ? `**Expected Behavior:** ${expectedBehavior}\n` : ''}

**Pipeline Status:** ${result.status}
${result.pipelineMetadata?.completedWithGaps ? `\n**Note:** Pipeline completed with ${result.pipelineMetadata.requiredGapsCount} required gap(s). Questions were generated but did not block execution.\n` : ''}

**Stage Outputs:**
${JSON.stringify(pipelineData.stages, null, 2)}

**Trace:**
- Duration: ${result.trace.total_duration_ms}ms
- Tokens: ${result.trace.total_tokens}

${contextSection ? `---\n\n# Additional Context\n\n${contextSection}\n\n---\n` : ''}

Provide a thorough evaluation of each stage and the overall pipeline performance.${contextSection ? ' Use the additional context provided to compare against historical patterns and best practices.' : ''}`;

  const evalResult = await jsonCompletion<Omit<EvaluationResult, 'evaluatedAt' | 'judgeModel' | 'contextUsed'>>(
    [
      { role: 'system', content: EVALUATOR_SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    { model, temperature: 0.3 }
  );

  return {
    ...evalResult.data,
    evaluatedAt: new Date().toISOString(),
    judgeModel: model,
    contextUsed: judgeContext,
  };
}
