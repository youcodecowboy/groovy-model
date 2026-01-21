/**
 * Context Assembler Module
 *
 * Centralizes all context/knowledge injection logic for agents.
 * Provides consistent, observable context bundles.
 *
 * STEP 3B: Now includes concept packs and operation contracts.
 */

import { getContractSpecAsPrompt } from '../contracts/registry';
import { getCompactLingo, DOMAIN_PACKS, type Domain } from '../contracts/domainPacks';
import { getToolSemanticsPack } from '../tools/toolSemanticsPack';
import type { ContractType } from '../contracts/contractTypes';
import type { ContextPack } from '../contracts/context-pack';
import type {
  ContextBundle,
  AssembleContextOptions,
  InjectionStats,
  RoutingInfo,
  IncludedSections,
  KnowledgeInjectedCheckpoint,
} from './types';

// STEP 3B: Import concept packs and operation contracts
import { getConceptPackContent, CONCEPT_PACKS_VERSION } from './concept-packs';
import {
  detectOperation,
  getOperationContractsAsPrompt,
  OPERATION_REGISTRY_VERSION,
} from '../contracts/v2/operation-registry';

/**
 * Default options for context assembly
 */
const DEFAULT_OPTIONS = {
  includeExamples: true,
  maxTokens: 4000,
  maxLingoTerms: 10,
  includeToolSemantics: false,
  toolSemanticsLevel: 'important' as const,
  // STEP 3B: Concept packs and operation contracts
  includeConceptPack: true, // Always include core concepts by default
  extendedConceptPacks: [] as ('task' | 'workflow' | 'playbook')[],
  includeOperationContracts: true, // Auto-detect and include relevant operation contracts
};

/**
 * Estimate token count from text (rough approximation: ~4 chars per token)
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

/**
 * Build system rules text
 * These are general guidelines injected into all agents
 */
function buildSystemRulesText(domain: Domain): string {
  const parts: string[] = [];

  parts.push('## System Rules');
  parts.push('');
  parts.push('When processing this request:');
  parts.push('1. Always output valid structured JSON');
  parts.push('2. Never hallucinate entity IDs - use placeholders if unknown');
  parts.push('3. List open_questions when required information is missing');
  parts.push('4. Follow the contract semantic slots defined below');
  parts.push('5. Make assumptions explicit with confidence levels');
  parts.push('');

  // Add domain-specific context if applicable
  if (domain !== 'multi') {
    const pack = DOMAIN_PACKS[domain];
    if (pack) {
      parts.push(`## Operating Context: ${pack.displayName}`);
      parts.push(pack.description);
      parts.push('');
    }
  }

  return parts.join('\n');
}

/**
 * Build contract spec text for injection
 */
function buildContractSpecText(
  contractType: ContractType,
  domain: Domain,
  includeExamples: boolean
): string {
  const prompt = getContractSpecAsPrompt({
    contractType,
    domain,
    includeExamples,
  });
  return prompt || '';
}

/**
 * Build domain pack text for injection
 */
function buildDomainPackText(domain: Domain, maxTerms: number): string {
  if (domain === 'multi') {
    return '';
  }
  return getCompactLingo(domain, maxTerms);
}

/**
 * Assemble a complete context bundle for injection
 *
 * @param options Assembly options including contextPack and routing info
 * @returns ContextBundle with all assembled sections and stats
 */
