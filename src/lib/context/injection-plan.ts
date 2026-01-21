/**
 * Injection Plan v1
 *
 * Central source of truth for what was injected into a pipeline run.
 * Enables reproducibility, debugging, and contract coverage tracking.
 *
 * STEP 3C: Single, debuggable injection plan for the entire run.
 */

import { z } from 'zod';

// ============================================================================
// Selection Trace Types
// ============================================================================

/**
 * Reason why something was selected for injection
 */
export type SelectionReason =
  | 'always_included' // Core packs that are always injected
  | 'router_candidate' // Selected based on router output
  | 'interpreter_selected' // Explicitly chosen by interpreter
  | 'concept_minimum_kit' // Required for workflow/playbook concept coverage
  | 'domain_pack' // Domain-specific terminology
  | 'toolset_bundle' // Tool bundle for planner
  | 'fallback_default'; // Fallback when nothing else matched

/**
 * A single entry in the selection trace log
 */
export interface SelectionTraceEntry {
  /** What was selected */
  item: string;
  /** Category: 'pack' | 'contract' | 'toolset' */
  category: 'pack' | 'contract' | 'toolset';
  /** Why it was selected */
  reason: SelectionReason;
  /** Supporting evidence (score, concept type, etc.) */
  evidence?: string;
  /** Order in which it was selected */
  order: number;
}

// ============================================================================
// Routing Info
// ============================================================================

export interface RoutingCandidate {
  contractKey: string;
  score: number;
  reasons: string[];
}

export interface InjectionRoutingInfo {
  /** Detected domain */
  domain: string;
  /** Router candidates with scores */
  routerCandidates: RoutingCandidate[];
  /** Overall routing confidence (0-1) */
  confidence: number;
  /** High-level reasons for routing decision */
  reasons: string[];
  /** Whether LLM fallback was used */
  llmFallbackUsed?: boolean;
  /** Whether routing was ambiguous */
  ambiguous?: boolean;
}

// ============================================================================
// Selected Contracts
// ============================================================================

export interface SelectedContract {
  /** Full contract ID (e.g., 'task.create') */
  contractId: string;
  /** Contract key for lookup */
  contractKey: string;
  /** Contract version */
  version: string;
  /** Why this contract was selected */
  reason: SelectionReason;
  /** Additional evidence */
  evidence?: string;
}

// ============================================================================
// Included Packs
// ============================================================================

export interface IncludedPack {
  /** Pack ID */
  packId: string;
  /** Pack version */
  version: string;
  /** Whether it was actually included */
  included: boolean;
  /** Token estimate for this pack */
  tokenEstimate?: number;
}

export interface IncludedToolsetBundle {
  /** Toolset ID (e.g., 'toolset_groovy_v0') */
  toolsetId: string;
  /** Toolset display name */
  toolsetName: string;
  /** List of tool names included */
  toolNames: string[];
  /** Version map for each tool */
  toolVersions: Record<string, string>;
  /** Total token estimate for the bundle */
  tokenEstimate: number;
}

export interface IncludedDomainPack {
  /** Domain identifier */
  domain: string;
  /** Pack version */
  version: string;
  /** Whether it was included */
  included: boolean;
  /** Token estimate */
  tokenEstimate?: number;
}

export interface IncludedPacks {
  /** Core Groovy concepts pack */
  groovyConceptsCore: IncludedPack;
  /** Extended concept packs included */
  extendedConceptPacks: IncludedPack[];
  /** Tool semantics pack */
  toolSemanticsPack: IncludedPack;
  /** Domain-specific pack */
  domainPack: IncludedDomainPack | null;
  /** Toolset bundle for planner */
  toolsetBundle: IncludedToolsetBundle | null;
}

// ============================================================================
// Assembly Stats
// ============================================================================

