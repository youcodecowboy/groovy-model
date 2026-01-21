/**
 * Lightweight Scoring Functions
 *
 * These functions compute scores for routing candidates without using LLMs.
 * They are designed to be fast and cheap to run.
 */

import type { ContractType } from '../contracts/contractTypes';
import type { Domain } from '../contracts/domainPacks';
import { DOMAIN_PACKS } from '../contracts/domainPacks';
import type { RoutingCandidate, RoutingReason } from './types';
import {
  SCORING_WEIGHTS,
  EXPLICIT_PATTERNS,
  VERB_TO_CONTRACT_TYPE,
  extractIntentVerbs,
  ROUTING_THRESHOLDS,
} from './routingConfig';

/**
 * Score a candidate based on intent verb alignment
 */
export function scoreVerbAlignment(
  input: string,
  contractType: ContractType
): { score: number; reasons: RoutingReason[] } {
  const verbs = extractIntentVerbs(input);
  const reasons: RoutingReason[] = [];
  let score = 0;

  for (const { verb, category } of verbs) {
    const alignedTypes = VERB_TO_CONTRACT_TYPE[category] || [];
    if (alignedTypes.includes(contractType)) {
      const contribution = SCORING_WEIGHTS.verbAlignment / Math.max(verbs.length, 1);
      score += contribution;
      reasons.push({
        source: 'verb',
        description: `Verb "${verb}" (${category}) aligns with ${contractType}`,
        weight: contribution,
      });
    }
  }

  return { score: Math.min(score, SCORING_WEIGHTS.verbAlignment), reasons };
}

/**
 * Score a candidate based on domain term matches
 */
export function scoreDomainTerms(
  input: string,
  domain: Domain
): { score: number; reasons: RoutingReason[] } {
  const pack = DOMAIN_PACKS[domain];
  if (!pack || Object.keys(pack.lingo).length === 0) {
    return { score: 0, reasons: [] };
  }

  const normalizedInput = input.toLowerCase();
  const reasons: RoutingReason[] = [];
  let matchCount = 0;
  const totalTerms = Object.keys(pack.lingo).length;

  for (const term of Object.keys(pack.lingo)) {
    const searchTerm = term.replace(/_/g, ' ');
    if (normalizedInput.includes(searchTerm)) {
      matchCount++;
      reasons.push({
        source: 'domain_term',
        description: `Domain term "${searchTerm}" found (${domain})`,
        weight: SCORING_WEIGHTS.domainTermMatch / totalTerms,
      });
    }
  }

  // Also check detection keywords
  for (const keyword of pack.detectionKeywords) {
    if (normalizedInput.includes(keyword) && !reasons.some((r) => r.description.includes(keyword))) {
      matchCount++;
      reasons.push({
        source: 'domain_term',
        description: `Domain keyword "${keyword}" found (${domain})`,
        weight: SCORING_WEIGHTS.domainTermMatch / pack.detectionKeywords.length,
      });
    }
  }

  const score = Math.min(
    (matchCount / Math.max(totalTerms, 1)) * SCORING_WEIGHTS.domainTermMatch,
    SCORING_WEIGHTS.domainTermMatch
  );

  return { score, reasons };
}

/**
 * Score a candidate based on entity alias matches
 */
export function scoreEntityAliases(
  input: string,
  contractType: ContractType,
  domain: Domain
): { score: number; reasons: RoutingReason[] } {
  const pack = DOMAIN_PACKS[domain];
  if (!pack) {
    return { score: 0, reasons: [] };
  }

  const normalizedInput = input.toLowerCase();
  const reasons: RoutingReason[] = [];
  let score = 0;

  // Map contract types to entity types they work with
  const contractToEntity: Record<string, string[]> = {
    task_intent: ['task'],
    workflow_intent: ['workflow'],
    playbook_intent: ['workflow', 'task'], // Playbooks define workflow templates
    exception_intent: ['task', 'asset'], // Exceptions often affect tasks or assets
    status_query: ['task', 'workflow', 'project', 'item', 'asset'],
    search_query: ['task', 'workflow', 'project', 'item', 'asset'],
    update_intent: ['task', 'workflow', 'item'],
    delete_intent: ['task', 'workflow', 'item'],
    reassign_intent: ['task'],
  };

  const relevantEntities = contractToEntity[contractType] || [];

  for (const entityType of relevantEntities) {
    const aliases = pack.entityAliases[entityType] || [];
    for (const alias of aliases) {
      if (normalizedInput.includes(alias)) {
        const contribution = SCORING_WEIGHTS.entityAliasMatch / relevantEntities.length;
        score += contribution;
        reasons.push({
          source: 'entity_alias',
          description: `Entity alias "${alias}" → ${entityType} supports ${contractType}`,
          weight: contribution,
        });
        break; // Only count one alias per entity type
      }
    }
  }

  return { score: Math.min(score, SCORING_WEIGHTS.entityAliasMatch), reasons };
}

