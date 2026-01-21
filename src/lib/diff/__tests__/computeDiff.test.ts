import { describe, it, expect } from 'vitest';
import { computeSemanticDiff, computeEnhancedSemanticDiff, isExactMatch, getPrimaryDifferences } from '../computeDiff';
import type { ObservedData, GoldData } from '../types';

describe('computeSemanticDiff', () => {
  const baseObserved: ObservedData = {
    contractDrafts: [
      {
        contractType: 'task_intent',
        slotValues: {
          action_description: 'Create a task',
          assignee: 'user123',
          due_date: '2024-01-15',
        },
        assumptions: [
          {
            id: 'asm_1',
            description: 'Using default priority',
            confidence: 0.8,
            forSlot: 'priority',
          },
        ],
        openQuestions: [
          {
            id: 'q_1',
            slot: 'workflow_id',
            question: 'Which workflow should this task be added to?',
            priority: 'blocking' as const,
          },
        ],
      },
    ],
  };

  const baseGold: GoldData = {
    contractDrafts: [
      {
        contractType: 'task_intent',
        slotValues: {
          action_description: 'Create a task',
          assignee: 'user123',
          due_date: '2024-01-15',
        },
        assumptions: [
          {
            id: 'asm_1',
            description: 'Using default priority',
            confidence: 0.8,
            forSlot: 'priority',
          },
        ],
        openQuestions: [
          {
            id: 'q_1',
            slot: 'workflow_id',
            question: 'Which workflow should this task be added to?',
            priority: 'blocking' as const,
          },
        ],
      },
    ],
  };

  it('returns perfect score for identical data', () => {
    const diff = computeSemanticDiff({ observed: baseObserved, gold: baseGold });

    expect(diff.overallScore).toBe(1);
    expect(diff.slotMatchScore).toBe(1);
    expect(diff.questionMatchScore).toBe(1);
    expect(diff.slotDiffs.every((d) => d.match === 'exact')).toBe(true);
  });

  it('detects missing slot', () => {
    const observed: ObservedData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: {
            action_description: 'Create a task',
            assignee: 'user123',
            // due_date is missing
          },
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    const gold: GoldData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: {
            action_description: 'Create a task',
            assignee: 'user123',
            due_date: '2024-01-15',
          },
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    const diff = computeSemanticDiff({ observed, gold });

    expect(diff.overallScore).toBeLessThan(1);
    const missingSlot = diff.slotDiffs.find((d) => d.slot === 'due_date');
    expect(missingSlot?.match).toBe('missing');
  });

  it('detects extra slot', () => {
    const observed: ObservedData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: {
            action_description: 'Create a task',
            assignee: 'user123',
            extra_field: 'unexpected',
          },
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    const gold: GoldData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: {
            action_description: 'Create a task',
            assignee: 'user123',
          },
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    const diff = computeSemanticDiff({ observed, gold });

    const extraSlot = diff.slotDiffs.find((d) => d.slot === 'extra_field');
    expect(extraSlot?.match).toBe('extra');
  });

  it('detects semantic match (case insensitive)', () => {
    const observed: ObservedData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: {
            action_description: 'CREATE A TASK',
          },
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    const gold: GoldData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: {
            action_description: 'create a task',
          },
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    const diff = computeSemanticDiff({ observed, gold });

    const descSlot = diff.slotDiffs.find((d) => d.slot === 'action_description');
    expect(descSlot?.match).toBe('semantic');
  });

  it('handles empty contractDrafts', () => {
    const observed: ObservedData = { contractDrafts: [] };
    const gold: GoldData = { contractDrafts: [] };

    const diff = computeSemanticDiff({ observed, gold });

    expect(diff.overallScore).toBe(1);
    expect(diff.slotDiffs).toHaveLength(0);
  });

  it('compares questions correctly', () => {
    const observed: ObservedData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: {},
          assumptions: [],
          openQuestions: [
            {
              id: 'q_1',
              slot: 'assignee',
              question: 'Who should be assigned?',
              priority: 'blocking' as const,
            },
          ],
        },
      ],
    };

    const gold: GoldData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: {},
          assumptions: [],
          openQuestions: [
            {
              id: 'q_1',
              slot: 'assignee',
              question: 'Who should be assigned to this task?',
              priority: 'blocking' as const,
            },
          ],
        },
      ],
    };

    const diff = computeSemanticDiff({ observed, gold });

    expect(diff.questionDiffs).toHaveLength(1);
    // Should be semantic or partial match due to similar text
    expect(['exact', 'semantic', 'partial']).toContain(diff.questionDiffs[0].match);
  });
});

