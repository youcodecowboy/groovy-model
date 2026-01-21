/**
 * Unit tests for the Contract Validator
 *
 * Run with: npx vitest run src/lib/validator/__tests__/contractValidator.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  validateContractDraft,
  validateDraft,
  validateMultipleDrafts,
  isDraftReadyForPlanning,
  extractSlotsFromIntentSpec,
  hasAllRequiredSlots,
  getRequiredSlotNames,
  getAllSlotNames,
} from '../contractValidator';
import { CONTRACT_TYPES } from '../../contracts/contractTypes';
import type { ContractDraft } from '../../contracts/contract-draft';

describe('validateContractDraft', () => {
  describe('required slot validation', () => {
    it('should pass when all required slots are present', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {
          action_description: 'Review the document',
        },
      });

      expect(result.readyToExecute).toBe(true);
      expect(result.missingRequiredSlots).toHaveLength(0);
      expect(result.summary).toContain('Ready to execute');
    });

    it('should fail when required slots are missing', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {
          // missing action_description
          assignee: 'John',
        },
      });

      expect(result.readyToExecute).toBe(false);
      expect(result.missingRequiredSlots.length).toBeGreaterThan(0);
      expect(result.missingRequiredSlots[0].slotName).toBe('action_description');
      expect(result.summary).toContain('action_description');
    });

    it('should consider slot satisfied if open question covers it', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {}, // No slots
        openQuestions: [
          {
            question_id: 'q_1',
            question: 'What needs to be done?',
            related_field: 'action_description',
            blocking: true,
          },
        ],
      });

      // action_description is covered by the open question
      const missingActionSlot = result.missingRequiredSlots.find(
        (s) => s.slotName === 'action_description'
      );
      expect(missingActionSlot).toBeUndefined();
    });

    it('should match open question by slot name in question text', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {},
        openQuestions: [
          {
            question_id: 'q_1',
            question: 'Please provide the action description for this task',
            blocking: true,
          },
        ],
      });

      // Fuzzy match should work
      const missingActionSlot = result.missingRequiredSlots.find(
        (s) => s.slotName === 'action_description'
      );
      expect(missingActionSlot).toBeUndefined();
    });
  });

  describe('workflow_intent validation', () => {
    it('should identify missing workflow_name as required', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
        extractedSlots: {
          // missing workflow_name (required)
          stages: ['Design', 'Production', 'QC'],
        },
      });

      expect(result.readyToExecute).toBe(false);
      expect(result.missingRequiredSlots.some((s) => s.slotName === 'workflow_name')).toBe(true);
    });

    it('should pass when workflow_name is present', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
        extractedSlots: {
          workflow_name: 'Photo Shoot Process',
        },
      });

      expect(result.readyToExecute).toBe(true);
    });

    it('should generate stage clarifying question when stages missing', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
        extractedSlots: {
          workflow_name: 'Test Workflow',
          // missing stages (optional but has clarifying question)
        },
      });

      // Stages is optional, so readyToExecute should be true
      expect(result.readyToExecute).toBe(true);
      // But stages should be in optional missing slots
      expect(result.missingOptionalSlots.some((s) => s.slotName === 'stages')).toBe(true);
    });
  });

  describe('clarifying question generation', () => {
    it('should generate questions for missing required slots', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {},
      });

      expect(result.clarifyingQuestions.length).toBeGreaterThan(0);
      expect(result.clarifyingQuestions.some((q) => q.forSlot === 'action_description')).toBe(true);
    });

    it('should use question templates from contract spec', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {},
      });

      const actionQuestion = result.clarifyingQuestions.find(
        (q) => q.forSlot === 'action_description'
      );

      expect(actionQuestion).toBeDefined();
      // The template is "What specifically needs to be done?"
      expect(actionQuestion!.question.toLowerCase()).toContain('done');
    });

    it('should set priority from spec', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {},
      });

      const actionQuestion = result.clarifyingQuestions.find(
        (q) => q.forSlot === 'action_description'
      );

      expect(actionQuestion!.priority).toBe('blocking');
    });

    it('should not duplicate questions for slots covered by openQuestions', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {},
        openQuestions: [
          {
            question_id: 'q_existing',
            question: 'What specifically needs to be done?',
            related_field: 'action_description',
            blocking: true,
          },
        ],
      });

      // Should not generate question for action_description since it's covered
      const actionQuestions = result.clarifyingQuestions.filter(
        (q) => q.forSlot === 'action_description'
      );
      expect(actionQuestions).toHaveLength(0);
    });
  });

  describe('optional slots', () => {
    it('should track missing optional slots', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {
          action_description: 'Do something', // Required slot present
        },
      });

      expect(result.missingOptionalSlots.length).toBeGreaterThan(0);
      expect(result.missingOptionalSlots.some((s) => s.slotName === 'assignee')).toBe(true);
    });

    it('should not block execution for missing optional slots', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {
          action_description: 'Do something',
          // All optional slots missing
        },
      });

      expect(result.readyToExecute).toBe(true);
    });
  });

  describe('domain handling', () => {
    it('should work with fashion domain', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        domain: 'fashion',
        extractedSlots: {
          action_description: 'Review tech pack',
        },
      });

      expect(result.meta.domain).toBe('fashion');
      expect(result.readyToExecute).toBe(true);
    });

    it('should default to multi domain', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {
          action_description: 'Do something',
        },
      });

      expect(result.meta.domain).toBe('multi');
    });
  });

  describe('edge cases', () => {
    it('should handle unknown contract type', () => {
      const result = validateContractDraft({
        contractType: 'unknown_type' as any,
        extractedSlots: {},
      });

      expect(result.readyToExecute).toBe(false);
      expect(result.warnings.some((w) => w.code === 'UNKNOWN_CONTRACT_TYPE')).toBe(true);
    });

    it('should treat empty string as missing', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {
          action_description: '', // Empty string
        },
      });

      expect(result.readyToExecute).toBe(false);
      expect(result.missingRequiredSlots.some((s) => s.slotName === 'action_description')).toBe(
        true
      );
    });

    it('should treat null as missing', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {
          action_description: null,
        },
      });

      expect(result.readyToExecute).toBe(false);
    });

    it('should treat undefined as missing', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        extractedSlots: {
          action_description: undefined,
        },
      });

      expect(result.readyToExecute).toBe(false);
    });

    it('should handle empty arrays as missing', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
        extractedSlots: {
          workflow_name: 'Test',
          stages: [], // Empty array
        },
      });

      // stages is optional, but should show as missing optional
      expect(result.missingOptionalSlots.some((s) => s.slotName === 'stages')).toBe(true);
    });

    it('should handle arrays with values correctly', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
        extractedSlots: {
          workflow_name: 'Test Workflow',
          stages: ['Stage 1', 'Stage 2'], // Array with values
        },
      });

      // stages should not be in missing slots
      expect(result.missingOptionalSlots.every((s) => s.slotName !== 'stages')).toBe(true);
    });
  });

  describe('validation metadata', () => {
    it('should include accurate metadata', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        domain: 'fashion',
        extractedSlots: {
          action_description: 'Do something',
          assignee: 'John',
        },
      });

      expect(result.meta.contractType).toBe(CONTRACT_TYPES.TASK_INTENT);
      expect(result.meta.domain).toBe('fashion');
      expect(result.meta.totalSlots).toBeGreaterThan(0);
      expect(result.meta.satisfiedSlots).toBeGreaterThanOrEqual(2);
      expect(result.meta.validationDurationMs).toBeGreaterThanOrEqual(0);
    });
  });

  describe('reassign_intent with multiple required slots', () => {
    it('should require both target_entity and new_assignee', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.REASSIGN_INTENT,
        extractedSlots: {
          target_entity: 'task 123',
          // missing new_assignee
        },
      });

      expect(result.readyToExecute).toBe(false);
      expect(result.missingRequiredSlots.some((s) => s.slotName === 'new_assignee')).toBe(true);
    });

    it('should pass when both required slots present', () => {
      const result = validateContractDraft({
        contractType: CONTRACT_TYPES.REASSIGN_INTENT,
        extractedSlots: {
          target_entity: 'task 123',
          new_assignee: 'Sarah',
        },
      });

      expect(result.readyToExecute).toBe(true);
    });
  });
});

describe('extractSlotsFromIntentSpec', () => {
  it('should extract parameters from operations', () => {
    const intentSpec = {
      operations: [
        {
          parameters: {
            action_description: 'Do something',
            priority: 'high',
          },
        },
      ],
    };

    const slots = extractSlotsFromIntentSpec(intentSpec);

    expect(slots.action_description).toBe('Do something');
    expect(slots.priority).toBe('high');
  });

  it('should extract entity references', () => {
    const intentSpec = {
      operations: [{ parameters: {} }],
      entities: [
        { entity_type: 'user', name: 'John' },
        { entity_type: 'project', name: 'Alpha' },
      ],
    };

    const slots = extractSlotsFromIntentSpec(intentSpec);

    expect(slots.user_ref).toBe('John');
    expect(slots.project_ref).toBe('Alpha');
  });

  it('should merge parameters from multiple operations', () => {
    const intentSpec = {
      operations: [
        { parameters: { action_description: 'Task 1' } },
        { parameters: { priority: 'high' } },
      ],
    };

    const slots = extractSlotsFromIntentSpec(intentSpec);

    expect(slots.action_description).toBe('Task 1');
    expect(slots.priority).toBe('high');
  });

  it('should handle empty operations', () => {
    const intentSpec = {
      operations: [],
    };

    const slots = extractSlotsFromIntentSpec(intentSpec);

    expect(Object.keys(slots)).toHaveLength(0);
  });

  it('should use entity_id when name is not available', () => {
    const intentSpec = {
      operations: [],
      entities: [{ entity_type: 'task', entity_id: 'task_123' }],
    };

    const slots = extractSlotsFromIntentSpec(intentSpec);

    expect(slots.task_ref).toBe('task_123');
  });
});

describe('hasAllRequiredSlots', () => {
  it('should return true when all required slots present', () => {
    const result = hasAllRequiredSlots(CONTRACT_TYPES.TASK_INTENT, {
      action_description: 'Do something',
    });

    expect(result).toBe(true);
  });

  it('should return false when required slots missing', () => {
    const result = hasAllRequiredSlots(CONTRACT_TYPES.TASK_INTENT, {});

    expect(result).toBe(false);
  });

  it('should return false for unknown contract type', () => {
    const result = hasAllRequiredSlots('unknown' as any, {});

    expect(result).toBe(false);
  });
});

describe('getRequiredSlotNames', () => {
  it('should return required slot names for task_intent', () => {
    const slots = getRequiredSlotNames(CONTRACT_TYPES.TASK_INTENT);

    expect(slots).toContain('action_description');
  });

  it('should return required slot names for workflow_intent', () => {
    const slots = getRequiredSlotNames(CONTRACT_TYPES.WORKFLOW_INTENT);

    expect(slots).toContain('workflow_name');
  });

  it('should return required slot names for reassign_intent', () => {
    const slots = getRequiredSlotNames(CONTRACT_TYPES.REASSIGN_INTENT);

    expect(slots).toContain('target_entity');
    expect(slots).toContain('new_assignee');
  });

  it('should return empty array for unknown type', () => {
    const slots = getRequiredSlotNames('unknown' as any);

    expect(slots).toEqual([]);
  });
});

describe('getAllSlotNames', () => {
  it('should return all slot names for task_intent', () => {
    const slots = getAllSlotNames(CONTRACT_TYPES.TASK_INTENT);

    expect(slots).toContain('action_description');
    expect(slots).toContain('assignee');
    expect(slots).toContain('due_date');
    expect(slots).toContain('priority');
  });

  it('should return empty array for unknown type', () => {
    const slots = getAllSlotNames('unknown' as any);

    expect(slots).toEqual([]);
  });
});

// ============================================
// NEW API TESTS: validateDraft and validateMultipleDrafts
// ============================================

describe('validateDraft', () => {
  // Helper to create a test ContractDraft
  function createTestDraft(overrides: Partial<ContractDraft> = {}): ContractDraft {
    return {
      contractType: CONTRACT_TYPES.TASK_INTENT,
      domain: 'fashion',
      slotValues: {},
      assumptions: [],
      openQuestions: [],
      ...overrides,
    };
  }

  describe('basic validation', () => {
    it('should pass when all required slots are present', () => {
      const draft = createTestDraft({
        slotValues: {
          action_description: 'Review the tech pack',
        },
      });

      const result = validateDraft({ draft });

      expect(result.readyToExecute).toBe(true);
      expect(result.missingRequiredSlots).toHaveLength(0);
    });

    it('should fail when required slots are missing', () => {
      const draft = createTestDraft({
        slotValues: {
          assignee: 'John', // Not required
        },
      });

      const result = validateDraft({ draft });

      expect(result.readyToExecute).toBe(false);
      expect(result.missingRequiredSlots.some((s) => s.slotName === 'action_description')).toBe(true);
    });
  });

  describe('open questions coverage', () => {
    it('should consider slot satisfied if SlotQuestion covers it', () => {
      const draft = createTestDraft({
        slotValues: {},
        openQuestions: [
          {
            id: 'q_1',
            slot: 'action_description',
            question: 'What needs to be done?',
            priority: 'blocking',
          },
        ],
      });

      const result = validateDraft({ draft });

      // action_description is covered by the open question
      const missingActionSlot = result.missingRequiredSlots.find(
        (s) => s.slotName === 'action_description'
      );
      expect(missingActionSlot).toBeUndefined();
    });

    it('should match SlotQuestion by slot field', () => {
      const draft = createTestDraft({
        slotValues: {},
        openQuestions: [
          {
            id: 'q_1',
            slot: 'action_description',
            question: 'Please provide details',
            priority: 'blocking',
          },
        ],
      });

      const result = validateDraft({ draft });

      expect(result.missingRequiredSlots.find((s) => s.slotName === 'action_description')).toBeUndefined();
    });
  });

  describe('workflow_intent with new format', () => {
    it('should validate workflow_intent drafts', () => {
      const draft = createTestDraft({
        contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
        slotValues: {
          workflow_name: 'Photo Shoot Process',
          stages: ['Design', 'Production', 'QC'],
        },
      });

      const result = validateDraft({ draft });

      expect(result.readyToExecute).toBe(true);
      expect(result.meta.contractType).toBe(CONTRACT_TYPES.WORKFLOW_INTENT);
    });

    it('should fail when workflow_name is missing', () => {
      const draft = createTestDraft({
        contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
        slotValues: {
          stages: ['Design', 'Production'],
        },
      });

      const result = validateDraft({ draft });

      expect(result.readyToExecute).toBe(false);
      expect(result.missingRequiredSlots.some((s) => s.slotName === 'workflow_name')).toBe(true);
    });
  });

  describe('domain handling', () => {
    it('should use domain from draft', () => {
      const draft = createTestDraft({
        domain: 'construction',
        slotValues: { action_description: 'Do something' },
      });

      const result = validateDraft({ draft });

      expect(result.meta.domain).toBe('construction');
    });

    it('should default to multi when domain not specified', () => {
      const draft = createTestDraft({
        domain: undefined,
        slotValues: { action_description: 'Do something' },
      });

      const result = validateDraft({ draft });

      expect(result.meta.domain).toBe('multi');
    });
  });
});

describe('validateMultipleDrafts', () => {
  function createTestDraft(overrides: Partial<ContractDraft> = {}): ContractDraft {
    return {
      contractType: CONTRACT_TYPES.TASK_INTENT,
      domain: 'fashion',
      slotValues: {},
      assumptions: [],
      openQuestions: [],
      ...overrides,
    };
  }

  it('should validate multiple drafts and return individual results', () => {
    const drafts: ContractDraft[] = [
      createTestDraft({
        slotValues: { action_description: 'Task 1' },
      }),
      createTestDraft({
        slotValues: { action_description: 'Task 2' },
      }),
    ];

    const result = validateMultipleDrafts({ drafts });

    expect(result.results).toHaveLength(2);
    expect(result.results[0].readyToExecute).toBe(true);
    expect(result.results[1].readyToExecute).toBe(true);
    expect(result.allReady).toBe(true);
  });

  it('should report when not all drafts are ready', () => {
    const drafts: ContractDraft[] = [
      createTestDraft({
        slotValues: { action_description: 'Task 1' },
      }),
      createTestDraft({
        slotValues: {}, // Missing required slot
      }),
    ];

    const result = validateMultipleDrafts({ drafts });

    expect(result.results).toHaveLength(2);
    expect(result.results[0].readyToExecute).toBe(true);
    expect(result.results[1].readyToExecute).toBe(false);
    expect(result.allReady).toBe(false);
    expect(result.totalMissingRequired).toBeGreaterThan(0);
  });

  it('should aggregate clarifying questions from all drafts', () => {
    const drafts: ContractDraft[] = [
      createTestDraft({
        contractType: CONTRACT_TYPES.TASK_INTENT,
        slotValues: {}, // Missing action_description
      }),
      createTestDraft({
        contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
        slotValues: {}, // Missing workflow_name
      }),
    ];

    const result = validateMultipleDrafts({ drafts });

    expect(result.allClarifyingQuestions.length).toBeGreaterThanOrEqual(2);
    expect(result.allClarifyingQuestions.some((q) => q.forSlot === 'action_description')).toBe(true);
    expect(result.allClarifyingQuestions.some((q) => q.forSlot === 'workflow_name')).toBe(true);
  });

  it('should return metadata about the validation', () => {
    const drafts: ContractDraft[] = [
      createTestDraft({ slotValues: { action_description: 'Task 1' } }),
      createTestDraft({ slotValues: {} }),
    ];

    const result = validateMultipleDrafts({ drafts });

    expect(result.meta.totalDrafts).toBe(2);
    expect(result.meta.readyDrafts).toBe(1);
    expect(result.meta.validationDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('should handle empty drafts array', () => {
    const result = validateMultipleDrafts({ drafts: [] });

    expect(result.results).toHaveLength(0);
    expect(result.allReady).toBe(true);
    expect(result.totalMissingRequired).toBe(0);
    expect(result.allClarifyingQuestions).toHaveLength(0);
  });

  it('should generate summary message', () => {
    const drafts: ContractDraft[] = [
      createTestDraft({ slotValues: { action_description: 'Task 1' } }),
      createTestDraft({ slotValues: {} }),
    ];

    const result = validateMultipleDrafts({ drafts });

    expect(result.summary).toContain('1/2');
    expect(result.summary.toLowerCase()).toContain('draft');
  });
});

describe('isDraftReadyForPlanning', () => {
  function createTestDraft(overrides: Partial<ContractDraft> = {}): ContractDraft {
    return {
      contractType: CONTRACT_TYPES.TASK_INTENT,
      domain: 'fashion',
      slotValues: {},
      assumptions: [],
      openQuestions: [],
      ...overrides,
    };
  }

  it('should return true when draft has all required slots and no blocking questions', () => {
    const draft = createTestDraft({
      slotValues: { action_description: 'Review document' },
      openQuestions: [],
    });

    expect(isDraftReadyForPlanning(draft)).toBe(true);
  });

  it('should return false when draft has blocking questions', () => {
    const draft = createTestDraft({
      slotValues: { action_description: 'Review document' },
      openQuestions: [
        {
          id: 'q_1',
          slot: 'assignee',
          question: 'Who should do this?',
          priority: 'blocking',
        },
      ],
    });

    expect(isDraftReadyForPlanning(draft)).toBe(false);
  });

  it('should return true when draft has only non_blocking questions', () => {
    const draft = createTestDraft({
      slotValues: { action_description: 'Review document' },
      openQuestions: [
        {
          id: 'q_1',
          slot: 'priority',
          question: 'What priority?',
          priority: 'non_blocking',
        },
      ],
    });

    expect(isDraftReadyForPlanning(draft)).toBe(true);
  });

  it('should return false when required slots are missing', () => {
    const draft = createTestDraft({
      slotValues: {}, // Missing action_description
      openQuestions: [],
    });

    expect(isDraftReadyForPlanning(draft)).toBe(false);
  });
});
