/**
 * Question Comparison
 *
 * Compare clarifying questions between observed and gold.
 */

import type { QuestionDiff, MatchType } from './types';

interface Question {
  id: string;
  slot: string;
  question: string;
  priority?: 'blocking' | 'non_blocking';
}

/**
 * Compare questions between observed and gold
 */
export function compareQuestions(
  observed: Question[],
  gold: Question[]
): QuestionDiff[] {
  const diffs: QuestionDiff[] = [];

  // Create maps by slot for matching
  const obsBySlot = new Map<string, Question[]>();
  const goldBySlot = new Map<string, Question[]>();

  for (const q of observed) {
    const existing = obsBySlot.get(q.slot) || [];
    existing.push(q);
    obsBySlot.set(q.slot, existing);
  }

  for (const q of gold) {
    const existing = goldBySlot.get(q.slot) || [];
    existing.push(q);
    goldBySlot.set(q.slot, existing);
  }

  // Get all slots
  const allSlots = new Set([...obsBySlot.keys(), ...goldBySlot.keys()]);

  for (const slot of allSlots) {
    const obsQuestions = obsBySlot.get(slot) || [];
    const goldQuestions = goldBySlot.get(slot) || [];

    // Match questions by slot
    if (obsQuestions.length === 0 && goldQuestions.length > 0) {
      // Missing questions for this slot
      for (const gq of goldQuestions) {
        diffs.push({
          questionId: gq.id,
          slot,
          observedQuestion: undefined,
          goldQuestion: gq.question,
          match: 'missing',
          reason: 'Question missing in observed',
        });
      }
    } else if (obsQuestions.length > 0 && goldQuestions.length === 0) {
      // Extra questions for this slot
      for (const oq of obsQuestions) {
        diffs.push({
          questionId: oq.id,
          slot,
          observedQuestion: oq.question,
          goldQuestion: undefined,
          match: 'extra',
          reason: 'Question not in gold',
        });
      }
    } else {
      // Both have questions - match them
      const matched = new Set<number>();

      for (const oq of obsQuestions) {
        let bestMatch: { index: number; match: MatchType; reason: string } | null = null;

        for (let i = 0; i < goldQuestions.length; i++) {
          if (matched.has(i)) continue;

          const gq = goldQuestions[i];
          const { match, reason } = compareQuestionText(oq.question, gq.question);

          if (!bestMatch || matchRank(match) > matchRank(bestMatch.match)) {
            bestMatch = { index: i, match, reason };
          }
        }

        if (bestMatch && matchRank(bestMatch.match) >= matchRank('partial')) {
          matched.add(bestMatch.index);
          diffs.push({
            questionId: oq.id,
            slot,
            observedQuestion: oq.question,
            goldQuestion: goldQuestions[bestMatch.index].question,
            match: bestMatch.match,
            reason: bestMatch.reason,
          });
        } else {
          diffs.push({
            questionId: oq.id,
            slot,
            observedQuestion: oq.question,
            goldQuestion: undefined,
            match: 'extra',
            reason: 'No matching gold question found',
          });
        }
      }

      // Any unmatched gold questions are missing
      for (let i = 0; i < goldQuestions.length; i++) {
        if (!matched.has(i)) {
          diffs.push({
            questionId: goldQuestions[i].id,
            slot,
            observedQuestion: undefined,
            goldQuestion: goldQuestions[i].question,
            match: 'missing',
            reason: 'No matching observed question',
          });
        }
      }
    }
  }

  return diffs;
}

/**
 * Compare two question texts
 */
function compareQuestionText(
  observed: string,
  gold: string
): { match: MatchType; reason: string } {
  const normObs = normalizeQuestion(observed);
  const normGold = normalizeQuestion(gold);

  if (normObs === normGold) {
    return { match: 'exact', reason: 'Question text matches exactly' };
  }

  // Check semantic similarity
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
 * Normalize question text for comparison
 */
function normalizeQuestion(text: string): string {
  return text
    .toLowerCase()
    .replace(/[?.,!;:'"]/g, '')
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
 * Compute match score from question diffs
 */
export function computeQuestionMatchScore(diffs: QuestionDiff[]): number {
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
