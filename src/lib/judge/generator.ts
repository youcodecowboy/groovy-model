import { jsonCompletion } from '../openai/client';
import { GENERATOR_SYSTEM_PROMPT, DOMAINS } from './prompts';

export interface GeneratedTestCase {
  input: string;
  domain: 'fashion' | 'construction' | 'mro' | 'warehouse' | 'multi';
  expectedBehavior: string;
  testCategory: string;
  difficulty: 'easy' | 'medium' | 'hard';
  focusAreas: string[];
}

export interface GenerateOptions {
  domain?: 'fashion' | 'construction' | 'mro' | 'warehouse' | 'multi';
  count?: number;
  difficulty?: 'easy' | 'medium' | 'hard' | 'mixed';
  focusArea?: string;
  model?: string;
}

export async function generateTestScenarios(
  options: GenerateOptions = {}
): Promise<{ testCases: GeneratedTestCase[]; model: string }> {
  const {
    domain,
    count = 3,
    difficulty = 'mixed',
    focusArea,
    model = 'gpt-4o',
  } = options;

  const domainContext = domain
    ? `Focus on the ${DOMAINS[domain].name} domain: ${DOMAINS[domain].description}\nExamples: ${DOMAINS[domain].examples.join(', ')}`
    : 'Generate tests across all domains: fashion, construction, mro, and multi-domain.';

  const difficultyContext =
    difficulty === 'mixed'
      ? 'Include a mix of easy, medium, and hard test cases.'
      : `Focus on ${difficulty} difficulty test cases.`;

  const focusContext = focusArea
    ? `Pay special attention to testing: ${focusArea}`
    : 'Test all aspects of the pipeline.';

  const userPrompt = `Generate ${count} test scenarios for the pipeline.

${domainContext}

${difficultyContext}

${focusContext}

Create realistic, challenging inputs that will thoroughly test the pipeline's capabilities.`;

  const result = await jsonCompletion<{ testCases: GeneratedTestCase[] }>(
    [
      { role: 'system', content: GENERATOR_SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    { model, temperature: 0.8 }
  );

  return {
    testCases: result.data.testCases,
    model,
  };
}
