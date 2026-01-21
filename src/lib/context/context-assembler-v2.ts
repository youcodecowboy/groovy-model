/**
 * Context Assembler v2
 *
 * Produces InjectionPlan + separate context blocks for Interpreter and Planner.
 * This is the central assembly point for all context injection.
 *
 * STEP 3C: Single source of truth for what gets injected per run.
 */

import type {
  InjectionPlanV1,
  InjectionRoutingInfo,
  SelectedContract,
  SelectionTraceEntry,
  IncludedPacks,
  AssemblyStats,
  ContextBlocks,
  IncludedToolsetBundle,
  IncludedDomainPack,
  IncludedPack,
} from './injection-plan';
import { createEmptyInjectionPlan } from './injection-plan';
import {
  selectOperationContracts,
  type ContractSelectionConfig,
  type ContractSelectorInput,
  DEFAULT_SELECTION_CONFIG,
} from './contract-selector';
import type { InterpreterOutput } from '../contracts/contract-draft';
import type { ContextPack } from '../contracts/context-pack';
import type { Domain, DOMAIN_PACKS } from '../contracts/domainPacks';
import { getCompactLingo } from '../contracts/domainPacks';
import {
  getConceptPackContent,
  GROOVY_CONCEPTS_CORE,
  CONCEPT_PACKS_VERSION,
} from './concept-packs';
import {
  getOperationContractAsPrompt,
  OPERATION_REGISTRY_VERSION,
} from '../contracts/v2/operation-registry';
import {
  getToolSemanticsPack,
  estimateSemanticsPackTokens,
} from '../tools/toolSemanticsPack';

// ============================================================================
// Input Types
// ============================================================================

export interface RoutingResult {
  primary: {
    contractType: string;
    domain: string;
    confidence: number;
    reasons: string[];
  };
  candidates: Array<{
    contractType: string;
    score: number;
    reasons: string[];
  }>;
  ambiguous?: boolean;
  llmFallbackUsed?: boolean;
}

export interface ToolBundle {
  toolsetId: string;
  toolsetName: string;
  tools: Array<{
    tool_name: string;
    version: string;
  }>;
  promptText: string;
  tokenEstimate: number;
}

export interface AssembleInjectionPlanInput {
  /** Unique run identifier */
  runId: string;

  /** Context pack from initial context extraction */
  contextPack: ContextPack;

  /** Routing result from router */
  routingResult: RoutingResult;

  /** Interpreter output (if available, for second-pass injection) */
  interpreterOutput?: InterpreterOutput;

  /** Tool bundle for planner (optional) */
  toolBundle?: ToolBundle;

  /** Selection configuration overrides */
  selectionConfig?: Partial<ContractSelectionConfig>;

  /** Include tool semantics pack */
  includeToolSemantics?: boolean;

  /** Concept packs token budget (default: unlimited for accuracy) */
  conceptPacksMaxTokens?: number;
}

// ============================================================================
// Output Types
// ============================================================================

export interface AssembleInjectionPlanResult {
  /** The complete injection plan */
  injectionPlan: InjectionPlanV1;

  /** Warnings/issues during assembly */
  warnings: string[];
}

// ============================================================================
// Token Estimation
// ============================================================================

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

// ============================================================================
// System Rules
// ============================================================================

function buildSystemRulesText(domain: string): string {
  const parts: string[] = [];

  parts.push('## System Rules');
  parts.push('');
  parts.push('When processing this request:');
  parts.push('1. Always output valid structured JSON');
  parts.push('2. Never hallucinate entity IDs - use placeholders if unknown');
  parts.push('3. List open_questions when required information is missing');
  parts.push('4. Follow the semantic slots defined in the operation contracts below');
  parts.push('5. Make assumptions explicit with confidence levels');
  parts.push('');

  return parts.join('\n');
}

// ============================================================================
// Main Assembly Function
// ============================================================================

/**
 * Assemble a complete InjectionPlan with separate interpreter/planner context blocks
 */
