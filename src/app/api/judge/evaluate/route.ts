import { NextRequest, NextResponse } from 'next/server';
import { evaluatePipelineRun, type EvaluateOptions } from '@/lib/judge/evaluator';
import type { PipelineRunResult } from '@/lib/pipeline';

interface EvaluateRequest {
  result: PipelineRunResult;
  rawInput: string;
  options?: EvaluateOptions;
}

export async function POST(request: NextRequest) {
  try {
    const body: EvaluateRequest = await request.json();
    const { result, rawInput, options } = body;

    const evaluation = await evaluatePipelineRun(result, rawInput, options);

    return NextResponse.json(evaluation);
  } catch (error) {
    console.error('Evaluate error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to evaluate pipeline run' },
      { status: 500 }
    );
  }
}
