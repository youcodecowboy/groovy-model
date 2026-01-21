/**
 * Resolver Engine
 *
 * Core logic for resolving entity references to explicit IDs.
 * Deterministic-first: uses heuristics where possible, LLM only for fuzzy matching.
 */

import type {
  ResolverInput,
  ResolverOutput,
  ResolverRule,
  ResolverRulePattern,
  ResolvedRef,
  ResolutionCandidate,
  ToolCallRecord,
  BlockingQuestion,
  RankingTrace,
  CandidateScores,
  RankingConfig,
  RankingWeights,
  PatternMatchResult,
  RuleMatchResult,
  ContractDraftForResolver,
  ResolverContext,
  ResolverFixtures,
  ResolutionStatus,
} from './types';

// ===== Main Resolver Function =====

/**
 * Resolve all entity references in contract drafts
 */
export async function resolveReferences(
  input: ResolverInput,
  toolExecutor?: ToolExecutor
): Promise<ResolverOutput> {
  const startTime = Date.now();
  const resolvedRefs: ResolvedRef[] = [];
  const rulesMatched = new Set<string>();
  let totalToolCalls = 0;
  const blockingQuestions: BlockingQuestion[] = [];

  // Use mock executor if no real executor provided
  const executor = toolExecutor || createMockToolExecutor(input.fixtures);

  // Process each draft
  const updatedDrafts = [...input.contractDrafts];

  for (let draftIndex = 0; draftIndex < input.contractDrafts.length; draftIndex++) {
    const draft = input.contractDrafts[draftIndex];

    // Find slots that need resolution
    const slotsNeedingResolution = findSlotsNeedingResolution(draft);

    for (const slotInfo of slotsNeedingResolution) {
      const { slotName, originalValue, referenceText } = slotInfo;

      // Match rules for this slot
      const matchedRules = matchRulesForSlot(
        input.rules,
        slotName,
        referenceText || String(originalValue),
        draft.conceptClassification?.chosenConcept || draft.contractType,
        input.context.domain
      );

      if (matchedRules.length === 0) {
        // No rules matched - mark as unchanged
        resolvedRefs.push({
          draft_index: draftIndex,
          slot_name: slotName,
          original_ref: originalValue,
          status: 'unchanged',
          confidence: 0,
          tool_calls_made: [],
        });
        continue;
      }

      // Use the highest priority matching rule
      const bestMatch = matchedRules[0];
      rulesMatched.add(bestMatch.rule.rule_id);

      // Execute retrieval plan
      const { candidates, toolCalls } = await executeRetrievalPlan(
        bestMatch.rule,
        input.context,
        referenceText || String(originalValue),
        executor
      );
      totalToolCalls += toolCalls.length;

      // Rank candidates
      const rankedCandidates = rankCandidates(
        candidates,
        bestMatch.rule.ranking,
        input.context,
        referenceText || String(originalValue)
      );

      // Apply thresholds and decide
      const resolution = applyThresholdsAndDecide(
        rankedCandidates,
        bestMatch.rule.thresholds,
        bestMatch.rule.disambiguation,
        slotName,
        draftIndex
      );

      // Record the resolution
      const resolvedRef: ResolvedRef = {
        draft_index: draftIndex,
        slot_name: slotName,
        original_ref: originalValue,
        status: resolution.status,
        resolved_id: resolution.resolved_id,
        resolved_entity: resolution.resolved_entity,
        candidates: rankedCandidates.slice(0, 5),
        tool_calls_made: toolCalls,
        confidence: resolution.confidence,
        rule_used: bestMatch.rule.rule_id,
        ranking_trace: rankedCandidates.map((c) => ({
          candidate_id: c.id,
          scores: c.scores || { recency: 0, usage: 0, tagMatch: 0, nameMatch: 0, contextMatch: 0, total: c.score },
          total_score: c.score,
        })),
      };

      if (resolution.blocking_question) {
        resolvedRef.blocking_question = resolution.blocking_question;
        blockingQuestions.push(resolution.blocking_question);
      }

      resolvedRefs.push(resolvedRef);

      // Update the draft if resolved
      if (resolution.status === 'resolved' && resolution.resolved_id) {
        updatedDrafts[draftIndex] = updateDraftWithResolvedRef(
          updatedDrafts[draftIndex],
          slotName,
          resolution.resolved_id,
          resolution.resolved_entity
        );
      }
    }
  }

  const totalDurationMs = Date.now() - startTime;
  const allResolved = resolvedRefs.every(
    (r) => r.status === 'resolved' || r.status === 'unchanged'
  );

  return {
    resolved_refs: resolvedRefs,
    updated_drafts: updatedDrafts,
    rules_matched: Array.from(rulesMatched),
    total_tool_calls: totalToolCalls,
    total_duration_ms: totalDurationMs,
    all_resolved: allResolved,
    blocking_questions: blockingQuestions,
  };
}

