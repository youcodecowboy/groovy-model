/**
 * Router Types
 *
 * Defines the data structures for contract routing decisions.
 */

import type { ContractType } from '../contracts/contractTypes';
import type { Domain } from '../contracts/domainPacks';

/**
 * A single routing candidate with scoring details
 */
export interface RoutingCandidate {
  contractType: ContractType;
  domain: Domain;
  score: number; // 0-1 normalized score
  confidence: number; // 0-1 confidence level
  reasons: RoutingReason[];
}

/**
 * Reason for why a candidate was scored/selected
 */
export interface RoutingReason {
  source: 'pattern' | 'verb' | 'domain_term' | 'entity_alias' | 'explicit_count' | 'embedding' | 'llm';
  description: string;
  weight: number; // How much this contributed to the score
}

/**
 * Final routing result
 */
export interface RoutingResult {
  /** The selected primary contract and domain */
  primary: {
    contractType: ContractType;
    domain: Domain;
    confidence: number;
    reasons: RoutingReason[];
  };

  /** All candidates considered (sorted by score descending) */
  candidates: RoutingCandidate[];

  /** True if top candidates are too close in score */
  ambiguous: boolean;

  /** True if LLM fallback is needed but wasn't available/used */
  fallbackNeeded: boolean;

  /** True if LLM fallback was actually used */
  llmFallbackUsed: boolean;

  /** Routing metadata */
  meta: {
    /** Total routing time in ms */
    durationMs: number;
    /** Which routing stages were used */
    stagesUsed: ('pattern' | 'scoring' | 'embedding' | 'llm')[];
    /** Input text length */
    inputLength: number;
  };
}

/**
 * Options for the routing function
 */
export interface RoutingOptions {
  /** Skip LLM fallback even if needed */
  skipLlmFallback?: boolean;

  /** Skip embedding comparison */
  skipEmbeddings?: boolean;

  /** Override confidence threshold for LLM fallback */
  confidenceThreshold?: number;

  /** Override ambiguity threshold (score difference) */
  ambiguityThreshold?: number;

  /** Maximum candidates to return */
  maxCandidates?: number;

  /** Force a specific domain (skip detection) */
  forceDomain?: Domain;
}

/**
 * Embedding provider interface (stub)
 */
export interface EmbeddingProvider {
  /** Check if embeddings are available */
  isAvailable(): boolean;

  /** Get embedding for text */
  embed(text: string): Promise<number[]>;

  /** Compare two texts via embeddings, returns similarity 0-1 */
  similarity(text1: string, text2: string): Promise<number>;
}

/**
 * LLM fallback provider interface
 */
export interface LlmFallbackProvider {
  /** Check if LLM fallback is available */
  isAvailable(): boolean;

  /** Route using LLM */
  route(
    input: string,
    candidates: RoutingCandidate[],
    domain: Domain
  ): Promise<{
    contractType: ContractType;
    domain: Domain;
    confidence: number;
    reasoning: string;
  }>;
}

/**
 * Scoring weights configuration
 */
export interface ScoringWeights {
  /** Weight for pattern matches from contractTypes detection */
  patternMatch: number;

  /** Weight for intent verb alignment */
  verbAlignment: number;

  /** Weight for domain term matches */
  domainTermMatch: number;

  /** Weight for entity alias matches */
  entityAliasMatch: number;

  /** Weight for explicit count patterns */
  explicitCount: number;

  /** Weight for embedding similarity (if available) */
  embeddingSimilarity: number;
}

/**
 * Intent verb categories for scoring
 */
export type IntentVerbCategory = 'create' | 'read' | 'update' | 'delete' | 'process' | 'sync';

/**
 * Checkpoint data for the route stage
 */
export interface RouteCheckpoint {
  stage: 'route';
  candidates: Array<{
    contractType: string;
    domain: string;
    score: number;
    reasons: string[];
  }>;
  primary: {
    contractType: string;
    domain: string;
    confidence: number;
  };
  ambiguous: boolean;
  fallbackNeeded: boolean;
  llmFallbackUsed: boolean;
  stagesUsed: string[];
  durationMs: number;
}
