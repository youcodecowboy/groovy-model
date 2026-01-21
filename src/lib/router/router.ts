/**
 * Contract Router
 *
 * Implements a cheap-first routing ladder:
 * 1. Pattern detection + heuristic scoring (cheap)
 * 2. Optional: Embedding similarity boost (medium cost)
 * 3. Optional: LLM fallback for ambiguous cases (expensive)
 */

import type { ContextPack } from '../contracts/context-pack';
import { CONTRACT_TYPES, detectContractType, type ContractType } from '../contracts/contractTypes';
import { detectDomain, type Domain } from '../contracts/domainPacks';
import { CONTRACT_SPECS } from '../contracts/contractSpecs';
import type { RoutingResult, RoutingCandidate, RoutingOptions, RoutingReason } from './types';
import { ROUTING_THRESHOLDS, SCORING_WEIGHTS } from './routingConfig';
import {
  computeCandidateScore,
  isAmbiguous,
  sortCandidates,
  filterViableCandidates,
} from './scoring';
import { getEmbeddingProvider, getLlmFallbackProvider } from './providers';

/**
 * Main routing function - implements cheap-first ladder
 */
export async function routeContract(
  contextPack: ContextPack,
  options: RoutingOptions = {}
): Promise<RoutingResult> {
  const startTime = Date.now();
  const stagesUsed: ('pattern' | 'scoring' | 'embedding' | 'llm')[] = [];

  const input = contextPack.raw_input;
  const {
    skipLlmFallback = false,
    skipEmbeddings = true, // Default to skip since stub
    confidenceThreshold = ROUTING_THRESHOLDS.minConfidence,
    ambiguityThreshold = ROUTING_THRESHOLDS.ambiguityThreshold,
    maxCandidates = 5,
    forceDomain,
  } = options;

  // ============================================
  // Stage 1: Pattern Detection (Cheap)
  // ============================================
  stagesUsed.push('pattern');

  // Detect domain
  const domain: Domain = forceDomain || detectDomain(input);

  // Get initial candidate from pattern detection
  const detectedType = detectContractType(input);

  // Generate candidate list from all contract types
  const allTypes = Object.values(CONTRACT_TYPES);
  let candidates: RoutingCandidate[] = [];

  // ============================================
  // Stage 2: Lightweight Scoring (Cheap)
  // ============================================
  stagesUsed.push('scoring');

  for (const contractType of allTypes) {
    // Pattern detection gives a base score
    const patternScore = contractType === detectedType ? 1.0 : 0.0;

    // Compute full score using lightweight signals
    const candidate = computeCandidateScore(input, contractType, domain, patternScore);

    if (candidate.score > 0) {
      candidates.push(candidate);
    }
  }

  // Filter and sort candidates
  candidates = filterViableCandidates(candidates);
  candidates = sortCandidates(candidates);

  // Limit candidates
  candidates = candidates.slice(0, maxCandidates);

  // ============================================
  // Stage 3: Embedding Boost (Optional, Medium Cost)
  // ============================================
  if (!skipEmbeddings) {
    const embeddingProvider = getEmbeddingProvider();
    if (embeddingProvider.isAvailable()) {
      stagesUsed.push('embedding');
      candidates = await boostWithEmbeddings(input, candidates, embeddingProvider);
      candidates = sortCandidates(candidates);
    }
  }

  // ============================================
  // Determine Primary and Check Ambiguity
  // ============================================
  let primary = candidates[0];
  let ambiguous = false;
  let fallbackNeeded = false;
  let llmFallbackUsed = false;

  // Check for ambiguity
  if (candidates.length >= 2) {
    ambiguous = isAmbiguous(candidates[0], candidates[1]);
  }

  // Check if confidence is too low
  if (!primary || primary.confidence < confidenceThreshold) {
    fallbackNeeded = true;
  }

  // ============================================
  // Stage 4: LLM Fallback (Optional, Expensive)
  // ============================================
  if ((fallbackNeeded || ambiguous) && !skipLlmFallback) {
    const llmProvider = getLlmFallbackProvider();
    if (llmProvider.isAvailable()) {
      stagesUsed.push('llm');
      try {
        const llmResult = await llmProvider.route(input, candidates, domain);
        llmFallbackUsed = true;

        // Update primary with LLM result
        primary = {
          contractType: llmResult.contractType,
          domain: llmResult.domain,
          score: llmResult.confidence,
          confidence: llmResult.confidence,
          reasons: [
            {
              source: 'llm',
              description: llmResult.reasoning,
              weight: 1.0,
            },
          ],
        };

        // Clear ambiguity since LLM decided
        ambiguous = false;
        fallbackNeeded = false;
      } catch (error) {
        console.warn('LLM fallback failed:', error);
        // Keep fallbackNeeded = true
      }
    }
  }

  // ============================================
  // Build Final Result
  // ============================================

  // Ensure we have a primary (fallback to task_intent if nothing matched)
  if (!primary) {
    primary = {
      contractType: CONTRACT_TYPES.TASK_INTENT,
      domain,
      score: 0.1,
      confidence: 0.1,
      reasons: [
        {
          source: 'pattern',
          description: 'Fallback to task_intent - no confident match',
          weight: 0.1,
        },
      ],
    };
    fallbackNeeded = true;
  }

  return {
    primary: {
      contractType: primary.contractType,
      domain: primary.domain,
      confidence: primary.confidence,
      reasons: primary.reasons,
    },
    candidates,
    ambiguous,
    fallbackNeeded,
    llmFallbackUsed,
    meta: {
      durationMs: Date.now() - startTime,
      stagesUsed,
      inputLength: input.length,
    },
  };
}

/**
 * Boost candidate scores using embedding similarity
 */
async function boostWithEmbeddings(
  input: string,
  candidates: RoutingCandidate[],
  embeddingProvider: { similarity: (a: string, b: string) => Promise<number> }
): Promise<RoutingCandidate[]> {
  const boosted: RoutingCandidate[] = [];

  for (const candidate of candidates) {
    const spec = CONTRACT_SPECS[candidate.contractType];
    if (!spec) {
      boosted.push(candidate);
      continue;
    }

    try {
      // Compare input to contract purpose
      const similarity = await embeddingProvider.similarity(input, spec.purpose);
      const boost = similarity * SCORING_WEIGHTS.embeddingSimilarity;

      boosted.push({
        ...candidate,
        score: Math.min(candidate.score + boost, 1),
        confidence: Math.min(candidate.confidence + boost * 0.5, 1),
        reasons: [
          ...candidate.reasons,
          {
            source: 'embedding',
            description: `Embedding similarity to purpose: ${similarity.toFixed(2)}`,
            weight: boost,
          },
        ],
      });
    } catch {
      boosted.push(candidate);
    }
  }

  return boosted;
}

/**
 * Simplified routing for quick checks (pattern + scoring only)
 */
export function routeContractSync(input: string, domain?: Domain): RoutingCandidate | null {
  const detectedDomain = domain || detectDomain(input);
  const detectedType = detectContractType(input);

  if (!detectedType) {
    return null;
  }

  return computeCandidateScore(input, detectedType, detectedDomain, 1.0);
}

/**
 * Check if input needs full routing (vs quick sync routing)
 */
export function needsFullRouting(input: string): boolean {
  const quickResult = routeContractSync(input);

  if (!quickResult) return true;
  if (quickResult.confidence < ROUTING_THRESHOLDS.minConfidence) return true;
  if (quickResult.reasons.length < 2) return true;

  return false;
}
