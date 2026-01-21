import { z } from 'zod';
import { BaseAgent, type AgentConfig } from './base-agent';
import {
  GapReportSchema,
  type GapReport,
  type IntentSpec,
  type ContextPack,
  type AssessmentReport,
  type PipelineStage,
} from '../contracts';
import { GAP_DETECTOR_SYSTEM_PROMPT } from '../prompts/gap-detector';

// Input for the Gap Detector agent
export interface GapDetectorInput {
  intentSpec: IntentSpec;
  assessmentReport: AssessmentReport;
  contextPack: ContextPack;
}

export class GapDetectorAgent extends BaseAgent<GapDetectorInput, GapReport> {
  readonly name = 'GapDetector';
  readonly stage: PipelineStage = 'gaps';
  readonly inputContract = 'IntentSpec.v1 + AssessmentReport.v1 + ContextPack.v1';
  readonly outputContract = 'GapReport.v1';

  constructor(config: AgentConfig = {}) {
    super({
      temperature: 0.2, // Very deterministic for gap analysis
      ...config,
    });
  }

  // Enable knowledge injection for gap detector
  protected shouldInjectKnowledge(): boolean {
    return true;
  }

  // Extract domain from GapDetectorInput
  protected extractDomain(input: GapDetectorInput): string {
    return input.contextPack.domain || 'multi';
  }

  getSystemPrompt(): string {
    return GAP_DETECTOR_SYSTEM_PROMPT;
  }

  buildPrompt(input: GapDetectorInput): string {
    const parts: string[] = [
      '## IntentSpec',
      '',
      '```json',
      JSON.stringify(input.intentSpec, null, 2),
      '```',
      '',
      '## AssessmentReport',
      '',
      '```json',
      JSON.stringify(input.assessmentReport, null, 2),
      '```',
      '',
      '## ContextPack (for reference)',
      '',
      '```json',
      JSON.stringify(input.contextPack, null, 2),
      '```',
      '',
      '## Instructions',
      '',
      'Analyze the IntentSpec and AssessmentReport to identify information gaps.',
      `Use gap_id (for the report) format: "gap_<uuid>"`,
      `Use gap_id (for individual gaps) format: "g_<uuid>"`,
      `Set created_at to: "${new Date().toISOString()}"`,
      `Set intent_id to: "${input.intentSpec.intent_id}"`,
      `Set assessment_id to: "${input.assessmentReport.assessment_id}"`,
      '',
      'Key principles:',
      '1. Only identify genuinely missing information',
      '2. Provide sensible defaults where possible',
      '3. Most requests should be able to "proceed" with defaults',
      '4. Blocking gaps are rare - only for true ambiguity or safety',
      '',
      'Respond with only the JSON GapReport object, no other text.',
    ];

    return parts.join('\n');
  }

  getOutputSchema(): z.ZodSchema<GapReport> {
    return GapReportSchema;
  }

  /**
   * Check if there are blocking gaps
   */
  static hasBlockingGaps(report: GapReport): boolean {
    return report.blocking_gaps.length > 0;
  }

  /**
   * Check if we can proceed with defaults
   */
  static canProceed(report: GapReport): boolean {
    return report.can_proceed_with_defaults && report.blocking_gaps.length === 0;
  }

  /**
   * Get all gaps that need user input (blocking + warning-level optional)
   */
  static getGapsNeedingInput(report: GapReport): GapReport['blocking_gaps'] {
    const warningGaps = report.optional_gaps.filter(g => g.severity === 'warning');
    return [...report.blocking_gaps, ...warningGaps];
  }

  /**
   * Get suggested defaults for a field
   */
  static getDefaultForField(report: GapReport, field: string): unknown | undefined {
    const suggestion = report.suggested_defaults.find(d => d.field === field);
    return suggestion?.value;
  }

  /**
   * Get a summary of gaps for display
   */
  static getSummary(report: GapReport): string {
    const blocking = report.blocking_gaps.length;
    const warnings = report.optional_gaps.filter(g => g.severity === 'warning').length;
    const info = report.optional_gaps.filter(g => g.severity === 'info').length;
    const defaults = report.suggested_defaults.length;

    let summary = '';
    if (blocking > 0) {
      summary += `${blocking} blocking gap(s)`;
    }
    if (warnings > 0) {
      summary += summary ? `, ${warnings} warning(s)` : `${warnings} warning(s)`;
    }
    if (info > 0) {
      summary += summary ? `, ${info} info` : `${info} info`;
    }
    if (defaults > 0) {
      summary += summary ? ` | ${defaults} default(s) suggested` : `${defaults} default(s) suggested`;
    }
    if (!summary) {
      summary = 'No gaps identified';
    }

    return summary;
  }
}
