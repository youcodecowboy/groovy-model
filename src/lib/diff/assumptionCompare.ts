/**
 * Assumption Comparison
 *
 * Compare assumptions between observed and gold contract drafts.
 */

import type { AssumptionDiff, MatchType } from './types';

interface Assumption {
  id: string;
  description: string;
  forSlot?: string;
  confidence: number;
}

/**
 * Compare assumptions between observed and gold
 */
export function compareAssumptions(
  observed: Assumption[],
  gold: Assumption[]
): AssumptionDiff[] {
  const diffs: AssumptionDiff[] = [];

  // Group by slot for better matching
  const obsBySlot = new Map<string | undefined, Assumption[]>();
  const goldBySlot = new Map<string | undefined, Assumption[]>();

  for (const a of observed) {
    const key = a.forSlot;
    const existing = obsBySlot.get(key) || [];
    existing.push(a);
    obsBySlot.set(key, existing);
  }

  for (const a of gold) {
    const key = a.forSlot;
    const existing = goldBySlot.get(key) || [];
    existing.push(a);
    goldBySlot.set(key, existing);
  }

  // Get all slots
  const allSlots = new Set([...obsBySlot.keys(), ...goldBySlot.keys()]);
  const matchedGoldIds = new Set<string>();

  for (const slot of allSlots) {
    const obsAssumptions = obsBySlot.get(slot) || [];
    const goldAssumptions = goldBySlot.get(slot) || [];

    // Match assumptions within this slot
    for (const obs of obsAssumptions) {
      let bestMatch: { gold: Assumption; match: MatchType; reason: string } | null = null;

      for (const gld of goldAssumptions) {
        if (matchedGoldIds.has(gld.id)) continue;

        const { match, reason } = compareAssumptionText(obs.description, gld.description);
        if (!bestMatch || matchRank(match) > matchRank(bestMatch.match)) {
          bestMatch = { gold: gld, match, reason };
        }
      }

      if (bestMatch && matchRank(bestMatch.match) >= matchRank('partial')) {
        matchedGoldIds.add(bestMatch.gold.id);
        diffs.push({
          assumptionId: obs.id,
          observedDescription: obs.description,
          goldDescription: bestMatch.gold.description,
          forSlot: slot,
          match: bestMatch.match,
        });
      } else {
        // Extra assumption in observed
        diffs.push({
          assumptionId: obs.id,
          observedDescription: obs.description,
          goldDescription: undefined,
          forSlot: slot,
          match: 'extra',
        });
      }
    }

    // Any unmatched gold assumptions are missing
    for (const gld of goldAssumptions) {
      if (!matchedGoldIds.has(gld.id)) {
        diffs.push({
          assumptionId: gld.id,
          observedDescription: undefined,
          goldDescription: gld.description,
          forSlot: slot,
          match: 'missing',
        });
      }
    }
  }

  return diffs;
}

/**
 * Compare two assumption description texts
 */
function compareAssumptionText(
  observed: string,
  gold: string
): { match: MatchType; reason: string } {
  const normObs = normalizeText(observed);
  const normGold = normalizeText(gold);

  if (normObs === normGold) {
    return { match: 'exact', reason: 'Description matches exactly' };
  }

  // Check semantic similarity using word overlap
  const obsWords = new Set(normObs.split(/\s+/));
  const goldWords = new Set(normGold.split(/\s+/));

  const overlap = [...obsWords].filter((w) => goldWords.has(w) && w.length > 2);
  const unionSize = new Set([...obsWords, ...goldWords]).size;
  const jaccardSimilarity = overlap.length / unionSize;

  if (jaccardSimilarity >= 0.7) {
    return { match: 'semantic', reason: `${(jaccardSimilarity * 100).toFixed(0)}% word overlap` };
  }

  if (jaccardSimilarity >= 0.4) {
    return { match: 'partial', reason: `${(jaccardSimilarity * 100).toFixed(0)}% word overlap` };
  }

  return { match: 'partial', reason: 'Low similarity' };
}

/**
 * Normalize text for comparison
 */
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!;:'"]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Get numeric rank for match type (higher is better)
 */
function matchRank(match: MatchType): number {
  switch (match) {
    case 'exact':
      return 4;
    case 'semantic':
      return 3;
    case 'partial':
      return 2;
    case 'missing':
    case 'extra':
      return 1;
    default:
      return 0;
  }
}

/**
 * Compute match score from assumption diffs
 */
export function computeAssumptionMatchScore(diffs: AssumptionDiff[]): number {
  if (diffs.length === 0) return 1;

  let score = 0;
  for (const diff of diffs) {
    switch (diff.match) {
      case 'exact':
        score += 1;
        break;
      case 'semantic':
        score += 0.85;
        break;
      case 'partial':
        score += 0.5;
        break;
      case 'missing':
      case 'extra':
        score += 0;
        break;
    }
  }

  return score / diffs.length;
}