// ===== Slot Detection =====

interface SlotNeedingResolution {
  slotName: string;
  originalValue: unknown;
  referenceText?: string;
}

/**
 * Find slots in a draft that need resolution
 */
function findSlotsNeedingResolution(
  draft: ContractDraftForResolver
): SlotNeedingResolution[] {
  const slots: SlotNeedingResolution[] = [];
  const seenSlotNames = new Set<string>();

  // Check entities for unresolved references first
  for (const entity of draft.entities || []) {
    if (entity.needs_resolution || (!entity.id && entity.reference_text)) {
      const slotName = entity.type ? `${entity.type}_ref` : 'entity_ref';
      if (!seenSlotNames.has(slotName)) {
        seenSlotNames.add(slotName);
        slots.push({
          slotName,
          originalValue: entity,
          referenceText: entity.reference_text || entity.name,
        });
      }
    }
  }

  // Check slot values for reference patterns (skip if already seen from entities)
  for (const [slotName, value] of Object.entries(draft.slotValues || {})) {
    if (!seenSlotNames.has(slotName) && isReferenceValue(slotName, value)) {
      seenSlotNames.add(slotName);
      slots.push({
        slotName,
        originalValue: value,
        referenceText: extractReferenceText(value),
      });
    }
  }

  return slots;
}

/**
 * Check if a slot value looks like a reference that needs resolution
 */
function isReferenceValue(slotName: string, value: unknown): boolean {
  // Reference slot names
  const refSlotPatterns = ['_ref', 'target_', 'workflow_id', 'playbook_id', 'task_id', 'user_id'];
  const isRefSlot = refSlotPatterns.some((p) => slotName.includes(p));

  if (!isRefSlot) return false;

  // Check if value is a reference object
  if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>;
    // Has reference_text but no resolved id
    if (obj.reference_text && !obj.resolved_id) return true;
    // Has lookup_ref marker
    if (obj.lookup_ref) return true;
  }

  // Check if value is a fuzzy string reference
  if (typeof value === 'string') {
    const fuzzyPatterns = [
      /always use/i,
      /last time/i,
      /same as/i,
      /usual/i,
      /standard/i,
      /the one/i,
      /that workflow/i,
      /that playbook/i,
    ];
    return fuzzyPatterns.some((p) => p.test(value));
  }

  return false;
}

/**
 * Extract reference text from a slot value
 */
function extractReferenceText(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>;
    return (obj.reference_text || obj.name || obj.lookup_ref) as string | undefined;
  }
  return undefined;
}

// ===== Pattern Matching =====

/**
 * Match rules for a specific slot and reference text
 */
function matchRulesForSlot(
  rules: ResolverRule[],
  slotName: string,
  referenceText: string,
  concept: string,
  domain?: string
): RuleMatchResult[] {
  const matches: RuleMatchResult[] = [];

  for (const rule of rules) {
    if (!rule.is_active) continue;

    // Check domain match
    if (rule.domain && domain && rule.domain !== domain) continue;

    // Check if rule applies to this slot or concept
    const slotMatch = rule.applies_to_slots.some((s) => slotName.includes(s) || s.includes(slotName));
    const conceptMatch = rule.applies_to_concepts.includes(concept) ||
      rule.applies_to_concepts.includes(concept.replace('_intent', ''));

    if (!slotMatch && !conceptMatch) continue;

    // Match patterns
    const patternMatches = matchPatterns(rule.patterns, referenceText);

    if (patternMatches.length > 0) {
      const totalScore = patternMatches.reduce((sum, m) => sum + m.score, 0) / patternMatches.length;

      // Check minimum score threshold
      if (rule.thresholds.min_pattern_score && totalScore < rule.thresholds.min_pattern_score) {
        continue;
      }

      matches.push({
        rule,
        total_score: totalScore * rule.priority,
        matched_patterns: patternMatches.map((m) => ({ ...m, rule })),
        applicable_slots: rule.applies_to_slots.filter((s) => slotName.includes(s)),
      });
    }
  }

  // Sort by total score (highest first)
  return matches.sort((a, b) => b.total_score - a.total_score);
}