export function assembleContextBundle(options: AssembleContextOptions): ContextBundle {
  const startTime = Date.now();

  const {
    contextPack,
    routedContractType,
    routedDomain,
    routingConfidence,
    includeExamples = DEFAULT_OPTIONS.includeExamples,
    maxTokens = DEFAULT_OPTIONS.maxTokens,
    maxLingoTerms = DEFAULT_OPTIONS.maxLingoTerms,
    includeToolSemantics = DEFAULT_OPTIONS.includeToolSemantics,
    toolSemanticsLevel = DEFAULT_OPTIONS.toolSemanticsLevel,
    // STEP 3B: Concept packs and operation contracts
    includeConceptPack = DEFAULT_OPTIONS.includeConceptPack,
    extendedConceptPacks = DEFAULT_OPTIONS.extendedConceptPacks,
    includeOperationContracts = DEFAULT_OPTIONS.includeOperationContracts,
    operationContractIds,
  } = options;

  // Determine effective domain (priority: routedDomain > contextPack.domain > 'multi')
  const effectiveDomain: Domain = routedDomain || contextPack.domain || 'multi';

  // Build routing info if contract type is present
  const routing: RoutingInfo | null = routedContractType
    ? {
        contractType: routedContractType,
        domain: effectiveDomain,
        confidence: routingConfidence || 0,
      }
    : null;

  // Build individual sections
  const systemRulesText = buildSystemRulesText(effectiveDomain);
  const contractSpecText = routedContractType
    ? buildContractSpecText(routedContractType, effectiveDomain, includeExamples)
    : '';
  const domainPackText = buildDomainPackText(effectiveDomain, maxLingoTerms);

  // Build tool semantics text if requested (for Planner context)
  const toolSemanticsText = includeToolSemantics
    ? getToolSemanticsPack({
        includeLevel: toolSemanticsLevel,
        includeRationales: false,
        includeRiskRules: true,
        includeSideEffectRules: true,
      })
    : '';

  // STEP 3B: Build concept pack text
  let conceptPackText = '';
  let conceptPacksIncluded: string[] = [];
  if (includeConceptPack) {
    const conceptResult = getConceptPackContent({
      includeExtended: extendedConceptPacks,
      maxTokens: Math.floor(maxTokens * 0.3), // Reserve 30% budget for concepts
    });
    conceptPackText = conceptResult.content;
    conceptPacksIncluded = conceptResult.packsIncluded;
  }

  // STEP 3B: Build operation contracts text
  let operationContractsText = '';
  let operationContractsInjected: string[] = [];
  if (includeOperationContracts) {
    // Either use provided IDs or auto-detect from input
    let opIds = operationContractIds || [];
    if (opIds.length === 0 && contextPack.raw_input) {
      // Auto-detect operations from input text
      const detected = detectOperation(contextPack.raw_input);
      if (detected.operationId) {
        opIds = [detected.operationId];
        // Also include top alternative if confidence is low
        if (detected.confidence < 0.7 && detected.alternatives.length > 0) {
          opIds.push(detected.alternatives[0].operationId);
        }
      }
    }
    if (opIds.length > 0) {
      operationContractsText = getOperationContractsAsPrompt(opIds);
      operationContractsInjected = opIds;
    }
  }

  // Calculate token counts for each section
  const systemRulesTokens = estimateTokens(systemRulesText);
  const contractSpecTokens = estimateTokens(contractSpecText);
  const domainPackTokens = estimateTokens(domainPackText);
  const toolSemanticsTokens = estimateTokens(toolSemanticsText);
  const conceptPackTokens = estimateTokens(conceptPackText);
  const operationContractTokens = estimateTokens(operationContractsText);

  // Build combined text respecting token budget
  // Priority order: systemRules → conceptPack → operationContracts → contractSpec → toolSemantics → domainPack
  const combinedParts: string[] = [];
  let currentTokens = 0;

  // Always include system rules first (they're short)
  if (systemRulesText && currentTokens + systemRulesTokens <= maxTokens) {
    combinedParts.push(systemRulesText);
    currentTokens += systemRulesTokens;
  }

  // STEP 3B: Include concept pack (high priority for concept clarity)
  if (conceptPackText && currentTokens + conceptPackTokens <= maxTokens) {
    combinedParts.push(conceptPackText);
    currentTokens += conceptPackTokens;
  }

  // STEP 3B: Include operation contracts (after concepts)
  if (operationContractsText && currentTokens + operationContractTokens <= maxTokens) {
    combinedParts.push(operationContractsText);
    currentTokens += operationContractTokens;
  }

  // Include contract spec (most important for intent understanding)
  if (contractSpecText && currentTokens + contractSpecTokens <= maxTokens) {
    combinedParts.push(contractSpecText);
    currentTokens += contractSpecTokens;
  }

  // Include tool semantics (important for Planner)
  if (toolSemanticsText && currentTokens + toolSemanticsTokens <= maxTokens) {
    combinedParts.push(toolSemanticsText);
    currentTokens += toolSemanticsTokens;
  }

  // Include domain pack terminology
  if (domainPackText && currentTokens + domainPackTokens <= maxTokens) {
    combinedParts.push(domainPackText);
    currentTokens += domainPackTokens;
  }

  const combinedText = combinedParts.join('\n\n');

  // Build sections included record
  const sectionsIncluded: IncludedSections = {
    systemRules: combinedParts.includes(systemRulesText) && systemRulesText.length > 0,
    contractSpec: combinedParts.includes(contractSpecText) && contractSpecText.length > 0,
    domainPack: combinedParts.includes(domainPackText) && domainPackText.length > 0,
    examples: includeExamples && contractSpecText.includes('### Examples'),
    toolSemantics: combinedParts.includes(toolSemanticsText) && toolSemanticsText.length > 0,
    // STEP 3B
    conceptPack: combinedParts.includes(conceptPackText) && conceptPackText.length > 0,
    operationContracts: combinedParts.includes(operationContractsText) && operationContractsText.length > 0,
  };

  // Build injection stats
  const injectionStats: InjectionStats = {
    totalTokens: currentTokens,
    systemRulesTokens: sectionsIncluded.systemRules ? systemRulesTokens : 0,
    contractSpecTokens: sectionsIncluded.contractSpec ? contractSpecTokens : 0,
    domainPackTokens: sectionsIncluded.domainPack ? domainPackTokens : 0,
    toolSemanticsTokens: sectionsIncluded.toolSemantics ? toolSemanticsTokens : 0,
    // STEP 3B
    conceptPackTokens: sectionsIncluded.conceptPack ? conceptPackTokens : 0,
    operationContractTokens: sectionsIncluded.operationContracts ? operationContractTokens : 0,
    assemblyDurationMs: Date.now() - startTime,
  };

  return {
    routing,
    systemRulesText,
    contractSpecText,
    domainPackText,
    toolSemanticsText,
    // STEP 3B
    conceptPackText,
    operationContractsText,
    combinedText,
    injectionStats,
    sectionsIncluded,
    // STEP 3B
    operationContractsInjected,
    conceptPacksIncluded,
  };
}

/**
 * Create a checkpoint observability record from a context bundle
 *
 * @param bundle The assembled context bundle
 * @param domain The domain for the checkpoint
 * @returns KnowledgeInjectedCheckpoint for observability
 */
export function createKnowledgeInjectedCheckpoint(
  bundle: ContextBundle,
  domain: Domain
): KnowledgeInjectedCheckpoint {
  return {
    contractType: bundle.routing?.contractType || null,
    domain,
    confidence: bundle.routing?.confidence || 0,
    injectionStats: bundle.injectionStats,
    sectionsIncluded: bundle.sectionsIncluded,
    // STEP 3B
    operationContractsInjected: bundle.operationContractsInjected,
    conceptPacksIncluded: bundle.conceptPacksIncluded,
  };
}

/**
 * Get version info for contract provenance
 */
export function getContextVersionInfo(): {
  conceptPacksVersion: string;
  operationRegistryVersion: string;
} {
  return {
    conceptPacksVersion: CONCEPT_PACKS_VERSION,
    operationRegistryVersion: OPERATION_REGISTRY_VERSION,
  };
}
