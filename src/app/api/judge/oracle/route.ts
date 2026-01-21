import { NextRequest, NextResponse } from 'next/server';
import {
  generateOracleTestCases,
  evaluateAgainstOracle,
  type OracleGenerateOptions,
  type OracleTestCase,
} from '@/lib/judge/oracle';
import type { PipelineRunResult } from '@/lib/pipeline';

interface GenerateRequest {
  action: 'generate';
  options?: OracleGenerateOptions;
}

interface EvaluateRequest {
  action: 'evaluate';
  oracleTestCase: OracleTestCase;
  pipelineResult: PipelineRunResult;
  options?: { model?: string };
}

type OracleRequest = GenerateRequest | EvaluateRequest;

export async function POST(request: NextRequest) {
  try {
    const body: OracleRequest = await request.json();

    if (body.action === 'generate') {
      const result = await generateOracleTestCases(body.options);
      return NextResponse.json(result);
    }

    if (body.action === 'evaluate') {
      const result = await evaluateAgainstOracle(
        body.oracleTestCase,
        body.pipelineResult,
        body.options
      );
      return NextResponse.json(result);
    }

    return NextResponse.json(
      { error: 'Invalid action. Use "generate" or "evaluate"' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Oracle API error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Oracle operation failed' },
      { status: 500 }
    );
  }
}