/**
 * Match patterns against reference text
 */
function matchPatterns(
  patterns: ResolverRulePattern[],
  text: string
): Array<{ pattern: ResolverRulePattern; matched_text: string; score: number; extracted_values?: Record<string, string> }> {
  const matches: Array<{ pattern: ResolverRulePattern; matched_text: string; score: number; extracted_values?: Record<string, string> }> = [];
  const normalizedText = text.toLowerCase();

  for (const pattern of patterns) {
    switch (pattern.type) {
      case 'phrase': {
        if (normalizedText.includes(pattern.value.toLowerCase())) {
          matches.push({
            pattern,
            matched_text: pattern.value,
            score: pattern.weight,
          });
        }
        break;
      }

      case 'keyword': {
        const keywords = pattern.value.toLowerCase().split(/\s+/);
        const matchedKeywords = keywords.filter((k) => normalizedText.includes(k));
        if (matchedKeywords.length > 0) {
          const matchRatio = matchedKeywords.length / keywords.length;
          matches.push({
            pattern,
            matched_text: matchedKeywords.join(' '),
            score: pattern.weight * matchRatio,
          });
        }
        break;
      }

      case 'regex': {
        try {
          const regex = new RegExp(pattern.value, 'i');
          const match = text.match(regex);
          if (match) {
            const extractedValues: Record<string, string> = {};
            // Extract capture groups
            if (match.length > 1) {
              for (let i = 1; i < match.length; i++) {
                extractedValues[`group_${i}`] = match[i];
              }
            }
            matches.push({
              pattern,
              matched_text: match[0],
              score: pattern.weight,
              extracted_values: Object.keys(extractedValues).length > 0 ? extractedValues : undefined,
            });
          }
        } catch {
          // Invalid regex, skip
        }
        break;
      }
    }
  }

  return matches;
}

// ===== Tool Execution =====

export type ToolExecutor = (
  toolName: string,
  args: Record<string, unknown>
) => Promise<{ result: unknown; duration_ms: number }>;

/**
 * Execute retrieval plan and gather candidates
 */
async function executeRetrievalPlan(
  rule: ResolverRule,
  context: ResolverContext,
  referenceText: string,
  executor: ToolExecutor
): Promise<{ candidates: ResolutionCandidate[]; toolCalls: ToolCallRecord[] }> {
  const candidates: ResolutionCandidate[] = [];
  const toolCalls: ToolCallRecord[] = [];

  // Sort steps by order
  const sortedSteps = [...rule.retrieval_plan].sort((a, b) => a.order - b.order);

  for (const step of sortedSteps) {
    // Check condition (simple implementation)
    if (step.condition && !evaluateCondition(step.condition, context)) {
      continue;
    }

    // Substitute template variables
    const args = substituteTemplateVars(step.args_template, context, referenceText);

    // Execute tool
    const callRecord: ToolCallRecord = {
      tool_name: step.tool_name,
      args,
    };

    try {
      const { result, duration_ms } = await executor(step.tool_name, args);
      callRecord.result = result;
      callRecord.duration_ms = duration_ms;

      // Extract candidates from result
      const extracted = extractCandidatesFromResult(result, step.max_results);
      callRecord.result_count = extracted.length;

      for (const candidate of extracted) {
        // Avoid duplicates
        if (!candidates.find((c) => c.id === candidate.id)) {
          candidates.push(candidate);
        }
      }
    } catch (error) {
      callRecord.error = error instanceof Error ? error.message : String(error);
    }

    toolCalls.push(callRecord);
  }

  return { candidates, toolCalls };
}

/**
 * Evaluate a simple condition string
 */
function evaluateCondition(condition: string, context: ResolverContext): boolean {
  // Simple condition evaluation
  if (condition === 'workflow_resolved') {
    // Check if workflow is in recent entities
    return context.recent_entities?.some((e) => e.type === 'workflow') ?? false;
  }
  // Add more conditions as needed
  return true;
}

/**
 * Substitute template variables in args
 */