export interface AssemblyStats {
  /** Total estimated tokens across all injections */
  tokenEstimateTotal: number;
  /** Per-section token estimates */
  perSectionEstimates: {
    groovyConceptsCore: number;
    extendedConceptPacks: number;
    toolSemanticsPack: number;
    domainPack: number;
    operationContracts: number;
    toolsetBundle: number;
    systemRules: number;
  };
  /** Time taken to assemble (ms) */
  assemblyDurationMs: number;
}

// ============================================================================
// Interpreter vs Planner Context
// ============================================================================

export interface ContextBlocks {
  /** Context text for Interpreter agent */
  interpreterContextText: string;
  /** Context text for Planner agent */
  plannerContextText: string;
  /** Token estimates */
  interpreterTokenEstimate: number;
  plannerTokenEstimate: number;
}

// ============================================================================
// InjectionPlan v1
// ============================================================================

export interface InjectionPlanV1 {
  /** Schema version */
  version: 'v1';

  /** Unique run identifier */
  runId: string;

  /** When the plan was created */
  createdAt: string;

  /** Routing information */
  routingInfo: InjectionRoutingInfo;

  /** Operation contracts selected for injection */
  selectedContracts: SelectedContract[];

  /** Packs included in injection */
  includedPacks: IncludedPacks;

  /** Token and timing statistics */
  assemblyStats: AssemblyStats;

  /** Context blocks for each agent */
  contextBlocks: ContextBlocks;

  /** Debug trace of selection decisions */
  debug: {
    selectionTrace: SelectionTraceEntry[];
  };
}

// ============================================================================
// Zod Schemas for Validation
// ============================================================================

export const SelectionTraceEntrySchema = z.object({
  item: z.string(),
  category: z.enum(['pack', 'contract', 'toolset']),
  reason: z.enum([
    'always_included',
    'router_candidate',
    'interpreter_selected',
    'concept_minimum_kit',
    'domain_pack',
    'toolset_bundle',
    'fallback_default',
  ]),
  evidence: z.string().optional(),
  order: z.number(),
});

export const RoutingCandidateSchema = z.object({
  contractKey: z.string(),
  score: z.number(),
  reasons: z.array(z.string()),
});

export const InjectionRoutingInfoSchema = z.object({
  domain: z.string(),
  routerCandidates: z.array(RoutingCandidateSchema),
  confidence: z.number().min(0).max(1),
  reasons: z.array(z.string()),
  llmFallbackUsed: z.boolean().optional(),
  ambiguous: z.boolean().optional(),
});

export const SelectedContractSchema = z.object({
  contractId: z.string(),
  contractKey: z.string(),
  version: z.string(),
  reason: z.enum([
    'always_included',
    'router_candidate',
    'interpreter_selected',
    'concept_minimum_kit',
    'domain_pack',
    'toolset_bundle',
    'fallback_default',
  ]),
  evidence: z.string().optional(),
});

export const IncludedPackSchema = z.object({
  packId: z.string(),
  version: z.string(),
  included: z.boolean(),
  tokenEstimate: z.number().optional(),
});

export const IncludedToolsetBundleSchema = z.object({
  toolsetId: z.string(),
  toolsetName: z.string(),
  toolNames: z.array(z.string()),
  toolVersions: z.record(z.string(), z.string()),
  tokenEstimate: z.number(),
});

export const IncludedDomainPackSchema = z.object({
  domain: z.string(),
  version: z.string(),
  included: z.boolean(),
  tokenEstimate: z.number().optional(),
});

export const IncludedPacksSchema = z.object({
  groovyConceptsCore: IncludedPackSchema,
  extendedConceptPacks: z.array(IncludedPackSchema),
  toolSemanticsPack: IncludedPackSchema,
  domainPack: IncludedDomainPackSchema.nullable(),
  toolsetBundle: IncludedToolsetBundleSchema.nullable(),
});

