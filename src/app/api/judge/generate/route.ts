import { NextRequest, NextResponse } from 'next/server';
import { generateTestScenarios, type GenerateOptions } from '@/lib/judge/generator';

export async function POST(request: NextRequest) {
  try {
    const body: GenerateOptions = await request.json();

    const result = await generateTestScenarios(body);

    return NextResponse.json(result);
  } catch (error) {
    console.error('Generate error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to generate test scenarios' },
      { status: 500 }
    );
  }
}