function substituteTemplateVars(
  template: Record<string, unknown>,
  context: ResolverContext,
  referenceText: string
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(template)) {
    if (typeof value === 'string') {
      let substituted = value;
      substituted = substituted.replace('{{domain}}', context.domain || '');
      substituted = substituted.replace('{{user_id}}', context.user_id || '');
      substituted = substituted.replace('{{team_id}}', context.team_id || '');
      substituted = substituted.replace('{{org_id}}', context.org_id || '');
      substituted = substituted.replace('{{extracted_name}}', extractNameFromText(referenceText));
      substituted = substituted.replace('{{extracted_code}}', extractCodeFromText(referenceText));
      substituted = substituted.replace('{{context_keywords}}', (context.extracted_keywords || []).join(' '));

      // Only include if not empty after substitution
      if (substituted && !substituted.includes('{{')) {
        result[key] = substituted;
      }
    } else if (Array.isArray(value)) {
      // Handle arrays (like status filters)
      result[key] = value;
    } else if (typeof value === 'number') {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Extract a name from reference text
 */
function extractNameFromText(text: string): string {
  // Remove common reference phrases
  const cleaned = text
    .replace(/the\s+workflow\s+(for|called|named)/gi, '')
    .replace(/the\s+playbook\s+(for|called|named)/gi, '')
    .replace(/(we\s+)?always\s+use/gi, '')
    .replace(/last\s+time/gi, '')
    .replace(/same\s+as/gi, '')
    .replace(/standard/gi, '')
    .replace(/usual/gi, '')
    .trim();

  return cleaned || text;
}

/**
 * Extract a code (QR, barcode, SKU) from text
 */
function extractCodeFromText(text: string): string {
  // Try to match common code patterns
  const patterns = [
    /[A-Z]{2,}-\d{4}-\d{3}/,  // SAMPLE-2024-001
    /SKU[:\s]*([A-Z0-9]+)/i,   // SKU: ABC123
    /\b[A-Z0-9]{8,}\b/,        // Generic alphanumeric code
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      return match[1] || match[0];
    }
  }

  return text;
}

/**
 * Extract candidates from tool result
 */
function extractCandidatesFromResult(
  result: unknown,
  maxResults: number
): ResolutionCandidate[] {
  const candidates: ResolutionCandidate[] = [];

  if (!result || typeof result !== 'object') return candidates;

  const obj = result as Record<string, unknown>;

  // Handle found boolean (for item lookup by code) - check this FIRST
  // This takes priority over the single item check below
  if (obj.found === true && obj.item) {
    const item = obj.item as Record<string, unknown>;
    candidates.push({
      id: item.id as string,
      name: (item.name || item.code || item.id) as string,
      score: 1.0,
      why: 'code_match',
      entity: item,
    });
    return candidates;
  }

  // Handle results array
  const results = (obj.results || obj.workflows || obj.playbooks || obj.tasks || obj.users || []) as Array<Record<string, unknown>>;

  // Handle single item (like workflow lookup by ID)
  if (obj.workflow || obj.playbook || obj.task || obj.item) {
    const item = (obj.workflow || obj.playbook || obj.task || obj.item) as Record<string, unknown>;
    if (item.id) {
      candidates.push({
        id: item.id as string,
        name: (item.name || item.title || item.id) as string,
        score: item.usage_score ? (item.usage_score as number) / 100 : 0.5,
        why: 'direct_lookup',
        entity: item,
      });
    }
    return candidates;
  }

  // Process results array
  for (const item of results.slice(0, maxResults)) {
    if (item.id) {
      candidates.push({
        id: item.id as string,
        name: (item.name || item.title || item.id) as string,
        score: item.usage_score ? (item.usage_score as number) / 100 : 0.5,
        why: 'search_result',
        entity: item,
      });
    }
  }

  return candidates;
}

// ===== Candidate Ranking =====

/**
 * Rank candidates using configured weights
 */
function rankCandidates(
  candidates: ResolutionCandidate[],
  ranking: RankingConfig,
  context: ResolverContext,
  referenceText: string
): ResolutionCandidate[] {
  if (ranking.method === 'llm') {
    // LLM ranking not implemented in deterministic mode
    // Fall back to heuristic
  }

  const weights = ranking.weights;
  const now = Date.now();

  return candidates
    .map((candidate) => {
      const entity = candidate.entity || {};

      // For direct lookups (code_match, direct_lookup), preserve the original high score
      // These are exact matches that shouldn't be penalized by heuristic scoring
      if (candidate.why === 'code_match' || candidate.why === 'direct_lookup') {
        const scores: CandidateScores = {
          recency: 1,
          usage: 1,
          tagMatch: 1,
          nameMatch: 1,
          contextMatch: 1,
          total: candidate.score,
        };
        return {
          ...candidate,
          scores,
          why: candidate.why === 'code_match' ? 'exact code match' : 'direct lookup',
        };
      }

      // Calculate individual scores
      const recencyScore = calculateRecencyScore(entity, now);
      const usageScore = calculateUsageScore(entity);
      const tagMatchScore = calculateTagMatchScore(entity, context);
      const nameMatchScore = calculateNameMatchScore(entity, referenceText);
      const contextMatchScore = calculateContextMatchScore(entity, context);

      // Weighted total
      const totalScore =
        recencyScore * weights.recency +
        usageScore * weights.usage +
        tagMatchScore * weights.tagMatch +
        nameMatchScore * weights.nameMatch +
        contextMatchScore * weights.contextMatch;

      const scores: CandidateScores = {
        recency: recencyScore,
        usage: usageScore,
        tagMatch: tagMatchScore,
        nameMatch: nameMatchScore,
        contextMatch: contextMatchScore,
        total: totalScore,
      };

      return {
        ...candidate,
        score: totalScore,
        scores,
        why: generateWhyExplanation(scores, weights),
      };
    })
    .sort((a, b) => b.score - a.score);
}

function calculateRecencyScore(entity: Record<string, unknown>, now: number): number {
  const lastUsed = entity.last_used_at || entity.updated_at || entity.last_modified_at;
  if (!lastUsed || typeof lastUsed !== 'string') return 0;

  const lastTime = new Date(lastUsed).getTime();
  const daysSince = (now - lastTime) / (1000 * 60 * 60 * 24);

  // Decay function: full score if within 1 day, 0 after 30 days
  return Math.max(0, 1 - daysSince / 30);
}

function calculateUsageScore(entity: Record<string, unknown>): number {
  const usageScore = entity.usage_score;
  if (typeof usageScore === 'number') return usageScore / 100;

  const usageCount = entity.usage_count || entity.run_count;
  if (typeof usageCount === 'number') {
    // Normalize: assume 100 uses is "full" usage
    return Math.min(1, usageCount / 100);
  }

  return 0;
}

function calculateTagMatchScore(entity: Record<string, unknown>, context: ResolverContext): number {
  const tags = entity.tags;
  if (!Array.isArray(tags)) return 0;

  // Match against domain and keywords
  const contextTerms = [
    context.domain,
    ...(context.extracted_keywords || []),
  ].filter(Boolean).map((t) => (t as string).toLowerCase());

  if (contextTerms.length === 0) return 0;

  const matchCount = tags.filter((tag) =>
    contextTerms.some((term) => tag.toLowerCase().includes(term) || term.includes(tag.toLowerCase()))
  ).length;

  return Math.min(1, matchCount / Math.max(1, contextTerms.length));
}

function calculateNameMatchScore(entity: Record<string, unknown>, referenceText: string): number {
  const name = (entity.name || entity.title) as string | undefined;
  if (!name) return 0;

  const normalizedName = name.toLowerCase();
  const normalizedRef = referenceText.toLowerCase();

  // Exact match
  if (normalizedName === normalizedRef) return 1;

  // Contains match
  if (normalizedName.includes(normalizedRef) || normalizedRef.includes(normalizedName)) {
    return 0.8;
  }

  // Word overlap
  const nameWords = normalizedName.split(/\s+/);
  const refWords = normalizedRef.split(/\s+/);
  const overlap = nameWords.filter((w) => refWords.includes(w)).length;

  return Math.min(1, overlap / Math.max(nameWords.length, refWords.length));
}

function calculateContextMatchScore(entity: Record<string, unknown>, context: ResolverContext): number {
  // Check if entity was recently accessed
  if (context.recent_entities) {
    const recentMatch = context.recent_entities.find((e) => e.id === entity.id);
    if (recentMatch) return 1;
  }

  // Check domain match
  if (entity.domain && context.domain) {
    if (entity.domain === context.domain) return 0.5;
  }

  return 0;
}

function generateWhyExplanation(scores: CandidateScores, weights: RankingWeights): string {
  const factors: string[] = [];

  if (scores.usage > 0.5 && weights.usage > 0) factors.push('frequently used');
  if (scores.recency > 0.5 && weights.recency > 0) factors.push('recently used');
  if (scores.nameMatch > 0.5 && weights.nameMatch > 0) factors.push('name matches');
  if (scores.tagMatch > 0.5 && weights.tagMatch > 0) factors.push('tags match context');
  if (scores.contextMatch > 0.5 && weights.contextMatch > 0) factors.push('matches recent context');

  if (factors.length === 0) return 'default ranking';
  return factors.join(', ');
}

// ===== Threshold Decision =====

interface ResolutionDecision {
  status: ResolutionStatus;
  resolved_id?: string;
  resolved_entity?: Record<string, unknown>;
  confidence: number;
  blocking_question?: BlockingQuestion;
}

// Small epsilon for floating point threshold comparisons
const THRESHOLD_EPSILON = 0.001;

/**
 * Apply thresholds and decide on resolution
 */
function applyThresholdsAndDecide(
  candidates: ResolutionCandidate[],
  thresholds: { auto_resolve_min_confidence: number; ask_min_confidence: number },
  disambiguation: { ask_if_ambiguous: boolean; max_candidates: number; question_template: string; include_previews: boolean },
  slotName: string,
  draftIndex: number
): ResolutionDecision {
  if (candidates.length === 0) {
    return {
      status: 'missing',
      confidence: 0,
    };
  }

  const topCandidate = candidates[0];
  const secondCandidate = candidates[1];

  // Check for auto-resolve (use epsilon for floating point tolerance)
  if (topCandidate.score >= thresholds.auto_resolve_min_confidence - THRESHOLD_EPSILON) {
    // Check if there's a close second candidate (ambiguity check)
    if (secondCandidate && disambiguation.ask_if_ambiguous) {
      const scoreDiff = topCandidate.score - secondCandidate.score;
      if (scoreDiff < 0.1) {
        // Too close, ask for disambiguation
        return createAmbiguousDecision(
          candidates,
          disambiguation,
          slotName,
          draftIndex,
          topCandidate.score
        );
      }
    }

    // Auto-resolve
    return {
      status: 'resolved',
      resolved_id: topCandidate.id,
      resolved_entity: topCandidate.entity,
      confidence: topCandidate.score,
    };
  }

  // Check for ask threshold
  if (topCandidate.score >= thresholds.ask_min_confidence) {
    if (disambiguation.ask_if_ambiguous) {
      return createAmbiguousDecision(
        candidates,
        disambiguation,
        slotName,
        draftIndex,
        topCandidate.score
      );
    }
    // Resolve even if below auto threshold (no disambiguation configured)
    return {
      status: 'resolved',
      resolved_id: topCandidate.id,
      resolved_entity: topCandidate.entity,
      confidence: topCandidate.score,
    };
  }

  // Below ask threshold - missing
  return {
    status: 'missing',
    confidence: topCandidate.score,
  };
}

function createAmbiguousDecision(
  candidates: ResolutionCandidate[],
  disambiguation: { max_candidates: number; question_template: string; include_previews: boolean },
  slotName: string,
  draftIndex: number,
  confidence: number
): ResolutionDecision {
  const topCandidates = candidates.slice(0, disambiguation.max_candidates);

  const questionId = `q_${slotName}_${draftIndex}_${Date.now()}`;

  return {
    status: 'ambiguous',
    confidence,
    blocking_question: {
      question_id: questionId,
      question: disambiguation.question_template,
      candidates: topCandidates,
      slot_name: slotName,
      draft_index: draftIndex,
    },
  };
}

// ===== Draft Update =====

/**
 * Update a draft with a resolved reference
 */
function updateDraftWithResolvedRef(
  draft: ContractDraftForResolver,
  slotName: string,
  resolvedId: string,
  resolvedEntity?: Record<string, unknown>
): ContractDraftForResolver {
  const updated = { ...draft };

  // Update slot values
  if (updated.slotValues[slotName]) {
    const currentValue = updated.slotValues[slotName];
    if (typeof currentValue === 'object' && currentValue !== null) {
      updated.slotValues[slotName] = {
        ...(currentValue as Record<string, unknown>),
        resolved_id: resolvedId,
        resolved_entity: resolvedEntity,
      };
    } else {
      updated.slotValues[slotName] = {
        original_value: currentValue,
        resolved_id: resolvedId,
        resolved_entity: resolvedEntity,
      };
    }
  }

  // Update entities
  updated.entities = updated.entities.map((entity) => {
    const entitySlotName = entity.type ? `${entity.type}_ref` : 'entity_ref';
    if (entitySlotName === slotName || entity.reference_text) {
      return {
        ...entity,
        id: resolvedId,
        needs_resolution: false,
        resolved_entity: resolvedEntity,
      };
    }
    return entity;
  });

  return updated;
}

// ===== Mock Tool Executor =====

/**
 * Create a mock tool executor using fixture data
 */
export function createMockToolExecutor(fixtures?: ResolverFixtures): ToolExecutor {
  return async (toolName: string, args: Record<string, unknown>) => {
    const startTime = Date.now();

    // Default empty result
    let result: unknown = { results: [] };

    if (!fixtures) {
      return { result, duration_ms: Date.now() - startTime };
    }

    // Route to appropriate mock handler
    switch (toolName) {
      case 'groovy.workflow.search':
        result = mockWorkflowSearch(fixtures, args);
        break;
      case 'groovy.workflow.list_recent':
        result = mockWorkflowListRecent(fixtures, args);
        break;
      case 'groovy.workflow.get_by_id':
        result = mockWorkflowGetById(fixtures, args);
        break;
      case 'groovy.workflow.get_most_used':
        result = mockWorkflowGetMostUsed(fixtures, args);
        break;
      case 'groovy.playbook.search':
        result = mockPlaybookSearch(fixtures, args);
        break;
      case 'groovy.playbook.list_recent':
        result = mockPlaybookListRecent(fixtures, args);
        break;
      case 'groovy.playbook.get_by_id':
        result = mockPlaybookGetById(fixtures, args);
        break;
      case 'groovy.playbook.get_most_used':
        result = mockPlaybookGetMostUsed(fixtures, args);
        break;
      case 'groovy.user.search':
        result = mockUserSearch(fixtures, args);
        break;
      case 'groovy.team.search':
        result = mockTeamSearch(fixtures, args);
        break;
      case 'groovy.item.lookup_by_code':
        result = mockItemLookup(fixtures, args);
        break;
      case 'groovy.task.search':
        result = mockTaskSearch(fixtures, args);
        break;
      default:
        result = { results: [] };
    }

    return { result, duration_ms: Date.now() - startTime };
  };
}

// Mock implementations
function mockWorkflowSearch(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const query = (args.query as string || '').toLowerCase();
  const domain = args.domain as string | undefined;
  const limit = (args.limit as number) || 10;

  let workflows = fixtures.workflows || [];

  if (domain) {
    workflows = workflows.filter((w) => !w.domain || w.domain === domain);
  }

  if (query) {
    workflows = workflows.filter((w) =>
      w.name.toLowerCase().includes(query) ||
      w.description?.toLowerCase().includes(query) ||
      w.tags.some((t) => t.toLowerCase().includes(query))
    );
  }

  return {
    results: workflows.slice(0, limit).map((w) => ({
      id: w.id,
      name: w.name,
      description: w.description,
      tags: w.tags,
      domain: w.domain,
      updated_at: w.updated_at,
      usage_score: w.usage_score,
    })),
    total: workflows.length,
  };
}

function mockWorkflowListRecent(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const limit = (args.limit as number) || 5;
  const workflows = (fixtures.workflows || [])
    .filter((w) => w.last_used_at)
    .sort((a, b) => new Date(b.last_used_at!).getTime() - new Date(a.last_used_at!).getTime())
    .slice(0, limit);

  return {
    results: workflows.map((w) => ({
      id: w.id,
      name: w.name,
      last_used_at: w.last_used_at,
      last_modified_at: w.updated_at,
      usage_count: w.usage_count,
    })),
  };
}

function mockWorkflowGetById(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const workflowId = args.workflow_id as string;
  const workflow = (fixtures.workflows || []).find((w) => w.id === workflowId);

  if (!workflow) return { workflow: null };

  return { workflow };
}

function mockWorkflowGetMostUsed(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const domain = args.domain as string | undefined;
  const limit = (args.limit as number) || 5;

  let workflows = fixtures.workflows || [];

  if (domain) {
    workflows = workflows.filter((w) => !w.domain || w.domain === domain);
  }

  workflows = workflows
    .filter((w) => w.usage_count || w.usage_score)
    .sort((a, b) => (b.usage_score || 0) - (a.usage_score || 0))
    .slice(0, limit);

  return {
    results: workflows.map((w) => ({
      id: w.id,
      name: w.name,
      usage_count: w.usage_count,
      usage_score: w.usage_score,
      last_used_at: w.last_used_at,
      tags: w.tags,
      domain: w.domain,
    })),
  };
}

function mockPlaybookSearch(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const query = (args.query as string || '').toLowerCase();
  const limit = (args.limit as number) || 10;

  let playbooks = fixtures.playbooks || [];

  if (query) {
    playbooks = playbooks.filter((p) =>
      p.name.toLowerCase().includes(query) ||
      p.description?.toLowerCase().includes(query) ||
      p.tags.some((t) => t.toLowerCase().includes(query))
    );
  }

  return {
    results: playbooks.slice(0, limit).map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      tags: p.tags,
      trigger_type: p.trigger_type,
      usage_score: p.usage_score,
    })),
    total: playbooks.length,
  };
}

