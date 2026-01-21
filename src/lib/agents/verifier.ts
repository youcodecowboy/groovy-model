import { z } from 'zod';
import { BaseAgent, type AgentConfig } from './base-agent';
import {
  VerificationReportSchema,
  type VerificationReport,
  type IntentSpec,
  type ContextPack,
  type ActionPlan,
  type PipelineStage,
} from '../contracts';
import { VERIFIER_SYSTEM_PROMPT } from '../prompts/verifier';

// Input for the Verifier agent
export interface VerifierInput {
  actionPlan: ActionPlan;
  intentSpec: IntentSpec;
  contextPack: ContextPack;
}

export class VerifierAgent extends BaseAgent<VerifierInput, VerificationReport> {
  readonly name = 'Verifier';
  readonly stage: PipelineStage = 'verify';
  readonly inputContract = 'ActionPlan.v1 + IntentSpec.v1 + ContextPack.v1';
  readonly outputContract = 'VerificationReport.v1';

  constructor(config: AgentConfig = {}) {
    super({
      temperature: 0.2, // Very deterministic for safety verification
      ...config,
    });
  }

  getSystemPrompt(): string {
    return VERIFIER_SYSTEM_PROMPT;
  }

  buildPrompt(input: VerifierInput): string {
    const parts: string[] = [
      '## ActionPlan to Verify',
      '',
      '```json',
      JSON.stringify(input.actionPlan, null, 2),
      '```',
      '',
      '## IntentSpec (original intent)',
      '',
      '```json',
      JSON.stringify(input.intentSpec, null, 2),
      '```',
      '',
      '## ContextPack (actor and scope)',
      '',
      '```json',
      JSON.stringify(input.contextPack, null, 2),
      '```',
      '',
      '## Instructions',
      '',
      'Verify the safety and policy compliance of this ActionPlan.',
      `Use verification_id format: "ver_<uuid>"`,
      `Use check_id format: "pol_<uuid>" for policies, "saf_<uuid>" for safety, "conf_<uuid>" for conflicts`,
      `Set created_at to: "${new Date().toISOString()}"`,
      `Set plan_id to: "${input.actionPlan.plan_id}"`,
      `Set intent_id to: "${input.intentSpec.intent_id}"`,
      '',
      'Key principles:',
      '1. Check all policies, conflicts, and safety concerns',
      '2. Approve safe plans - don\'t be overly cautious',
      '3. Provide clear reasons for any rejection',
      '4. Include actionable remediation for failures',
      '',
      'Respond with only the JSON VerificationReport object, no other text.',
    ];

    return parts.join('\n');
  }

  getOutputSchema(): z.ZodSchema<VerificationReport> {
    return VerificationReportSchema;
  }

  /**
   * Check if verification passed (approved or approved_with_warnings)
   */
  static isApproved(report: VerificationReport): boolean {
    return report.verdict === 'approved' || report.verdict === 'approved_with_warnings';
  }

  /**
   * Check if verification requires human review
   */
  static needsHumanReview(report: VerificationReport): boolean {
    return report.verdict === 'needs_review';
  }

  /**
   * Check if verification was rejected
   */
  static isRejected(report: VerificationReport): boolean {
    return report.verdict === 'rejected';
  }

  /**
   * Get all failed policy checks
   */
  static getFailedPolicies(report: VerificationReport): VerificationReport['policy_checks'] {
    return report.policy_checks.filter(p => !p.passed);
  }

  /**
   * Get critical issues (policies, conflicts, safety)
   */
  static getCriticalIssues(report: VerificationReport): {
    policies: VerificationReport['policy_checks'];
    conflicts: VerificationReport['conflicts'];
    safety: VerificationReport['safety_checks'];
  } {
    return {
      policies: report.policy_checks.filter(p => !p.passed && p.severity === 'critical'),
      conflicts: report.conflicts.filter(c => c.severity === 'critical'),
      safety: report.safety_checks.filter(s => !s.passed && s.risk_level === 'critical'),
    };
  }

  /**
   * Get a summary of the verification for display
   */
  static getSummary(report: VerificationReport): string {
    const { scores, verdict } = report;
    const failedPolicies = report.policy_checks.filter(p => !p.passed).length;
    const conflicts = report.conflicts.length;
    const failedSafety = report.safety_checks.filter(s => !s.passed).length;
    const warnings = report.warnings.length;

    let summary = `Verdict: ${verdict.toUpperCase()} (Score: ${scores.overall_score}/100)`;

    const issues: string[] = [];
    if (failedPolicies > 0) issues.push(`${failedPolicies} policy failure(s)`);
    if (conflicts > 0) issues.push(`${conflicts} conflict(s)`);
    if (failedSafety > 0) issues.push(`${failedSafety} safety issue(s)`);
    if (warnings > 0) issues.push(`${warnings} warning(s)`);

    if (issues.length > 0) {
      summary += ` | ${issues.join(', ')}`;
    }

    return summary;
  }

  /**
   * Check if the plan can be auto-approved (no review needed)
   */
  static canAutoApprove(report: VerificationReport): boolean {
    return (
      report.verdict === 'approved' &&
      report.scores.overall_score >= 90 &&
      report.warnings.length === 0 &&
      (!report.required_approvers || report.required_approvers.length === 0)
    );
  }

  /**
   * Get required modifications before approval
   */
  static getRequiredModifications(
    report: VerificationReport
  ): VerificationReport['required_modifications'] {
    return report.required_modifications || [];
  }
}