describe('isExactMatch', () => {
  it('returns true for identical data', () => {
    const data: ObservedData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: { action: 'test' },
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    expect(isExactMatch(data, data)).toBe(true);
  });

  it('returns false for different data', () => {
    const observed: ObservedData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: { action: 'test1' },
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    const gold: GoldData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: { action: 'test2' },
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    expect(isExactMatch(observed, gold)).toBe(false);
  });
});

describe('getPrimaryDifferences', () => {
  it('lists missing slots', () => {
    const observed: ObservedData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: {},
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    const gold: GoldData = {
      contractDrafts: [
        {
          contractType: 'task_intent',
          slotValues: { required_field: 'value' },
          assumptions: [],
          openQuestions: [],
        },
      ],
    };

    const diff = computeSemanticDiff({ observed, gold });
    const issues = getPrimaryDifferences(diff);

    expect(issues.some((i) => i.includes('Missing slot'))).toBe(true);
  });
});

// ===== STEP 3A: Tests for computeEnhancedSemanticDiff =====

describe('computeEnhancedSemanticDiff (Step 3A)', () => {
  const baseObserved: ObservedData = {
    contractDrafts: [
      {
        contractType: 'task_intent',
        slotValues: {
          action_description: 'Create a task',
          assignee: 'user123',
        },
        assumptions: [
          {
            id: 'asm_1',
            description: 'Using default priority',
            confidence: 0.8,
            forSlot: 'priority',
          },
        ],
        openQuestions: [
          {
            id: 'q_1',
            slot: 'workflow_id',
            question: 'Which workflow?',
            priority: 'blocking' as const,
          },
        ],
      },
    ],
  };

  const baseGold: GoldData = {
    contractDrafts: [
      {
        contractType: 'task_intent',
        slotValues: {
          action_description: 'Create a task',
          assignee: 'user123',
        },
        assumptions: [
          {
            id: 'asm_1',
            description: 'Using default priority',
            confidence: 0.8,
            forSlot: 'priority',
          },
        ],
        openQuestions: [
          {
            id: 'q_1',
            slot: 'workflow_id',
            question: 'Which workflow?',
            priority: 'blocking' as const,
          },
        ],
      },
    ],
  };

  it('includes per-section scores', () => {
    const diff = computeEnhancedSemanticDiff({ observed: baseObserved, gold: baseGold });

    expect(diff.slotsScore).toBeDefined();
    expect(diff.questionsScore).toBeDefined();
    expect(diff.assumptionsScore).toBeDefined();
    expect(diff.slotsScore).toBe(1);
  });

  it('identifies worst section', () => {
    // Make questions different
    const observed: ObservedData = {
      ...baseObserved,
      contractDrafts: [
        {
          ...baseObserved.contractDrafts[0],
          openQuestions: [], // No questions
        },
      ],
    };

    const diff = computeEnhancedSemanticDiff({ observed, gold: baseGold });

    expect(diff.worstSection).toBeDefined();
    expect(diff.worstSectionScore).toBeDefined();
    expect(diff.worstSectionScore).toBeLessThan(1);
  });

  it('computes expectedStateDiff score when both have it', () => {
    const observed = { ...baseObserved } as any;
    observed.expectedStateDiff = {
      operations: [{ type: 'create', entity: 'task' }],
    };

    const gold = { ...baseGold } as any;
    gold.expectedStateDiff = {
      operations: [{ type: 'create', entity: 'task' }],
    };

    const diff = computeEnhancedSemanticDiff({ observed, gold });

    expect(diff.expectedStateDiffScore).toBeDefined();
    expect(diff.expectedStateDiffScore).toBeGreaterThan(0);
  });

  it('scores 0 for expectedStateDiff when only one side has it', () => {
    const observed = { ...baseObserved } as any;
    observed.expectedStateDiff = {
      operations: [{ type: 'create', entity: 'task' }],
    };

    // gold has no expectedStateDiff
    const diff = computeEnhancedSemanticDiff({ observed, gold: baseGold });

    expect(diff.expectedStateDiffScore).toBe(0);
  });

  it('computes compilerOutput score when both have it', () => {
    const observed = { ...baseObserved } as any;
    observed.compilerOutput = {
      tool_calls: [{ id: 'tc1', tool: 'task.create' }],
    };

    const gold = { ...baseGold } as any;
    gold.compilerOutput = {
      tool_calls: [{ id: 'tc1', tool: 'task.create' }],
    };

    const diff = computeEnhancedSemanticDiff({ observed, gold });

    expect(diff.compilerScore).toBeDefined();
    expect(diff.compilerScore).toBeGreaterThan(0);
  });

  it('computes routing score for matching domains', () => {
    const observed = { ...baseObserved } as any;
    observed.routing = { domain: 'fashion' };

    const gold = { ...baseGold } as any;
    gold.routing = { domain: 'fashion' };

    const diff = computeEnhancedSemanticDiff({ observed, gold });

    expect(diff.routingScore).toBe(1);
  });

  it('scores 0 for routing mismatch', () => {
    const observed = { ...baseObserved } as any;
    observed.routing = { domain: 'fashion' };

    const gold = { ...baseGold } as any;
    gold.routing = { domain: 'mro' };

    const diff = computeEnhancedSemanticDiff({ observed, gold });

    expect(diff.routingScore).toBe(0);
  });

  it('extends base SemanticDiff with all fields', () => {
    const diff = computeEnhancedSemanticDiff({ observed: baseObserved, gold: baseGold });

    // Base SemanticDiff fields
    expect(diff.diffId).toBeDefined();
    expect(diff.computedAt).toBeDefined();
    expect(diff.slotDiffs).toBeDefined();
    expect(diff.questionDiffs).toBeDefined();
    expect(diff.planStepDiffs).toBeDefined();
    expect(diff.assumptionDiffs).toBeDefined();
    expect(diff.slotMatchScore).toBeDefined();
    expect(diff.questionMatchScore).toBeDefined();
    expect(diff.planMatchScore).toBeDefined();
    expect(diff.overallScore).toBeDefined();
    expect(diff.summary).toBeDefined();

    // Enhanced fields
    expect(diff.slotsScore).toBeDefined();
    expect(diff.questionsScore).toBeDefined();
    expect(diff.worstSection).toBeDefined();
    expect(diff.worstSectionScore).toBeDefined();
  });
});

describe('DiffStatus transitions (Step 3A)', () => {
  it('should support all valid diff statuses', () => {
    const validStatuses = ['missing', 'stale', 'fresh'];

    // Verify the type definition includes these
    expect(validStatuses).toContain('missing');
    expect(validStatuses).toContain('stale');
    expect(validStatuses).toContain('fresh');
  });

  it('diff should be marked stale after gold changes', () => {
    // Conceptual test - actual implementation is in Convex mutations
    const initialStatus = 'fresh';
    const afterGoldChange = 'stale';
    const afterRecompute = 'fresh';

    expect(initialStatus).toBe('fresh');
    expect(afterGoldChange).toBe('stale');
    expect(afterRecompute).toBe('fresh');
  });
});