function mockPlaybookListRecent(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const limit = (args.limit as number) || 5;
  const playbooks = (fixtures.playbooks || [])
    .filter((p) => p.last_used_at)
    .sort((a, b) => new Date(b.last_used_at!).getTime() - new Date(a.last_used_at!).getTime())
    .slice(0, limit);

  return {
    results: playbooks.map((p) => ({
      id: p.id,
      name: p.name,
      last_used_at: p.last_used_at,
      run_count: p.run_count,
    })),
  };
}

function mockPlaybookGetById(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const playbookId = args.playbook_id as string;
  const playbook = (fixtures.playbooks || []).find((p) => p.id === playbookId);

  if (!playbook) return { playbook: null };

  return { playbook };
}

function mockPlaybookGetMostUsed(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const limit = (args.limit as number) || 5;

  const playbooks = (fixtures.playbooks || [])
    .filter((p) => p.run_count || p.usage_score)
    .sort((a, b) => (b.usage_score || 0) - (a.usage_score || 0))
    .slice(0, limit);

  return {
    results: playbooks.map((p) => ({
      id: p.id,
      name: p.name,
      run_count: p.run_count,
      usage_score: p.usage_score,
      success_rate: 0.95,
    })),
  };
}

function mockUserSearch(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const query = (args.query as string || '').toLowerCase();
  const limit = (args.limit as number) || 10;

  let users = fixtures.users || [];

  // Check aliases first
  if (fixtures.aliases?.users && query) {
    const aliasMatch = fixtures.aliases.users[query];
    if (aliasMatch) {
      const user = users.find((u) => u.id === aliasMatch);
      if (user) return { results: [user], total: 1 };
    }
  }

  if (query) {
    users = users.filter((u) =>
      u.name.toLowerCase().includes(query) ||
      u.email?.toLowerCase().includes(query)
    );
  }

  return {
    results: users.slice(0, limit),
    total: users.length,
  };
}

function mockTeamSearch(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const query = (args.query as string || '').toLowerCase();
  const limit = (args.limit as number) || 10;

  let teams = fixtures.teams || [];

  if (query) {
    teams = teams.filter((t) => t.name.toLowerCase().includes(query));
  }

  return {
    results: teams.slice(0, limit),
    total: teams.length,
  };
}

function mockItemLookup(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const code = args.code as string;
  const item = (fixtures.items || []).find((i) => i.code === code);

  if (!item) return { found: false };

  return { found: true, item };
}

function mockTaskSearch(fixtures: ResolverFixtures, args: Record<string, unknown>) {
  const query = (args.query as string || '').toLowerCase();
  const status = args.status as string[] | undefined;
  const limit = (args.limit as number) || 10;

  let tasks = fixtures.tasks || [];

  if (query) {
    tasks = tasks.filter((t) =>
      t.name.toLowerCase().includes(query) ||
      t.description?.toLowerCase().includes(query)
    );
  }

  if (status) {
    tasks = tasks.filter((t) => t.status && status.includes(t.status));
  }

  return {
    results: tasks.slice(0, limit),
    total: tasks.length,
  };
}
