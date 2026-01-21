import { z } from 'zod';
import { BaseAgent, generateId, type AgentConfig } from './base-agent';
import { ContextPackSchema } from '../contracts/context-pack';
import type { PipelineStage } from '../contracts';
import { CONTEXT_DRAFTER_SYSTEM_PROMPT } from '../prompts/context-drafter';

// Use the schema's inferred type for agent output
type ContextPackOutput = z.infer<typeof ContextPackSchema>;

// Input for the Context Drafter
export interface ContextDrafterInput {
  rawInput: string;
  actor: {
    userId: string;
    role: string;
    orgId?: string;
  };
  domain: 'fashion' | 'construction' | 'mro' | 'warehouse' | 'multi';
  siteId?: string;
  existingScope?: {
    campaignId?: string;
    projectId?: string;
    workflowId?: string;
  };
  userHistory?: Array<{
    type: string;
    timestamp: string;
    description: string;
  }>;
  teamMembers?: Array<{
    userId: string;
    name: string;
    role: string;
    capacity?: number;
  }>;
  activeCampaigns?: Array<{
    id: string;
    name: string;
    status: string;
  }>;
}

export class ContextDrafterAgent extends BaseAgent<ContextDrafterInput, ContextPackOutput> {
  readonly name = 'Context Drafter';
  readonly stage: PipelineStage = 'context';
  readonly inputContract = 'RawInput';
  readonly outputContract = 'ContextPack.v1';

  constructor(config: AgentConfig = {}) {
    super({
      temperature: 0.3, // Lower temperature for more consistent output
      ...config,
    });
  }

  getSystemPrompt(): string {
    return CONTEXT_DRAFTER_SYSTEM_PROMPT;
  }

  buildPrompt(input: ContextDrafterInput): string {
    const parts: string[] = [
      '## User Input',
      `"${input.rawInput}"`,
      '',
      '## Actor Information',
      `- User ID: ${input.actor.userId}`,
      `- Role: ${input.actor.role}`,
    ];

    if (input.actor.orgId) {
      parts.push(`- Organization: ${input.actor.orgId}`);
    }

    parts.push('', `## Domain: ${input.domain}`);

    if (input.siteId) {
      parts.push(`## Site ID: ${input.siteId}`);
    }

    if (input.existingScope) {
      parts.push('', '## Current Scope');
      if (input.existingScope.campaignId) {
        parts.push(`- Campaign: ${input.existingScope.campaignId}`);
      }
      if (input.existingScope.projectId) {
        parts.push(`- Project: ${input.existingScope.projectId}`);
      }
      if (input.existingScope.workflowId) {
        parts.push(`- Workflow: ${input.existingScope.workflowId}`);
      }
    }

    if (input.userHistory && input.userHistory.length > 0) {
      parts.push('', '## Recent User Activity');
      for (const activity of input.userHistory.slice(0, 5)) {
        parts.push(`- [${activity.timestamp}] ${activity.type}: ${activity.description}`);
      }
    }

    if (input.teamMembers && input.teamMembers.length > 0) {
      parts.push('', '## Available Team Members');
      for (const member of input.teamMembers) {
        const capacity = member.capacity !== undefined ? ` (${member.capacity}% available)` : '';
        parts.push(`- ${member.name} (${member.role})${capacity}`);
      }
    }

    if (input.activeCampaigns && input.activeCampaigns.length > 0) {
      parts.push('', '## Active Campaigns');
      for (const campaign of input.activeCampaigns) {
        parts.push(`- ${campaign.name} [${campaign.status}] (ID: ${campaign.id})`);
      }
    }

    parts.push(
      '',
      '## Instructions',
      'Create a ContextPack that enriches this input with relevant context.',
      'Use the context_id format: "ctx_<uuid>"',
      `Set created_at to the current timestamp: "${new Date().toISOString()}"`,
      '',
      'Respond with only the JSON ContextPack object, no other text.'
    );

    return parts.join('\n');
  }

  getOutputSchema(): z.ZodSchema<ContextPackOutput> {
    return ContextPackSchema;
  }

  formatInput(input: ContextDrafterInput): string {
    return this.buildPrompt(input);
  }

  parseOutput(raw: unknown): ContextPackOutput {
    return ContextPackSchema.parse(raw);
  }

  /**
   * Create a minimal context pack without calling the LLM
   * Useful for simple cases or fallback
   */
  static createMinimalContext(input: ContextDrafterInput): ContextPackOutput {
    return {
      context_id: generateId('ctx'),
      created_at: new Date().toISOString(),
      actor: {
        user_id: input.actor.userId,
        role: input.actor.role,
        org_id: input.actor.orgId,
      },
      scope: {
        campaign_id: input.existingScope?.campaignId,
        project_id: input.existingScope?.projectId,
        workflow_id: input.existingScope?.workflowId,
      },
      domain: input.domain,
      site_id: input.siteId,
      recent_activities: input.userHistory?.map((h) => ({
        type: h.type,
        timestamp: h.timestamp,
        description: h.description,
      })),
      team: input.teamMembers?.map((m) => ({
        user_id: m.userId,
        name: m.name,
        role: m.role,
        capacity: m.capacity,
      })),
      active_campaigns: input.activeCampaigns,
      raw_input: input.rawInput,
    };
  }
}