export function assembleInjectionPlanAndBundle(
  input: AssembleInjectionPlanInput
): AssembleInjectionPlanResult {
  const startTime = Date.now();
  const warnings: string[] = [];

  // Initialize plan
  const plan = createEmptyInjectionPlan(input.runId);
  plan.createdAt = new Date().toISOString();

  // Track selection order
  let traceOrder = 0;
  const selectionTrace: SelectionTraceEntry[] = [];

  // =========================================================================
  // 1. Build Routing Info
  // =========================================================================
  const routingInfo: InjectionRoutingInfo = {
    domain: input.routingResult.primary.domain || 'multi',
    routerCandidates: input.routingResult.candidates.map((c) => ({
      contractKey: c.contractType,
      score: c.score,
      reasons: c.reasons,
    })),
    confidence: input.routingResult.primary.confidence,
    reasons: input.routingResult.primary.reasons,
    llmFallbackUsed: input.routingResult.llmFallbackUsed,
    ambiguous: input.routingResult.ambiguous,
  };
  plan.routingInfo = routingInfo;

  // =========================================================================
  // 2. Select Operation Contracts (deterministic)
  // =========================================================================
  const selectionInput: ContractSelectorInput = {
    routerCandidates: routingInfo.routerCandidates,
    routerConfidence: routingInfo.confidence,
    interpreterOutput: input.interpreterOutput,
    domain: routingInfo.domain,
    config: input.selectionConfig,
  };

  const selectionResult = selectOperationContracts(selectionInput);
  plan.selectedContracts = selectionResult.selectedContracts;

  // Merge selection trace
  for (const entry of selectionResult.selectionTrace) {
    selectionTrace.push({ ...entry, order: traceOrder++ });
  }

  // =========================================================================
  // 3. Build Included Packs
  // =========================================================================
  const includedPacks: IncludedPacks = {
    groovyConceptsCore: {
      packId: 'groovy_concepts_core',
      version: CONCEPT_PACKS_VERSION,
      included: true,
      tokenEstimate: GROOVY_CONCEPTS_CORE.estimatedTokens,
    },
    extendedConceptPacks: [],
    toolSemanticsPack: {
      packId: 'tool_semantics',
      version: '1.0.0',
      included: input.includeToolSemantics !== false,
      tokenEstimate: estimateSemanticsPackTokens(),
    },
    domainPack: null,
    toolsetBundle: null,
  };

  // Always include core concepts
  selectionTrace.push({
    item: 'groovy_concepts_core',
    category: 'pack',
    reason: 'always_included',
    evidence: 'Core concepts are always injected for clarity',
    order: traceOrder++,
  });

  // Include tool semantics (for planner)
  if (includedPacks.toolSemanticsPack.included) {
    selectionTrace.push({
      item: 'tool_semantics',
      category: 'pack',
      reason: 'always_included',
      evidence: 'Tool semantics provide critical safety rules for planner',
      order: traceOrder++,
    });
  }

  // Extended concept packs based on detected concepts
  const conceptPackResult = getConceptPackContent({
    includeExtended: selectionResult.extendedConceptPacks,
    maxTokens: input.conceptPacksMaxTokens || 10000, // High default for accuracy
  });

  for (const packId of conceptPackResult.packsIncluded) {
    if (packId !== 'groovy_concepts_core') {
      includedPacks.extendedConceptPacks.push({
        packId,
        version: CONCEPT_PACKS_VERSION,
        included: true,
        tokenEstimate: Math.ceil(conceptPackResult.estimatedTokens / conceptPackResult.packsIncluded.length),
      });

      selectionTrace.push({
        item: packId,
        category: 'pack',
        reason: 'concept_minimum_kit',
        evidence: `Extended pack for detected concept`,
        order: traceOrder++,
      });
    }
  }

  // Domain pack
  if (selectionResult.includeDomainPack && routingInfo.domain !== 'multi') {
    const domainText = getCompactLingo(routingInfo.domain as Domain, 15);
    const domainTokens = estimateTokens(domainText);

    includedPacks.domainPack = {
      domain: routingInfo.domain,
      version: '1.0.0',
      included: true,
      tokenEstimate: domainTokens,
    };

    selectionTrace.push({
      item: `domain_pack:${routingInfo.domain}`,
      category: 'pack',
      reason: 'domain_pack',
      evidence: `Domain detected with confidence ${routingInfo.confidence.toFixed(2)}`,
      order: traceOrder++,
    });
  }

  // Toolset bundle
  if (input.toolBundle) {
    includedPacks.toolsetBundle = {
      toolsetId: input.toolBundle.toolsetId,
      toolsetName: input.toolBundle.toolsetName,
      toolNames: input.toolBundle.tools.map((t) => t.tool_name),
      toolVersions: Object.fromEntries(
        input.toolBundle.tools.map((t) => [t.tool_name, t.version])
      ),
      tokenEstimate: input.toolBundle.tokenEstimate,
    };

    selectionTrace.push({
      item: `toolset:${input.toolBundle.toolsetId}`,
      category: 'toolset',
      reason: 'toolset_bundle',
      evidence: `${input.toolBundle.tools.length} tools included for planner`,
      order: traceOrder++,
    });
  }

  plan.includedPacks = includedPacks;

  // =========================================================================
  // 4. Build Context Blocks (Interpreter vs Planner)
  // =========================================================================
  const contextBlocks = buildContextBlocks(
    plan,
    conceptPackResult.content,
    routingInfo.domain,
    input.toolBundle
  );
  plan.contextBlocks = contextBlocks;

  // =========================================================================
  // 5. Calculate Assembly Stats
  // =========================================================================
  const assemblyStats = calculateAssemblyStats(plan, startTime);
  plan.assemblyStats = assemblyStats;

  // =========================================================================
  // 6. Finalize Debug Trace
  // =========================================================================
  plan.debug.selectionTrace = selectionTrace;

  return {
    injectionPlan: plan,
    warnings,
  };
}