/**
 * Score a candidate based on explicit patterns (high confidence signals)
 */
export function scoreExplicitPatterns(
  input: string,
  contractType: ContractType
): { score: number; reasons: RoutingReason[] } {
  const reasons: RoutingReason[] = [];
  let score = 0;

  for (const { pattern, contractType: patternType, boost, reason } of EXPLICIT_PATTERNS) {
    if (patternType === contractType && pattern.test(input)) {
      score += boost;
      reasons.push({
        source: 'explicit_count',
        description: reason,
        weight: boost,
      });
    }
  }

  return { score: Math.min(score, SCORING_WEIGHTS.explicitCount * 3), reasons }; // Allow up to 3x explicit weight
}

/**
 * Compute overall score for a candidate
 */
export function computeCandidateScore(
  input: string,
  contractType: ContractType,
  domain: Domain,
  patternScore: number
): RoutingCandidate {
  const reasons: RoutingReason[] = [];

  // Start with pattern detection score
  let totalScore = patternScore * SCORING_WEIGHTS.patternMatch;
  if (patternScore > 0) {
    reasons.push({
      source: 'pattern',
      description: `Pattern detection score: ${patternScore.toFixed(2)}`,
      weight: patternScore * SCORING_WEIGHTS.patternMatch,
    });
  }

  // Add verb alignment score
  const verbResult = scoreVerbAlignment(input, contractType);
  totalScore += verbResult.score;
  reasons.push(...verbResult.reasons);

  // Add domain term score
  const domainResult = scoreDomainTerms(input, domain);
  totalScore += domainResult.score;
  reasons.push(...domainResult.reasons);

  // Add entity alias score
  const aliasResult = scoreEntityAliases(input, contractType, domain);
  totalScore += aliasResult.score;
  reasons.push(...aliasResult.reasons);

  // Add explicit pattern score (can boost significantly)
  const explicitResult = scoreExplicitPatterns(input, contractType);
  totalScore += explicitResult.score;
  reasons.push(...explicitResult.reasons);

  // Apply alignment bonus if multiple signals agree
  const signalTypes = new Set(reasons.map((r) => r.source));
  if (signalTypes.size >= 3) {
    totalScore += ROUTING_THRESHOLDS.alignmentBonus;
    reasons.push({
      source: 'pattern',
      description: 'Multiple signal alignment bonus',
      weight: ROUTING_THRESHOLDS.alignmentBonus,
    });
  }

  // Normalize score to 0-1 range (cap at 1)
  const normalizedScore = Math.min(totalScore, 1);

  // Confidence is based on score and number of supporting signals
  const confidence = calculateConfidence(normalizedScore, reasons.length, signalTypes.size);

  return {
    contractType,
    domain,
    score: normalizedScore,
    confidence,
    reasons,
  };
}

/**
 * Calculate confidence level based on score and signal diversity
 */
function calculateConfidence(score: number, reasonCount: number, signalTypeCount: number): number {
  // Base confidence from score
  let confidence = score;

  // Boost confidence if multiple different signal types support the decision
  if (signalTypeCount >= 3) {
    confidence = Math.min(confidence + 0.1, 1);
  } else if (signalTypeCount >= 2) {
    confidence = Math.min(confidence + 0.05, 1);
  }

  // Reduce confidence if very few reasons
  if (reasonCount < 2) {
    confidence *= 0.8;
  }

  return confidence;
}

/**
 * Check if two candidates are ambiguous (too close in score)
 */
export function isAmbiguous(candidate1: RoutingCandidate, candidate2: RoutingCandidate): boolean {
  return Math.abs(candidate1.score - candidate2.score) < ROUTING_THRESHOLDS.ambiguityThreshold;
}

/**
 * Sort candidates by score descending
 */
export function sortCandidates(candidates: RoutingCandidate[]): RoutingCandidate[] {
  return [...candidates].sort((a, b) => b.score - a.score);
}

/**
 * Filter candidates below minimum score threshold
 */
export function filterViableCandidates(candidates: RoutingCandidate[]): RoutingCandidate[] {
  return candidates.filter((c) => c.score >= ROUTING_THRESHOLDS.minCandidateScore);
}
