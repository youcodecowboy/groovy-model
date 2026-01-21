import { describe, it, expect } from 'vitest';
import {
  verifyDeterministically,
  planImplementsAllDrafts,
  getMissingImplementations,
} from '../deterministicVerifier';
import type { ContractDraft, ActionPlan } from '../../contracts';

// Helper to create a minimal valid ActionPlan
function createActionPlan(overrides: Partial<ActionPlan> = {}): ActionPlan {
  return {
    plan_id: 'plan_test',
    created_at: new Date().toISOString(),
    intent_id: 'int_test',
    tool_calls: [],
    checks: [],
    expected_state_diff: {
      diff_id: 'diff_test',
      created_at: new Date().toISOString(),
      actor: 'test_user',
      source_event_id: 'evt_test',
      intent_id: 'int_test',
      operations: [],
      risk_flags: [],
      expected_impact: 'Test impact',
      requires_approval: false,
    },
    risk_flags: [],
    fallbacks: [],
    retry_policy: {
      max_attempts: 3,
      backoff_type: 'exponential',
      initial_delay_ms: 1000,
      max_delay_ms: 30000,
    },
    preview: {
      summary: 'Test summary',
      changes: [],
      assumptions: [],
      estimated_impact: 'None',
    },
    status: 'draft',
    ...overrides,
  } as ActionPlan;
}

describe('verifyDeterministically', () => {
  it('passes when plan implements task_intent correctly', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'task_intent',
        slotValues: {
          action_description: 'Create review task',
          assignee: 'user123',
        },
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({
      tool_calls: [
        {
          call_id: 'call_1',
          tool_name: 'create_task',
          parameters: {
            name: 'Create review task',
            assignee: 'user123',
          },
          description: 'Create the task',
          expected_result: 'Task created',
          sequence: 1,
          depends_on: [],
          idempotent: false,
          max_retries: 1,
        },
      ],
    });

    const result = verifyDeterministically({ contractDrafts, actionPlan });

    expect(result.passed).toBe(true);
    expect(result.alignmentChecks[0].aligned).toBe(true);
  });

  it('fails when no matching tool call exists', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'task_intent',
        slotValues: {
          action_description: 'Create task',
        },
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({
      tool_calls: [
        {
          call_id: 'call_1',
          tool_name: 'update_entity', // Wrong tool
          parameters: {},
          description: 'Update',
          expected_result: 'Updated',
          sequence: 1,
          depends_on: [],
          idempotent: false,
          max_retries: 1,
        },
      ],
    });

    const result = verifyDeterministically({ contractDrafts, actionPlan });

    expect(result.passed).toBe(false);
    expect(result.alignmentChecks[0].aligned).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('checks slot values are mapped to parameters', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'task_intent',
        slotValues: {
          action_description: 'Important Task',
          due_date: '2024-01-15',
        },
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({
      tool_calls: [
        {
          call_id: 'call_1',
          tool_name: 'create_task',
          parameters: {
            name: 'Important Task',
            due_date: '2024-01-15',
          },
          description: 'Create task',
          expected_result: 'Created',
          sequence: 1,
          depends_on: [],
          idempotent: false,
          max_retries: 1,
        },
      ],
    });

    const result = verifyDeterministically({ contractDrafts, actionPlan });

    expect(result.passed).toBe(true);
    expect(result.slotChecks.every((c) => c.passed)).toBe(true);
  });

  it('detects missing slot in plan parameters', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'task_intent',
        slotValues: {
          action_description: 'Task',
          due_date: '2024-01-15', // This should be in plan
        },
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({
      tool_calls: [
        {
          call_id: 'call_1',
          tool_name: 'create_task',
          parameters: {
            name: 'Task',
            // due_date is missing
          },
          description: 'Create task',
          expected_result: 'Created',
          sequence: 1,
          depends_on: [],
          idempotent: false,
          max_retries: 1,
        },
      ],
    });

    const result = verifyDeterministically({ contractDrafts, actionPlan });

    const dueDateCheck = result.slotChecks.find((c) => c.slot === 'due_date');
    expect(dueDateCheck?.passed).toBe(false);
  });

  it('handles workflow_intent with multiple tools', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'workflow_intent',
        slotValues: {
          workflow_name: 'Review Process',
        },
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({
      tool_calls: [
        {
          call_id: 'call_1',
          tool_name: 'create_workflow',
          parameters: {
            name: 'Review Process',
          },
          description: 'Create workflow',
          expected_result: 'Created',
          sequence: 1,
          depends_on: [],
          idempotent: false,
          max_retries: 1,
        },
      ],
    });

    const result = verifyDeterministically({ contractDrafts, actionPlan });

    expect(result.alignmentChecks[0].aligned).toBe(true);
  });

  it('verifies expected state diff operations', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'task_intent',
        slotValues: {},
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({
      tool_calls: [
        {
          call_id: 'call_1',
          tool_name: 'create_task',
          parameters: {},
          description: 'Create task',
          expected_result: 'Created',
          sequence: 1,
          depends_on: [],
          idempotent: false,
          max_retries: 1,
        },
      ],
      expected_state_diff: {
        diff_id: 'diff_test',
        created_at: new Date().toISOString(),
        actor: 'test_user',
        source_event_id: 'evt_test',
        intent_id: 'int_test',
        operations: [
          {
            operation_id: 'op_1',
            type: 'create',
            entity_type: 'task',
            fields: {},
            description: 'Create task',
          },
        ],
        risk_flags: [],
        expected_impact: 'One task created',
        requires_approval: false,
        rollback_available: true,
      },
    });

    const expectedStateDiff = {
      operations: [
        {
          type: 'create',
          entity_type: 'task',
        },
      ],
    };

    const result = verifyDeterministically({
      contractDrafts,
      actionPlan,
      expectedStateDiff,
    });

    expect(result.entityChecks[0].passed).toBe(true);
  });

  it('generates meaningful summary', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'task_intent',
        slotValues: { action_description: 'Test' },
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({
      tool_calls: [
        {
          call_id: 'call_1',
          tool_name: 'create_task',
          parameters: { name: 'Test' },
          description: 'Create task',
          expected_result: 'Created',
          sequence: 1,
          depends_on: [],
          idempotent: false,
          max_retries: 1,
        },
      ],
    });

    const result = verifyDeterministically({ contractDrafts, actionPlan });

    expect(result.summary).toContain('PASSED');
    expect(result.summary).toContain('%');
  });
});

