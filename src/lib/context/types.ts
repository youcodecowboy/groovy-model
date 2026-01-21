/**
 * Context Bundle Types
 *
 * Defines the structure of assembled context for injection into agents.
 */

import type { ContractType } from '../contracts/contractTypes';
import type { Domain } from '../contracts/domainPacks';
import type { ContextPack } from '../contracts/context-pack';

/**
 * Statistics about what was injected
 */
export interface InjectionStats {
  /** Total estimated tokens injected */
  totalTokens: number;
  /** Tokens from contract spec */
  contractSpecTokens: number;
  /** Tokens from domain pack */
  domainPackTokens: number;
  /** Tokens from system rules */
  systemRulesTokens: number;
  /** Tokens from tool semantics pack */
  toolSemanticsTokens: number;
  /** Tokens from concept pack (STEP 3B) */
  conceptPackTokens: number;
  /** Tokens from operation contracts (STEP 3B) */
  operationContractTokens: number;
  /** Time to assemble in ms */
  assemblyDurationMs: number;
}

/**
 * Routing information passed through context
 */
export interface RoutingInfo {
  /** The routed contract type */
  contractType: ContractType;
  /** The detected/forced domain */
  domain: Domain;
  /** Confidence in the routing decision (0-1) */
  confidence: number;
  /** Whether the routing was ambiguous */
  ambiguous?: boolean;
  /** Whether LLM fallback was used */
  llmFallbackUsed?: boolean;
}

/**
 * Sections that were included in the context bundle
 */
export interface IncludedSections {
  /** Whether contract spec was included */
  contractSpec: boolean;
  /** Whether domain pack was included */
  domainPack: boolean;
  /** Whether system rules were included */
  systemRules: boolean;
  /** Whether examples were included */
  examples: boolean;
  /** Whether tool semantics pack was included */
  toolSemantics: boolean;
  /** Whether concept pack was included (STEP 3B) */
  conceptPack: boolean;
  /** Whether operation contracts were included (STEP 3B) */
  operationContracts: boolean;
}

/**
 * The assembled context bundle for injection
 */
export interface ContextBundle {
  /** Routing information */
  routing: RoutingInfo | null;

  /** Formatted system rules text for injection */
  systemRulesText: string;

  /** Formatted contract spec text for injection */
  contractSpecText: string;

  /** Formatted domain pack text for injection */
  domainPackText: string;

  /** Formatted tool semantics text for injection (Planner only) */
  toolSemanticsText: string;

  /** Formatted concept pack text for injection (STEP 3B) */
  conceptPackText: string;

  /** Formatted operation contracts text for injection (STEP 3B) */
  operationContractsText: string;

  /** Combined injection text (all sections in order) */
  combinedText: string;

  /** Statistics about the injection */
  injectionStats: InjectionStats;

  /** Which sections were included */
  sectionsIncluded: IncludedSections;

  /** STEP 3B: Operation contracts that were injected */
  operationContractsInjected: string[];

  /** STEP 3B: Concept packs that were included */
  conceptPacksIncluded: string[];
}

/**
 * Options for assembling context
 */
export interface AssembleContextOptions {
  /** The context pack to enrich */
  contextPack: ContextPack;

  /** Routed contract type (from router) */
  routedContractType?: ContractType;

  /** Routed domain (from router) */
  routedDomain?: Domain;

  /** Routing confidence (from router) */
  routingConfidence?: number;

  /** Include examples in contract spec */
  includeExamples?: boolean;

  /** Maximum tokens for injection (default 4000) */
  maxTokens?: number;

  /** Maximum number of domain lingo terms (default 10) */
  maxLingoTerms?: number;

  /** Include tool semantics pack (for Planner context) */
  includeToolSemantics?: boolean;

  /** Tool semantics level: 'critical' | 'important' | 'all' (default: 'important') */
  toolSemanticsLevel?: 'critical' | 'important' | 'all';

  /** STEP 3B: Include concept pack (always on for Interpreter, configurable for others) */
  includeConceptPack?: boolean;

  /** STEP 3B: Extended concept packs to include beyond core */
  extendedConceptPacks?: ('task' | 'workflow' | 'playbook')[];

  /** STEP 3B: Include operation contracts based on detected operations */
  includeOperationContracts?: boolean;

  /** STEP 3B: Specific operation contracts to include (auto-detected if not provided) */
  operationContractIds?: string[];
}

/**
 * Knowledge injection observability data for checkpoints
 */
export interface KnowledgeInjectedCheckpoint {
  /** The contract type that was injected */
  contractType: ContractType | null;
  /** The domain used */
  domain: Domain;
  /** Routing confidence */
  confidence: number;
  /** Injection statistics */
  injectionStats: InjectionStats;
  /** Sections included */
  sectionsIncluded: IncludedSections;
  /** STEP 3B: Operation contracts injected */
  operationContractsInjected?: string[];
  /** STEP 3B: Concept packs included */
  conceptPacksIncluded?: string[];
}
