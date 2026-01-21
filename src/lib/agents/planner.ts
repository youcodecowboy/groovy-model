import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { BaseAgent, type AgentConfig } from './base-agent';
import {
  ActionPlanSchema,
  type ActionPlan,
  type IntentSpec,
  type ContextPack,
  type PipelineStage,
  type ContractDraft,
} from '../contracts';
import {
  PLANNER_SYSTEM_PROMPT,
  PLANNER_CONTRACT_DRAFT_PROMPT,
  PLANNER_EXPECTED_STATE_DIFF_PROMPT,
} from '../prompts/planner';
import type { ToolInjectionBundle } from '../tools';

// Legacy input for the Planner (IntentSpec-based)
export interface PlannerInput {
  intentSpec: IntentSpec;
  contextPack: ContextPack;
}

// New input for the Planner (ContractDraft-based)
export interface PlannerInputV2 {
  contractDrafts: ContractDraft[];
  contextPack: ContextPack;
  /** Optional tool injection bundle for constraining available tools */
  toolBundle?: ToolInjectionBundle;
}

// Union type for both input formats
export type AnyPlannerInput = PlannerInput | PlannerInputV2;

// Type guard to check if input is V2 format
function isV2Input(input: AnyPlannerInput): input is PlannerInputV2 {
  return 'contractDrafts' in input;
}

export class PlannerAgent extends BaseAgent<AnyPlannerInput, ActionPlan> {
  readonly name = 'Planner';
  readonly stage: PipelineStage = 'plan';
  readonly inputContract = 'IntentSpec.v1'; // Legacy, kept for backward compatibility
  readonly outputContract = 'ActionPlan.v1';

  constructor(config: AgentConfig = {}) {
    super({
      temperature: 0.6, // Allow some creativity in plan generation
      maxTokens: 8192, // Plans can be long
      ...config,
    });
  }

  // Enable knowledge injection for planner
  protected shouldInjectKnowledge(): boolean {
    return true;
  }

  // Extract domain from any planner input format
  protected extractDomain(input: AnyPlannerInput): string {
    return input.contextPack.domain || 'multi';
  }

  getSystemPrompt(): string {
    return PLANNER_SYSTEM_PROMPT;
  }

  buildPrompt(input: AnyPlannerInput): string {
    if (isV2Input(input)) {
      return this.buildPromptV2(input);
    }
    return this.buildPromptLegacy(input);
  }

  // New prompt builder for ContractDraft[] input
  private buildPromptV2(input: PlannerInputV2): string {
    const intentId = `int_${uuidv4()}`;

    const parts: string[] = [];

    // Include tool injection if provided
    if (input.toolBundle) {
      parts.push(input.toolBundle.prompt_text);
      parts.push('');
    }

    parts.push(
      '## ContractDrafts',
      '',
      PLANNER_CONTRACT_DRAFT_PROMPT,
      '',
      '```json',
      JSON.stringify(input.contractDrafts, null, 2),
      '```',
      '',
      '## ContextPack',
      '',
      '```json',
      JSON.stringify(input.contextPack, null, 2),
      '```',
      '',
      '## Instructions',
      '',
      'Generate an ActionPlan that implements the intent(s) from the ContractDrafts above.',
      '',
      'ID formats:',
      '- plan_id: "plan_<uuid>"',
      '- call_id: "call_<uuid>"',
      '- check_id: "chk_<uuid>"',
      '- diff_id: "diff_<uuid>"',
      '- operation_id: "dop_<uuid>"',
      '- flag_id: "rf_<uuid>"',
      '- fallback_id: "fb_<uuid>"',
      '',
      `Set created_at to: "${new Date().toISOString()}"`,
      `Set intent_id to: "${intentId}"`,
      '',
    );

    // Use injected tools or fall back to default mapping
    if (input.toolBundle) {
      parts.push(
        '### Tool Selection',
        '',
        `Use ONLY tools from the "${input.toolBundle.toolset_name}" toolset defined above.`,
        'Map ContractDraft intents to the most appropriate tools:',
        '',
        '- Match contractType to tool categories (e.g., task_intent → groovy.task.* tools)',
        '- Map slotValues directly to tool arguments where names match',
        '- For slotValues without direct matches, use semantic mapping:',
        '  - action_description → name/description args',
        '  - assignee → assignee arg',
        '  - due_date → due_date arg',
        '',
      );
    } else {
      parts.push(
        '### Mapping ContractDrafts to Tool Calls',
        '',
        'For each ContractDraft:',
        '1. Map contractType to the appropriate tool(s):',
        '   - task_intent → create_task (with slotValues as parameters)',
        '   - workflow_intent → create_workflow + create_task_batch',
        '   - project_intent → create_project + nested workflows',
        '   - campaign_intent → create_campaign + nested projects',
        '   - update_intent → update_entity',
        '   - assignment_intent → assign_owner or bulk_assign',
        '   - scheduling_intent → set_due_date or set_timeline',
        '',
        '2. Map slotValues to tool parameters:',
        '   - action_description → task name/description',
        '   - assignee → assignee in create_task or assign_owner',
        '   - due_date → due_date parameter',
        '   - priority → priority parameter',
        '   - target_entity_type → entity_type in updates',
        '   - target_entity_id → entity_id in updates',
        '',
      );
    }

    parts.push(
      '3. Include assumptions in the preview.assumptions',
      '',
      '4. If openQuestions exist, note them in preview.warnings',
      '',
      'Key principles:',
      '1. Expand the drafts into comprehensive tool calls',
      '2. Order dependencies correctly with depends_on',
      '3. Add appropriate precondition checks',
      '4. Assess risks and flag appropriately',
      '5. Create a clear, user-friendly preview',
      '6. Require approval for significant changes',
      '',
      'Remember: Small input → Large action plan. This is where the magic happens.',
      '',
    );

    // Add ExpectedStateDiff v1 instructions
    parts.push(
      '## ExpectedStateDiff (Tool-Agnostic Planning)',
      '',
      PLANNER_EXPECTED_STATE_DIFF_PROMPT,
      '',
      '### Output Requirements',
      '',
      'Your output should include BOTH:',
      '1. `tool_calls` - The specific tool calls to execute',
      '2. `expected_state_diff_v1` - The tool-agnostic state diff (ExpectedStateDiff.v1 format)',
      '',
      'The expected_state_diff_v1 enables:',
      '- Deterministic verification that tool_calls implement the intended changes',
      '- Automatic compilation to alternative tool calls if needed',
      '- Clear documentation of what the plan intends to change',
      '',
      'Respond with only the JSON ActionPlan object (with expected_state_diff_v1 field), no other text.',
    );

    return parts.join('\n');
  }

