import { z } from 'zod';
import { BaseAgent, type AgentConfig } from './base-agent';
import {
  AssessmentReportSchema,
  type AssessmentReport,
  type IntentSpec,
  type ContextPack,
  type PipelineStage,
} from '../contracts';
import { CRITIC_SYSTEM_PROMPT } from '../prompts/critic';

// Input for the Critic agent
export interface CriticInput {
  intentSpec: IntentSpec;
  contextPack: ContextPack;
}

export class CriticAgent extends BaseAgent<CriticInput, AssessmentReport> {
  readonly name = 'Critic';
  readonly stage: PipelineStage = 'assess';
  readonly inputContract = 'IntentSpec.v1 + ContextPack.v1';
  readonly outputContract = 'AssessmentReport.v1';

  constructor(config: AgentConfig = {}) {
    super({
      temperature: 0.3, // More deterministic for assessment
      ...config,
    });
  }

  getSystemPrompt(): string {
    return CRITIC_SYSTEM_PROMPT;
  }

  buildPrompt(input: CriticInput): string {
    const parts: string[] = [
      '## IntentSpec to Assess',
      '',
      '```json',
      JSON.stringify(input.intentSpec, null, 2),
      '```',
      '',
      '## Original ContextPack',
      '',
      '```json',
      JSON.stringify(input.contextPack, null, 2),
      '```',
      '',
      '## Instructions',
      '',
      'Assess the quality of this IntentSpec against the available context.',
      `Use assessment_id format: "assess_<uuid>"`,
      `Use concern_id format: "con_<uuid>"`,
      `Set created_at to: "${new Date().toISOString()}"`,
      `Set intent_id to the ID from the IntentSpec if available, or generate one`,
      '',
      'Key principles:',
      '1. Be constructive, not obstructive',
      '2. Only flag genuine issues that would cause problems',
      '3. Reasonable assumptions with good confidence should be accepted',
      '4. Most clear requests should get "proceed" recommendation',
      '',
      'Respond with only the JSON AssessmentReport object, no other text.',
    ];

    return parts.join('\n');
  }

  getOutputSchema(): z.ZodSchema<AssessmentReport> {
    return AssessmentReportSchema;
  }

  /**
   * Check if assessment recommends proceeding
   */
  static shouldProceed(assessment: AssessmentReport): boolean {
    return assessment.recommendation === 'proceed';
  }

  /**
   * Check if there are critical or high severity concerns
   */
  static hasBlockingConcerns(assessment: AssessmentReport): boolean {
    return assessment.concerns.some(
      c => c.severity === 'critical' || c.severity === 'high'
    );
  }

  /**
   * Get concerns by severity
   */
  static getConcernsBySeverity(
    assessment: AssessmentReport,
    severity: 'low' | 'medium' | 'high' | 'critical'
  ): AssessmentReport['concerns'] {
    return assessment.concerns.filter(c => c.severity === severity);
  }

  /**
   * Get a summary of the assessment for display
   */
  static getSummary(assessment: AssessmentReport): string {
    const concerns = assessment.concerns.length;
    const critical = assessment.concerns.filter(c => c.severity === 'critical').length;
    const high = assessment.concerns.filter(c => c.severity === 'high').length;

    let summary = `Score: ${assessment.overall_score}/100`;
    if (concerns > 0) {
      summary += ` | ${concerns} concern(s)`;
      if (critical > 0) summary += ` (${critical} critical)`;
      if (high > 0) summary += ` (${high} high)`;
    }
    summary += ` | Recommendation: ${assessment.recommendation}`;
    return summary;
  }
}