// ============================================================================
// Build Context Blocks
// ============================================================================

function buildContextBlocks(
  plan: InjectionPlanV1,
  conceptPackContent: string,
  domain: string,
  toolBundle?: ToolBundle
): ContextBlocks {
  // =========================================================================
  // INTERPRETER CONTEXT
  // - Groovy concepts core
  // - Domain pack (if applicable)
  // - Relevant operation contracts (light - definitions and slots)
  // =========================================================================
  const interpreterParts: string[] = [];

  // System rules
  const systemRules = buildSystemRulesText(domain);
  interpreterParts.push(systemRules);

  // Groovy concepts (always included)
  interpreterParts.push('## Groovy Concepts');
  interpreterParts.push('');
  interpreterParts.push(conceptPackContent);
  interpreterParts.push('');

  // Domain pack
  if (plan.includedPacks.domainPack?.included && domain !== 'multi') {
    const domainText = getCompactLingo(domain as Domain, 15);
    if (domainText) {
      interpreterParts.push('## Domain Terminology');
      interpreterParts.push('');
      interpreterParts.push(domainText);
      interpreterParts.push('');
    }
  }

  // Operation contracts (light version for interpreter)
  if (plan.selectedContracts.length > 0) {
    interpreterParts.push('## Operation Contracts');
    interpreterParts.push('');
    interpreterParts.push(
      'The following operation contracts define the semantic slots for this request:'
    );
    interpreterParts.push('');

    for (const contract of plan.selectedContracts) {
      const contractPrompt = getOperationContractAsPrompt(contract.contractId);
      if (contractPrompt) {
        interpreterParts.push(contractPrompt);
        interpreterParts.push('');
      }
    }
  }

  const interpreterContextText = interpreterParts.join('\n');

  // =========================================================================
  // PLANNER CONTEXT
  // - Tool semantics pack (critical rules)
  // - Operation contracts (full with examples)
  // - Toolset bundle
  // - Concepts core (short) for alignment
  // =========================================================================
  const plannerParts: string[] = [];

  // System rules (brief)
  plannerParts.push('## Planning Rules');
  plannerParts.push('');
  plannerParts.push('When creating the action plan:');
  plannerParts.push('1. Use only the tools provided in the toolset below');
  plannerParts.push('2. Follow tool usage rules carefully');
  plannerParts.push('3. Chain operations with explicit dependencies');
  plannerParts.push('4. Mark high-risk operations for approval');
  plannerParts.push('');

  // Tool semantics (important rules for planner)
  if (plan.includedPacks.toolSemanticsPack.included) {
    const toolSemanticsText = getToolSemanticsPack({
      includeLevel: 'important',
      includeRationales: false,
      includeRiskRules: true,
      includeSideEffectRules: true,
    });
    plannerParts.push(toolSemanticsText);
    plannerParts.push('');
  }

  // Operation contracts (full with examples for planner)
  if (plan.selectedContracts.length > 0) {
    plannerParts.push('## Operation Contracts (Reference)');
    plannerParts.push('');

    for (const contract of plan.selectedContracts) {
      const contractPrompt = getOperationContractAsPrompt(contract.contractId);
      if (contractPrompt) {
        plannerParts.push(contractPrompt);
        plannerParts.push('');
      }
    }
  }

  // Toolset bundle
  if (toolBundle) {
    plannerParts.push('## Available Tools');
    plannerParts.push('');
    plannerParts.push(toolBundle.promptText);
    plannerParts.push('');
  }

  // Brief concept alignment (short version)
  plannerParts.push('## Concept Reminder');
  plannerParts.push('');
  plannerParts.push('- **Task**: Single action, live entity');
  plannerParts.push('- **Workflow**: Multi-stage process, items flow through');
  plannerParts.push('- **Playbook**: Automation template, generates tasks/workflows when triggered');
  plannerParts.push('');

  const plannerContextText = plannerParts.join('\n');

  return {
    interpreterContextText,
    plannerContextText,
    interpreterTokenEstimate: estimateTokens(interpreterContextText),
    plannerTokenEstimate: estimateTokens(plannerContextText),
  };
}

