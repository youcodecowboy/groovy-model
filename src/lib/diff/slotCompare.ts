/**
 * Slot Comparison
 *
 * Deterministic comparison of slot values between observed and gold.
 */

import type { SlotDiff, MatchType } from './types';

/**
 * Compare slot values between observed and gold
 */
export function compareSlots(
  observed: Record<string, unknown>,
  gold: Record<string, unknown>
): SlotDiff[] {
  const diffs: SlotDiff[] = [];
  const allSlots = new Set([...Object.keys(observed), ...Object.keys(gold)]);

  for (const slot of allSlots) {
    const obsValue = observed[slot];
    const goldValue = gold[slot];

    const { match, reason } = determineMatch(obsValue, goldValue);

    diffs.push({
      slot,
      observed: obsValue,
      gold: goldValue,
      match,
      reason,
    });
  }

  return diffs;
}

/**
 * Determine the match type between two values
 */
function determineMatch(
  observed: unknown,
  gold: unknown
): { match: MatchType; reason: string } {
  // Both undefined/null
  if (isEmptyValue(observed) && isEmptyValue(gold)) {
    return { match: 'exact', reason: 'Both empty' };
  }

  // Missing in observed
  if (isEmptyValue(observed) && !isEmptyValue(gold)) {
    return { match: 'missing', reason: 'Missing in observed' };
  }

  // Extra in observed
  if (!isEmptyValue(observed) && isEmptyValue(gold)) {
    return { match: 'extra', reason: 'Extra in observed (not in gold)' };
  }

  // Deep equality check
  if (deepEqual(observed, gold)) {
    return { match: 'exact', reason: 'Exact match' };
  }

  // Semantic matching for strings
  if (typeof observed === 'string' && typeof gold === 'string') {
    const normalizedObs = normalizeString(observed);
    const normalizedGold = normalizeString(gold);

    if (normalizedObs === normalizedGold) {
      return { match: 'semantic', reason: 'Strings match after normalization (case/whitespace)' };
    }

    if (normalizedObs.includes(normalizedGold) || normalizedGold.includes(normalizedObs)) {
      return { match: 'partial', reason: 'One string contains the other' };
    }

    // Check word overlap
    const obsWords = new Set(normalizedObs.split(/\s+/));
    const goldWords = new Set(normalizedGold.split(/\s+/));
    const overlap = [...obsWords].filter((w) => goldWords.has(w));
    if (overlap.length >= Math.min(obsWords.size, goldWords.size) * 0.5) {
      return { match: 'partial', reason: `${overlap.length} words overlap` };
    }

    return { match: 'partial', reason: 'Strings differ' };
  }

  // Array comparison
  if (Array.isArray(observed) && Array.isArray(gold)) {
    return compareArrays(observed, gold);
  }

  // Object comparison
  if (isObject(observed) && isObject(gold)) {
    return compareObjects(observed as Record<string, unknown>, gold as Record<string, unknown>);
  }

  // Number comparison with tolerance
  if (typeof observed === 'number' && typeof gold === 'number') {
    if (observed === gold) {
      return { match: 'exact', reason: 'Numbers equal' };
    }
    const tolerance = Math.max(Math.abs(gold) * 0.01, 0.001);
    if (Math.abs(observed - gold) <= tolerance) {
      return { match: 'semantic', reason: 'Numbers within 1% tolerance' };
    }
    return { match: 'partial', reason: `Numbers differ: ${observed} vs ${gold}` };
  }

  // Boolean comparison
  if (typeof observed === 'boolean' && typeof gold === 'boolean') {
    return observed === gold
      ? { match: 'exact', reason: 'Booleans equal' }
      : { match: 'partial', reason: 'Booleans differ' };
  }

  // Type mismatch
  return { match: 'partial', reason: `Type mismatch: ${typeof observed} vs ${typeof gold}` };
}

/**
 * Compare two arrays
 */
function compareArrays(observed: unknown[], gold: unknown[]): { match: MatchType; reason: string } {
  if (observed.length === 0 && gold.length === 0) {
    return { match: 'exact', reason: 'Both arrays empty' };
  }

  // Check if arrays are equal (order matters)
  if (deepEqual(observed, gold)) {
    return { match: 'exact', reason: 'Arrays equal' };
  }

  // Check if arrays have same elements (order doesn't matter)
  if (observed.length === gold.length) {
    const obsSet = observed.map((v) => JSON.stringify(v)).sort();
    const goldSet = gold.map((v) => JSON.stringify(v)).sort();
    if (obsSet.every((v, i) => v === goldSet[i])) {
      return { match: 'semantic', reason: 'Arrays have same elements (different order)' };
    }
  }

  // Calculate overlap
  const obsStrs = new Set(observed.map((v) => JSON.stringify(v)));
  const goldStrs = new Set(gold.map((v) => JSON.stringify(v)));
  const overlap = [...obsStrs].filter((v) => goldStrs.has(v));

  if (overlap.length === 0) {
    return { match: 'partial', reason: 'No common elements' };
  }

  const overlapRatio = overlap.length / Math.max(obsStrs.size, goldStrs.size);
  if (overlapRatio >= 0.8) {
    return { match: 'semantic', reason: `${(overlapRatio * 100).toFixed(0)}% overlap` };
  }

  return { match: 'partial', reason: `${(overlapRatio * 100).toFixed(0)}% overlap` };
}

/**
 * Compare two objects
 */
function compareObjects(
  observed: Record<string, unknown>,
  gold: Record<string, unknown>
): { match: MatchType; reason: string } {
  const obsKeys = Object.keys(observed);
  const goldKeys = Object.keys(gold);
  const allKeys = new Set([...obsKeys, ...goldKeys]);

  let exactCount = 0;
  let semanticCount = 0;
  let partialCount = 0;
  let missingCount = 0;
  let extraCount = 0;

  for (const key of allKeys) {
    const { match } = determineMatch(observed[key], gold[key]);
    switch (match) {
      case 'exact':
        exactCount++;
        break;
      case 'semantic':
        semanticCount++;
        break;
      case 'partial':
        partialCount++;
        break;
      case 'missing':
        missingCount++;
        break;
      case 'extra':
        extraCount++;
        break;
    }
  }

  const total = allKeys.size;
  const exactRatio = (exactCount + semanticCount) / total;

  if (exactRatio === 1) {
    return { match: 'exact', reason: 'All fields match' };
  }
  if (exactRatio >= 0.8) {
    return { match: 'semantic', reason: `${(exactRatio * 100).toFixed(0)}% fields match` };
  }
  if (exactRatio >= 0.5) {
    return { match: 'partial', reason: `${(exactRatio * 100).toFixed(0)}% fields match` };
  }

  return { match: 'partial', reason: `Only ${(exactRatio * 100).toFixed(0)}% fields match` };
}

/**
 * Check if a value is empty (null, undefined, empty string, empty array)
 */
function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string' && value.trim() === '') return true;
  if (Array.isArray(value) && value.length === 0) return true;
  return false;
}

/**
 * Normalize a string for comparison (lowercase, collapse whitespace)
 */
function normalizeString(str: string): string {
  return str.toLowerCase().trim().replace(/\s+/g, ' ');
}

/**
 * Deep equality check
 */
function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Check if value is a plain object
 */
function isObject(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Compute a match score from slot diffs
 */
export function computeSlotMatchScore(diffs: SlotDiff[]): number {
  if (diffs.length === 0) return 1;

  let score = 0;
  for (const diff of diffs) {
    switch (diff.match) {
      case 'exact':
        score += 1;
        break;
      case 'semantic':
        score += 0.9;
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
