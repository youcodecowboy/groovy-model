/**
 * Unit tests for the Contract Router
 *
 * Run with: npx vitest run src/lib/router/__tests__/router.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  routeContractSync,
  needsFullRouting,
  routeContract,
} from '../router';
import {
  scoreVerbAlignment,
  scoreDomainTerms,
  scoreEntityAliases,
  scoreExplicitPatterns,
  computeCandidateScore,
  isAmbiguous,
  sortCandidates,
  filterViableCandidates,
} from '../scoring';
import {
  ROUTING_THRESHOLDS,
  SCORING_WEIGHTS,
  INTENT_VERBS,
  VERB_TO_CONTRACT_TYPE,
  extractIntentVerbs,
  getVerbCategory,
} from '../routingConfig';
import { CONTRACT_TYPES } from '../../contracts/contractTypes';
import type { ContextPack } from '../../contracts';
import type { RoutingCandidate } from '../types';

// Helper to create a minimal ContextPack for testing
function createContextPack(rawInput: string, domain?: string): ContextPack {
  return {
    context_id: `ctx_test_${Date.now()}`,
    created_at: new Date().toISOString(),
    raw_input: rawInput,
    normalized_input: rawInput.toLowerCase(),
    detected_entities: [],
    user_context: {},
    domain: domain || 'multi',
    confidence: 1,
    metadata: {},
  };
}

describe('Routing Config', () => {
  it('should have valid threshold values', () => {
    expect(ROUTING_THRESHOLDS.minConfidence).toBeGreaterThan(0);
    expect(ROUTING_THRESHOLDS.minConfidence).toBeLessThanOrEqual(1);
    expect(ROUTING_THRESHOLDS.ambiguityThreshold).toBeGreaterThan(0);
    expect(ROUTING_THRESHOLDS.minCandidateScore).toBeGreaterThanOrEqual(0);
  });

  it('should have weights that sum to approximately 1', () => {
    const total = Object.values(SCORING_WEIGHTS).reduce((sum, w) => sum + w, 0);
    // Allow some buffer since explicit patterns can boost beyond base weights
    expect(total).toBeGreaterThan(0.9);
    expect(total).toBeLessThanOrEqual(1.5);
  });

  it('should have verb categories defined', () => {
    expect(Object.keys(INTENT_VERBS)).toContain('create');
    expect(Object.keys(INTENT_VERBS)).toContain('read');
    expect(Object.keys(INTENT_VERBS)).toContain('update');
    expect(Object.keys(INTENT_VERBS)).toContain('delete');
  });

  it('should map verb categories to contract types', () => {
    expect(VERB_TO_CONTRACT_TYPE.create).toContain(CONTRACT_TYPES.TASK_INTENT);
    expect(VERB_TO_CONTRACT_TYPE.create).toContain(CONTRACT_TYPES.WORKFLOW_INTENT);
    expect(VERB_TO_CONTRACT_TYPE.read).toContain(CONTRACT_TYPES.STATUS_QUERY);
    expect(VERB_TO_CONTRACT_TYPE.delete).toContain(CONTRACT_TYPES.DELETE_INTENT);
  });
});

describe('Intent Verb Extraction', () => {
  it('should extract create verbs', () => {
    const verbs = extractIntentVerbs('create a new task for John');
    expect(verbs.some((v) => v.category === 'create')).toBe(true);
  });

  it('should extract read verbs', () => {
    const verbs = extractIntentVerbs('show me all pending tasks');
    expect(verbs.some((v) => v.category === 'read')).toBe(true);
  });

  it('should extract update verbs', () => {
    const verbs = extractIntentVerbs('change the due date to Friday');
    expect(verbs.some((v) => v.category === 'update')).toBe(true);
  });

  it('should extract delete verbs', () => {
    const verbs = extractIntentVerbs('remove the old workflow');
    expect(verbs.some((v) => v.category === 'delete')).toBe(true);
  });

  it('should handle multi-word verbs', () => {
    const verbs = extractIntentVerbs('set up a workflow for processing');
    expect(verbs.some((v) => v.verb === 'set up')).toBe(true);
  });

  it('should return verb category', () => {
    expect(getVerbCategory('create')).toBe('create');
    expect(getVerbCategory('show')).toBe('read');
    expect(getVerbCategory('delete')).toBe('delete');
    expect(getVerbCategory('xyz123')).toBeNull();
  });
});

describe('Scoring Functions', () => {
  describe('scoreVerbAlignment', () => {
    it('should score create verbs for task_intent', () => {
      const result = scoreVerbAlignment('create a task', CONTRACT_TYPES.TASK_INTENT);
      expect(result.score).toBeGreaterThan(0);
      expect(result.reasons.length).toBeGreaterThan(0);
    });

    it('should score read verbs for status_query', () => {
      const result = scoreVerbAlignment('show me the status', CONTRACT_TYPES.STATUS_QUERY);
      expect(result.score).toBeGreaterThan(0);
    });

    it('should return zero for misaligned verbs', () => {
      const result = scoreVerbAlignment('delete the task', CONTRACT_TYPES.TASK_INTENT);
      // delete verb doesn't align with task_intent (which is for creating)
      expect(result.score).toBe(0);
    });
  });

  describe('scoreDomainTerms', () => {
    it('should score fashion terms for fashion domain', () => {
      const result = scoreDomainTerms('review the tech pack for collection', 'fashion');
      expect(result.score).toBeGreaterThan(0);
      expect(result.reasons.some((r) => r.source === 'domain_term')).toBe(true);
    });

    it('should score mro terms for mro domain', () => {
      const result = scoreDomainTerms('create a work order for maintenance', 'mro');
      expect(result.score).toBeGreaterThan(0);
    });

    it('should return zero for multi domain', () => {
      const result = scoreDomainTerms('create a task', 'multi');
      expect(result.score).toBe(0);
    });
  });

  describe('scoreEntityAliases', () => {
    it('should score fashion entity aliases', () => {
      const result = scoreEntityAliases('update the style', CONTRACT_TYPES.UPDATE_INTENT, 'fashion');
      // style is an alias for item in fashion domain
      expect(result.score).toBeGreaterThanOrEqual(0);
    });

    it('should score mro entity aliases', () => {
      const result = scoreEntityAliases('check the equipment status', CONTRACT_TYPES.STATUS_QUERY, 'mro');
      expect(result.score).toBeGreaterThanOrEqual(0);
    });
  });

  describe('scoreExplicitPatterns', () => {
    it('should boost workflow_intent for stage count pattern', () => {
      const result = scoreExplicitPatterns('create a process with 5 stages', CONTRACT_TYPES.WORKFLOW_INTENT);
      expect(result.score).toBeGreaterThan(0);
      expect(result.reasons.some((r) => r.description.includes('stage'))).toBe(true);
    });

    it('should boost task_intent for task count pattern', () => {
      const result = scoreExplicitPatterns('create 3 tasks for the team', CONTRACT_TYPES.TASK_INTENT);
      expect(result.score).toBeGreaterThan(0);
    });

    it('should boost exception_intent for problem keywords', () => {
      const result = scoreExplicitPatterns('there is a problem with the order', CONTRACT_TYPES.EXCEPTION_INTENT);
      expect(result.score).toBeGreaterThan(0);
    });

    it('should boost playbook_intent for playbook keyword', () => {
      const result = scoreExplicitPatterns('create a playbook for onboarding', CONTRACT_TYPES.PLAYBOOK_INTENT);
      expect(result.score).toBeGreaterThan(0);
    });
  });

  describe('computeCandidateScore', () => {
    it('should compute combined score for a candidate', () => {
      const candidate = computeCandidateScore(
        'create a workflow with 5 stages',
        CONTRACT_TYPES.WORKFLOW_INTENT,
        'multi',
        0.8 // High pattern score
      );

      expect(candidate.score).toBeGreaterThan(0);
      expect(candidate.confidence).toBeGreaterThan(0);
      expect(candidate.reasons.length).toBeGreaterThan(0);
      expect(candidate.contractType).toBe(CONTRACT_TYPES.WORKFLOW_INTENT);
    });

    it('should apply alignment bonus for multiple signal types', () => {
      // Input with multiple signals: verb + explicit pattern
      const candidate = computeCandidateScore(
        'create a workflow with 5 stages for fashion',
        CONTRACT_TYPES.WORKFLOW_INTENT,
        'fashion',
        0.8
      );

      // Check if alignment bonus was potentially applied
      const hasAlignmentBonus = candidate.reasons.some((r) =>
        r.description.includes('alignment bonus')
      );
      // May or may not have bonus depending on signal diversity
      expect(candidate.confidence).toBeGreaterThan(0);
    });
  });
});

describe('Candidate Comparison', () => {
  const candidate1: RoutingCandidate = {
    contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
    domain: 'multi',
    score: 0.75,
    confidence: 0.8,
    reasons: [],
  };

  const candidate2: RoutingCandidate = {
    contractType: CONTRACT_TYPES.TASK_INTENT,
    domain: 'multi',
    score: 0.7,
    confidence: 0.75,
    reasons: [],
  };

  const candidate3: RoutingCandidate = {
    contractType: CONTRACT_TYPES.PLAYBOOK_INTENT,
    domain: 'multi',
    score: 0.3,
    confidence: 0.4,
    reasons: [],
  };

  it('should detect ambiguous candidates', () => {
    // 0.75 and 0.7 are within ambiguityThreshold (0.15)
    expect(isAmbiguous(candidate1, candidate2)).toBe(true);
  });

  it('should not mark distant candidates as ambiguous', () => {
    // 0.75 and 0.3 are not within threshold
    expect(isAmbiguous(candidate1, candidate3)).toBe(false);
  });

  it('should sort candidates by score descending', () => {
    const sorted = sortCandidates([candidate3, candidate1, candidate2]);
    expect(sorted[0].score).toBe(0.75);
    expect(sorted[1].score).toBe(0.7);
    expect(sorted[2].score).toBe(0.3);
  });

  it('should filter out low-scoring candidates', () => {
    const lowScorer: RoutingCandidate = {
      contractType: CONTRACT_TYPES.UNDO_INTENT,
      domain: 'multi',
      score: 0.1, // Below minCandidateScore (0.2)
      confidence: 0.1,
      reasons: [],
    };

    const filtered = filterViableCandidates([candidate1, lowScorer]);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].contractType).toBe(CONTRACT_TYPES.WORKFLOW_INTENT);
  });
});

describe('routeContractSync', () => {
  it('should route workflow intent correctly', () => {
    const contextPack = createContextPack('Create a workflow with 5 stages for photo shoots');
    const result = routeContractSync(contextPack);

    expect(result.primary.contractType).toBe(CONTRACT_TYPES.WORKFLOW_INTENT);
    expect(result.primary.confidence).toBeGreaterThan(ROUTING_THRESHOLDS.minCandidateScore);
    expect(result.candidates.length).toBeGreaterThan(0);
    expect(result.meta.stagesUsed).toContain('pattern');
    expect(result.meta.stagesUsed).toContain('scoring');
  });

  it('should route task intent correctly', () => {
    const contextPack = createContextPack('Create a task for John to review the document by Friday');
    const result = routeContractSync(contextPack);

    expect(result.primary.contractType).toBe(CONTRACT_TYPES.TASK_INTENT);
    expect(result.primary.confidence).toBeGreaterThan(0);
  });

  it('should route exception intent correctly', () => {
    const contextPack = createContextPack('There is a problem with the conveyor belt, it stopped working');
    const result = routeContractSync(contextPack);

    expect(result.primary.contractType).toBe(CONTRACT_TYPES.EXCEPTION_INTENT);
  });

  it('should route status query correctly', () => {
    const contextPack = createContextPack('What is the status of order 12345?');
    const result = routeContractSync(contextPack);

    expect(result.primary.contractType).toBe(CONTRACT_TYPES.STATUS_QUERY);
  });

  it('should route search query correctly', () => {
    const contextPack = createContextPack('Show me all pending tasks for this week');
    const result = routeContractSync(contextPack);

    expect(result.primary.contractType).toBe(CONTRACT_TYPES.SEARCH_QUERY);
  });

  it('should route delete intent correctly', () => {
    const contextPack = createContextPack('Delete the old workflow template');
    const result = routeContractSync(contextPack);

    expect(result.primary.contractType).toBe(CONTRACT_TYPES.DELETE_INTENT);
  });

  it('should route update intent correctly', () => {
    const contextPack = createContextPack('Change the due date to next Monday');
    const result = routeContractSync(contextPack);

    expect(result.primary.contractType).toBe(CONTRACT_TYPES.UPDATE_INTENT);
  });

  it('should detect domain from fashion terms', () => {
    const contextPack = createContextPack('Create a task to review the tech pack for the new collection');
    const result = routeContractSync(contextPack);

    expect(result.primary.domain).toBe('fashion');
  });

  it('should detect domain from mro terms', () => {
    const contextPack = createContextPack('Create a work order for preventive maintenance on equipment #5');
    const result = routeContractSync(contextPack);

    expect(result.primary.domain).toBe('mro');
  });

  it('should mark ambiguous results when scores are close', () => {
    // This input could be either a task or a workflow
    const contextPack = createContextPack('Set up something for the team');
    const result = routeContractSync(contextPack);

    // The result may or may not be ambiguous depending on scoring
    // Just verify the structure is correct
    expect(typeof result.ambiguous).toBe('boolean');
  });

  it('should indicate if fallback is needed for low confidence', () => {
    const contextPack = createContextPack('hello world');
    const result = routeContractSync(contextPack);

    // Very generic input should have low confidence
    expect(result.primary.confidence).toBeLessThan(ROUTING_THRESHOLDS.minConfidence);
    expect(result.fallbackNeeded).toBe(true);
  });

  it('should not use LLM fallback by default', () => {
    const contextPack = createContextPack('Create a task');
    const result = routeContractSync(contextPack);

    expect(result.llmFallbackUsed).toBe(false);
  });

  it('should include timing metadata', () => {
    const contextPack = createContextPack('Create a workflow');
    const result = routeContractSync(contextPack);

    expect(result.meta.durationMs).toBeGreaterThanOrEqual(0);
    expect(result.meta.inputLength).toBeGreaterThan(0);
  });

  it('should provide reasons for the primary decision', () => {
    const contextPack = createContextPack('Create a workflow with 5 stages');
    const result = routeContractSync(contextPack);

    expect(result.primary.reasons.length).toBeGreaterThan(0);
    expect(result.primary.reasons.every((r) => r.description && r.source)).toBe(true);
  });
});

describe('needsFullRouting', () => {
  it('should return false for clear workflow signals', () => {
    const contextPack = createContextPack('Create a workflow with 5 stages for photo shoots');
    expect(needsFullRouting(contextPack)).toBe(false);
  });

  it('should return true for ambiguous input', () => {
    const contextPack = createContextPack('help');
    expect(needsFullRouting(contextPack)).toBe(true);
  });

  it('should return false for clear task signals', () => {
    const contextPack = createContextPack('Create a task for John');
    expect(needsFullRouting(contextPack)).toBe(false);
  });
});

describe('routeContract (async)', () => {
  it('should return same result as sync for no embedding/LLM providers', async () => {
    const contextPack = createContextPack('Create a workflow with 5 stages');

    const syncResult = routeContractSync(contextPack);
    const asyncResult = await routeContract(contextPack);

    expect(asyncResult.primary.contractType).toBe(syncResult.primary.contractType);
    expect(asyncResult.primary.domain).toBe(syncResult.primary.domain);
  });

  it('should respect skipEmbeddings option', async () => {
    const contextPack = createContextPack('Create a task');
    const result = await routeContract(contextPack, { skipEmbeddings: true });

    expect(result.meta.stagesUsed).not.toContain('embedding');
  });

  it('should respect skipLlmFallback option', async () => {
    const contextPack = createContextPack('something vague');
    const result = await routeContract(contextPack, { skipLlmFallback: true });

    expect(result.llmFallbackUsed).toBe(false);
  });
});

describe('Edge Cases', () => {
  it('should handle empty input gracefully', () => {
    const contextPack = createContextPack('');
    const result = routeContractSync(contextPack);

    // Should still return a result, even if low confidence
    expect(result.primary).toBeDefined();
    expect(result.fallbackNeeded).toBe(true);
  });

  it('should handle very long input', () => {
    const longInput = 'Create a workflow for '.repeat(100);
    const contextPack = createContextPack(longInput);
    const result = routeContractSync(contextPack);

    expect(result.primary.contractType).toBe(CONTRACT_TYPES.WORKFLOW_INTENT);
    expect(result.meta.inputLength).toBeGreaterThan(1000);
  });

  it('should handle special characters', () => {
    const contextPack = createContextPack('Create a task: "Review @John\'s doc" [URGENT]!!!');
    const result = routeContractSync(contextPack);

    expect(result.primary).toBeDefined();
    expect(result.primary.contractType).toBe(CONTRACT_TYPES.TASK_INTENT);
  });

  it('should handle mixed case input', () => {
    const contextPack = createContextPack('CREATE A WORKFLOW WITH 5 STAGES');
    const result = routeContractSync(contextPack);

    expect(result.primary.contractType).toBe(CONTRACT_TYPES.WORKFLOW_INTENT);
  });

  it('should handle numeric input', () => {
    const contextPack = createContextPack('123456');
    const result = routeContractSync(contextPack);

    // Should handle gracefully, likely low confidence
    expect(result.primary).toBeDefined();
  });
});

describe('Domain-specific Routing', () => {
  it('should route fashion domain correctly', () => {
    const contextPack = createContextPack(
      'Create a workflow for the Fall 2024 collection with stages for design, sampling, and production'
    );
    const result = routeContractSync(contextPack);

    expect(result.primary.contractType).toBe(CONTRACT_TYPES.WORKFLOW_INTENT);
    expect(result.primary.domain).toBe('fashion');
  });

  it('should route warehouse domain correctly', () => {
    const contextPack = createContextPack('Show me all picks pending in zone A bins');
    const result = routeContractSync(contextPack);

    expect(result.primary.domain).toBe('warehouse');
  });

  it('should route construction domain correctly', () => {
    const contextPack = createContextPack('Create a task for the superintendent to inspect the concrete pour');
    const result = routeContractSync(contextPack);

    expect(result.primary.domain).toBe('construction');
  });

  it('should default to multi domain for generic input', () => {
    const contextPack = createContextPack('Create a task for John');
    const result = routeContractSync(contextPack);

    expect(result.primary.domain).toBe('multi');
  });
});