// ============================================================================
// Calculate Assembly Stats
// ============================================================================

function calculateAssemblyStats(
  plan: InjectionPlanV1,
  startTime: number
): AssemblyStats {
  const perSection = {
    groovyConceptsCore: plan.includedPacks.groovyConceptsCore.tokenEstimate || 0,
    extendedConceptPacks: plan.includedPacks.extendedConceptPacks.reduce(
      (sum, p) => sum + (p.tokenEstimate || 0),
      0
    ),
    toolSemanticsPack: plan.includedPacks.toolSemanticsPack.tokenEstimate || 0,
    domainPack: plan.includedPacks.domainPack?.tokenEstimate || 0,
    operationContracts: plan.selectedContracts.length * 150, // ~150 tokens per contract
    toolsetBundle: plan.includedPacks.toolsetBundle?.tokenEstimate || 0,
    systemRules: 50, // Small fixed overhead
  };

  const total = Object.values(perSection).reduce((sum, v) => sum + v, 0);

  return {
    tokenEstimateTotal: total,
    perSectionEstimates: perSection,
    assemblyDurationMs: Date.now() - startTime,
  };
}

// ============================================================================
// Export Utilities
// ============================================================================

/**
 * Create a minimal injection plan for testing/preview without full routing
 */
export function createMinimalInjectionPlan(
  runId: string,
  domain: string = 'multi',
  contractType: string = 'task_intent'
): InjectionPlanV1 {
  return assembleInjectionPlanAndBundle({
    runId,
    contextPack: {
      context_id: runId,
      created_at: new Date().toISOString(),
      raw_input: '',
      domain: domain as Domain,
      actor: { user_id: 'test', role: 'user', permissions: [] },
      scope: {},
      recent_activities: [],
      team: [],
      active_campaigns: [],
      user_preferences: {},
      domain_context: {},
    },
    routingResult: {
      primary: {
        contractType,
        domain,
        confidence: 0.8,
        reasons: ['test'],
      },
      candidates: [{ contractType, score: 0.8, reasons: ['test'] }],
    },
    includeToolSemantics: true,
  }).injectionPlan;
}

/**
 * Get injection plan summary for logging/debugging
 */
export function getInjectionPlanDebugSummary(plan: InjectionPlanV1): string {
  const lines: string[] = [];
  lines.push(`InjectionPlan v1 (run: ${plan.runId})`);
  lines.push(`Created: ${plan.createdAt}`);
  lines.push('');
  lines.push(`Routing: ${plan.routingInfo.domain} (confidence: ${plan.routingInfo.confidence.toFixed(2)})`);
  lines.push(`Candidates: ${plan.routingInfo.routerCandidates.map((c) => c.contractKey).join(', ')}`);
  lines.push('');
  lines.push(`Selected Contracts (${plan.selectedContracts.length}):`);
  for (const c of plan.selectedContracts) {
    lines.push(`  - ${c.contractId} v${c.version} [${c.reason}]`);
  }
  lines.push('');
  lines.push('Included Packs:');
  lines.push(`  - groovy_concepts_core: ${plan.includedPacks.groovyConceptsCore.included}`);
  lines.push(
    `  - extended: ${plan.includedPacks.extendedConceptPacks.map((p) => p.packId).join(', ') || 'none'}`
  );
  lines.push(`  - tool_semantics: ${plan.includedPacks.toolSemanticsPack.included}`);
  lines.push(`  - domain: ${plan.includedPacks.domainPack?.domain || 'none'}`);
  lines.push(`  - toolset: ${plan.includedPacks.toolsetBundle?.toolsetId || 'none'}`);
  lines.push('');
  lines.push(`Tokens: ${plan.assemblyStats.tokenEstimateTotal} total`);
  lines.push(`  - Interpreter: ${plan.contextBlocks.interpreterTokenEstimate}`);
  lines.push(`  - Planner: ${plan.contextBlocks.plannerTokenEstimate}`);
  lines.push('');
  lines.push(`Selection Trace (${plan.debug.selectionTrace.length} entries):`);
  for (const entry of plan.debug.selectionTrace.slice(0, 10)) {
    lines.push(`  ${entry.order}. ${entry.item} [${entry.reason}]`);
  }
  if (plan.debug.selectionTrace.length > 10) {
    lines.push(`  ... and ${plan.debug.selectionTrace.length - 10} more`);
  }

  return lines.join('\n');
}