export const AssemblyStatsSchema = z.object({
  tokenEstimateTotal: z.number(),
  perSectionEstimates: z.object({
    groovyConceptsCore: z.number(),
    extendedConceptPacks: z.number(),
    toolSemanticsPack: z.number(),
    domainPack: z.number(),
    operationContracts: z.number(),
    toolsetBundle: z.number(),
    systemRules: z.number(),
  }),
  assemblyDurationMs: z.number(),
});

export const ContextBlocksSchema = z.object({
  interpreterContextText: z.string(),
  plannerContextText: z.string(),
  interpreterTokenEstimate: z.number(),
  plannerTokenEstimate: z.number(),
});

export const InjectionPlanV1Schema = z.object({
  version: z.literal('v1'),
  runId: z.string(),
  createdAt: z.string(),
  routingInfo: InjectionRoutingInfoSchema,
  selectedContracts: z.array(SelectedContractSchema),
  includedPacks: IncludedPacksSchema,
  assemblyStats: AssemblyStatsSchema,
  contextBlocks: ContextBlocksSchema,
  debug: z.object({
    selectionTrace: z.array(SelectionTraceEntrySchema),
  }),
});

// ============================================================================
// Type Aliases
// ============================================================================

export type InjectionPlan = InjectionPlanV1;

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create an empty/default InjectionPlan for initialization
 */
export function createEmptyInjectionPlan(runId: string): InjectionPlanV1 {
  return {
    version: 'v1',
    runId,
    createdAt: new Date().toISOString(),
    routingInfo: {
      domain: 'multi',
      routerCandidates: [],
      confidence: 0,
      reasons: [],
    },
    selectedContracts: [],
    includedPacks: {
      groovyConceptsCore: { packId: 'groovy_concepts_core', version: '1.0.0', included: false },
      extendedConceptPacks: [],
      toolSemanticsPack: { packId: 'tool_semantics', version: '1.0.0', included: false },
      domainPack: null,
      toolsetBundle: null,
    },
    assemblyStats: {
      tokenEstimateTotal: 0,
      perSectionEstimates: {
        groovyConceptsCore: 0,
        extendedConceptPacks: 0,
        toolSemanticsPack: 0,
        domainPack: 0,
        operationContracts: 0,
        toolsetBundle: 0,
        systemRules: 0,
      },
      assemblyDurationMs: 0,
    },
    contextBlocks: {
      interpreterContextText: '',
      plannerContextText: '',
      interpreterTokenEstimate: 0,
      plannerTokenEstimate: 0,
    },
    debug: {
      selectionTrace: [],
    },
  };
}

/**
 * Validate an InjectionPlan
 */
export function validateInjectionPlan(
  plan: unknown
): { valid: true; plan: InjectionPlanV1 } | { valid: false; errors: string[] } {
  const result = InjectionPlanV1Schema.safeParse(plan);
  if (result.success) {
    return { valid: true, plan: result.data };
  }
  // Zod uses .issues not .errors
  const issues = result.error?.issues || [];
  return {
    valid: false,
    errors: issues.map((e) => `${e.path.join('.')}: ${e.message}`),
  };
}

/**
 * Get summary statistics from an InjectionPlan
 */
export function getInjectionPlanSummary(plan: InjectionPlanV1): {
  totalTokens: number;
  contractCount: number;
  packCount: number;
  hasToolset: boolean;
  domain: string;
  topContractKey: string | null;
} {
  const packCount =
    (plan.includedPacks.groovyConceptsCore.included ? 1 : 0) +
    plan.includedPacks.extendedConceptPacks.filter((p) => p.included).length +
    (plan.includedPacks.toolSemanticsPack.included ? 1 : 0) +
    (plan.includedPacks.domainPack?.included ? 1 : 0);

  return {
    totalTokens: plan.assemblyStats.tokenEstimateTotal,
    contractCount: plan.selectedContracts.length,
    packCount,
    hasToolset: plan.includedPacks.toolsetBundle !== null,
    domain: plan.routingInfo.domain,
    topContractKey: plan.selectedContracts[0]?.contractKey || null,
  };
}
