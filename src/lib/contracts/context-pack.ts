import { z } from 'zod';

// ContextPack.v1 - Enriched context for interpretation
export const ActorSchema = z.object({
  user_id: z.string(),
  role: z.string(),
  org_id: z.string().optional(),
  permissions: z.array(z.string()).optional(),
});

export const ScopeSchema = z.object({
  campaign_id: z.string().optional(),
  project_id: z.string().optional(),
  playbook_id: z.string().optional(),
  workflow_id: z.string().optional(),
  asset_id: z.string().optional(),
});

export const RecentActivitySchema = z.object({
  type: z.string(),
  timestamp: z.string(),
  description: z.string(),
  entity_id: z.string().optional(),
});

export const TeamMemberSchema = z.object({
  user_id: z.string(),
  name: z.string(),
  role: z.string(),
  capacity: z.number().min(0).max(100).optional(),
});

export const ContextPackSchema = z.object({
  context_id: z.string(),
  created_at: z.string(),

  // Who is making the request
  actor: ActorSchema,

  // Current scope/workspace
  scope: ScopeSchema,

  // Domain context
  domain: z.enum(['fashion', 'construction', 'mro', 'warehouse', 'multi']),
  site_id: z.string().optional(),

  // Recent activities for context
  recent_activities: z.array(RecentActivitySchema).optional(),

  // Available team members
  team: z.array(TeamMemberSchema).optional(),

  // Active campaigns/projects
  active_campaigns: z.array(z.object({
    id: z.string(),
    name: z.string(),
    status: z.string(),
  })).optional(),

  // User preferences and patterns
  user_preferences: z.record(z.string(), z.unknown()).optional(),

  // Domain-specific data
  domain_context: z.record(z.string(), z.unknown()).optional(),

  // Raw input that generated this context
  raw_input: z.string(),
});

export type Actor = z.infer<typeof ActorSchema>;
export type Scope = z.infer<typeof ScopeSchema>;
export type RecentActivity = z.infer<typeof RecentActivitySchema>;
export type TeamMember = z.infer<typeof TeamMemberSchema>;
export type ContextPack = z.infer<typeof ContextPackSchema>;