  // Legacy prompt builder for IntentSpec input
  private buildPromptLegacy(input: PlannerInput): string {
    const parts: string[] = [
      '## IntentSpec',
      '',
      '```json',
      JSON.stringify(input.intentSpec, null, 2),
      '```',
      '',
      '## ContextPack',
      '',
      '```json',
      JSON.stringify(input.contextPack, null, 2),
      '```',
      '',
      '## Instructions',
      '',
      'Generate an ActionPlan that implements this intent.',
      '',
      'ID formats:',
      '- plan_id: "plan_<uuid>"',
      '- call_id: "call_<uuid>"',
      '- check_id: "chk_<uuid>"',
      '- diff_id: "diff_<uuid>"',
      '- operation_id: "dop_<uuid>"',
      '- flag_id: "rf_<uuid>"',
      '- fallback_id: "fb_<uuid>"',
      '',
      `Set created_at to: "${new Date().toISOString()}"`,
      `Set intent_id to: "${input.intentSpec.intent_id}"`,
      '',
      'Key principles:',
      '1. Expand the intent into comprehensive tool calls',
      '2. Order dependencies correctly with depends_on',
      '3. Add appropriate precondition checks',
      '4. Assess risks and flag appropriately',
      '5. Create a clear, user-friendly preview',
      '6. Require approval for significant changes',
      '',
      'Remember: Small input → Large action plan. This is where the magic happens.',
      '',
      'Respond with only the JSON ActionPlan object, no other text.',
    ];

    return parts.join('\n');
  }

  getOutputSchema(): z.ZodSchema<ActionPlan> {
    return ActionPlanSchema;
  }

  /**
   * Check if plan requires user approval
   */
  static requiresApproval(plan: ActionPlan): boolean {
    return (
      plan.approval?.required ||
      plan.expected_state_diff.requires_approval ||
      plan.risk_flags.some((f) => f.severity === 'critical')
    );
  }

  /**
   * Get the preview summary for display
   */
  static getPreviewSummary(plan: ActionPlan): {
    summary: string;
    changes: Array<{ type: string; entity: string; description: string }>;
    assumptions: string[];
    warnings: string[];
    riskLevel: 'low' | 'medium' | 'high';
  } {
    // Determine overall risk level
    const hasCritical = plan.risk_flags.some((f) => f.severity === 'critical');
    const hasWarning = plan.risk_flags.some((f) => f.severity === 'warning');
    const riskLevel = hasCritical ? 'high' : hasWarning ? 'medium' : 'low';

    return {
      summary: plan.preview.summary,
      changes: plan.preview.changes,
      assumptions: plan.preview.assumptions,
      warnings: plan.preview.warnings || [],
      riskLevel,
    };
  }

  /**
   * Get ordered tool calls (sorted by sequence and dependencies)
   */
  static getOrderedToolCalls(plan: ActionPlan): ActionPlan['tool_calls'] {
    // Sort by sequence number
    return [...plan.tool_calls].sort((a, b) => a.sequence - b.sequence);
  }
}