describe('planImplementsAllDrafts', () => {
  it('returns true when all drafts are implemented', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'task_intent',
        slotValues: {},
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({
      tool_calls: [
        {
          call_id: 'call_1',
          tool_name: 'create_task',
          parameters: {},
          description: 'Create',
          expected_result: 'Created',
          sequence: 1,
          depends_on: [],
          idempotent: false,
          max_retries: 1,
        },
      ],
    });

    expect(planImplementsAllDrafts(contractDrafts, actionPlan)).toBe(true);
  });

  it('returns false when drafts are not implemented', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'task_intent',
        slotValues: {},
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({ tool_calls: [] });

    expect(planImplementsAllDrafts(contractDrafts, actionPlan)).toBe(false);
  });
});

describe('getMissingImplementations', () => {
  it('returns empty array when all implemented', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'task_intent',
        slotValues: {},
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({
      tool_calls: [
        {
          call_id: 'call_1',
          tool_name: 'create_task',
          parameters: {},
          description: 'Create',
          expected_result: 'Created',
          sequence: 1,
          depends_on: [],
          idempotent: false,
          max_retries: 1,
        },
      ],
    });

    expect(getMissingImplementations(contractDrafts, actionPlan)).toHaveLength(0);
  });

  it('returns missing contract types', () => {
    const contractDrafts: ContractDraft[] = [
      {
        contractType: 'task_intent',
        slotValues: {},
        assumptions: [],
        openQuestions: [],
      },
      {
        contractType: 'workflow_intent',
        slotValues: {},
        assumptions: [],
        openQuestions: [],
      },
    ];

    const actionPlan = createActionPlan({
      tool_calls: [
        {
          call_id: 'call_1',
          tool_name: 'create_task',
          parameters: {},
          description: 'Create',
          expected_result: 'Created',
          sequence: 1,
          depends_on: [],
          idempotent: false,
          max_retries: 1,
        },
      ],
    });

    const missing = getMissingImplementations(contractDrafts, actionPlan);
    expect(missing).toContain('workflow_intent');
  });
});
