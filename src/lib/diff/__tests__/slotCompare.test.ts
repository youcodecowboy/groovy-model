import { describe, it, expect } from 'vitest';
import { compareSlots, computeSlotMatchScore } from '../slotCompare';

describe('compareSlots', () => {
  it('returns exact match for identical strings', () => {
    const observed = { name: 'Test Task' };
    const gold = { name: 'Test Task' };

    const diffs = compareSlots(observed, gold);

    expect(diffs).toHaveLength(1);
    expect(diffs[0].match).toBe('exact');
    expect(diffs[0].slot).toBe('name');
  });

  it('returns semantic match for case-insensitive strings', () => {
    const observed = { name: 'TEST TASK' };
    const gold = { name: 'test task' };

    const diffs = compareSlots(observed, gold);

    expect(diffs[0].match).toBe('semantic');
  });

  it('returns partial match for similar strings', () => {
    const observed = { name: 'Create a task for review' };
    const gold = { name: 'Create task' };

    const diffs = compareSlots(observed, gold);

    expect(['partial', 'semantic']).toContain(diffs[0].match);
  });

  it('returns missing for slot only in gold', () => {
    const observed = { name: 'Task' };
    const gold = { name: 'Task', priority: 'high' };

    const diffs = compareSlots(observed, gold);

    const priorityDiff = diffs.find((d) => d.slot === 'priority');
    expect(priorityDiff?.match).toBe('missing');
    expect(priorityDiff?.observed).toBeUndefined();
    expect(priorityDiff?.gold).toBe('high');
  });

  it('returns extra for slot only in observed', () => {
    const observed = { name: 'Task', extra: 'value' };
    const gold = { name: 'Task' };

    const diffs = compareSlots(observed, gold);

    const extraDiff = diffs.find((d) => d.slot === 'extra');
    expect(extraDiff?.match).toBe('extra');
    expect(extraDiff?.observed).toBe('value');
    expect(extraDiff?.gold).toBeUndefined();
  });

  it('handles number values', () => {
    const observed = { count: 10 };
    const gold = { count: 10 };

    const diffs = compareSlots(observed, gold);

    expect(diffs[0].match).toBe('exact');
  });

  it('handles number tolerance', () => {
    const observed = { count: 10.001 };
    const gold = { count: 10 };

    const diffs = compareSlots(observed, gold);

    expect(['exact', 'semantic']).toContain(diffs[0].match);
  });

  it('handles boolean values', () => {
    const observed = { active: true };
    const gold = { active: true };

    const diffs = compareSlots(observed, gold);

    expect(diffs[0].match).toBe('exact');
  });

  it('handles array exact match', () => {
    const observed = { tags: ['a', 'b', 'c'] };
    const gold = { tags: ['a', 'b', 'c'] };

    const diffs = compareSlots(observed, gold);

    expect(diffs[0].match).toBe('exact');
  });

  it('handles array different order', () => {
    const observed = { tags: ['c', 'b', 'a'] };
    const gold = { tags: ['a', 'b', 'c'] };

    const diffs = compareSlots(observed, gold);

    expect(diffs[0].match).toBe('semantic');
  });

  it('handles array partial overlap', () => {
    const observed = { tags: ['a', 'b', 'x'] };
    const gold = { tags: ['a', 'b', 'c'] };

    const diffs = compareSlots(observed, gold);

    expect(['partial', 'semantic']).toContain(diffs[0].match);
  });

  it('handles null/undefined as empty', () => {
    const observed = { value: null };
    const gold = { value: undefined };

    const diffs = compareSlots(
      observed as Record<string, unknown>,
      gold as Record<string, unknown>
    );

    expect(diffs[0].match).toBe('exact');
  });

  it('handles nested objects', () => {
    const observed = { config: { enabled: true, count: 5 } };
    const gold = { config: { enabled: true, count: 5 } };

    const diffs = compareSlots(observed, gold);

    expect(diffs[0].match).toBe('exact');
  });
});

describe('computeSlotMatchScore', () => {
  it('returns 1 for all exact matches', () => {
    const diffs = [
      { slot: 'a', observed: '1', gold: '1', match: 'exact' as const },
      { slot: 'b', observed: '2', gold: '2', match: 'exact' as const },
    ];

    expect(computeSlotMatchScore(diffs)).toBe(1);
  });

  it('returns 0.9 for semantic matches', () => {
    const diffs = [
      { slot: 'a', observed: 'A', gold: 'a', match: 'semantic' as const },
    ];

    expect(computeSlotMatchScore(diffs)).toBe(0.9);
  });

  it('returns 0.5 for partial matches', () => {
    const diffs = [
      { slot: 'a', observed: 'abc', gold: 'xyz', match: 'partial' as const },
    ];

    expect(computeSlotMatchScore(diffs)).toBe(0.5);
  });

  it('returns 0 for missing matches', () => {
    const diffs = [
      { slot: 'a', observed: undefined, gold: 'value', match: 'missing' as const },
    ];

    expect(computeSlotMatchScore(diffs)).toBe(0);
  });

  it('returns 1 for empty diffs', () => {
    expect(computeSlotMatchScore([])).toBe(1);
  });

  it('calculates weighted average', () => {
    const diffs = [
      { slot: 'a', observed: '1', gold: '1', match: 'exact' as const },    // 1.0
      { slot: 'b', observed: undefined, gold: '2', match: 'missing' as const }, // 0.0
    ];

    expect(computeSlotMatchScore(diffs)).toBe(0.5); // (1 + 0) / 2
  });
});
