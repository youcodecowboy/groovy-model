/**
 * Unit tests for V2 Operation Contracts (STEP 3B)
 *
 * Run with: npx vitest run src/lib/contracts/v2/__tests__/operation-contracts.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  OPERATION_CONTRACTS,
  CONCEPT_OPERATIONS,
  getOperationContract,
  getOperationsForConcept,
  getAllOperationIds,
  getAllConcepts,
  detectOperation,
  getOperationContractAsPrompt,
  getOperationContractsAsPrompt,
  getBlockingQuestions,
  getQuestionsForMissingSlots,
  validateSlotValues,
  OPERATION_REGISTRY_VERSION,
} from '../operation-registry';
import { TASK_OPERATIONS } from '../task-operations';
import { WORKFLOW_OPERATIONS } from '../workflow-operations';
import { PLAYBOOK_OPERATIONS } from '../playbook-operations';

describe('Operation Registry', () => {
  it('should have operation registry version defined', () => {
    expect(OPERATION_REGISTRY_VERSION).toBeDefined();
    expect(typeof OPERATION_REGISTRY_VERSION).toBe('string');
  });

  it('should have all operation contracts registered', () => {
    const allOps = Object.keys(OPERATION_CONTRACTS);
    expect(allOps.length).toBeGreaterThan(0);

    // Check all task operations are registered
    for (const opId of Object.keys(TASK_OPERATIONS)) {
      expect(OPERATION_CONTRACTS[opId]).toBeDefined();
    }

    // Check all workflow operations are registered
    for (const opId of Object.keys(WORKFLOW_OPERATIONS)) {
      expect(OPERATION_CONTRACTS[opId]).toBeDefined();
    }

    // Check all playbook operations are registered
    for (const opId of Object.keys(PLAYBOOK_OPERATIONS)) {
      expect(OPERATION_CONTRACTS[opId]).toBeDefined();
    }
  });

  it('should have concept operations mapping', () => {
    expect(CONCEPT_OPERATIONS.task).toBeDefined();
    expect(CONCEPT_OPERATIONS.workflow).toBeDefined();
    expect(CONCEPT_OPERATIONS.playbook).toBeDefined();

    expect(CONCEPT_OPERATIONS.task.length).toBeGreaterThan(0);
    expect(CONCEPT_OPERATIONS.workflow.length).toBeGreaterThan(0);
    expect(CONCEPT_OPERATIONS.playbook.length).toBeGreaterThan(0);
  });
});

describe('getOperationContract', () => {
  it('should return contract for valid operation ID', () => {
    const contract = getOperationContract('task.create');
    expect(contract).not.toBeNull();
    expect(contract!.operationId).toBe('task.create');
    expect(contract!.concept).toBe('task');
    expect(contract!.action).toBe('create');
  });

  it('should return null for invalid operation ID', () => {
    const contract = getOperationContract('invalid.operation');
    expect(contract).toBeNull();
  });
});

describe('getOperationsForConcept', () => {
  it('should return all task operations', () => {
    const taskOps = getOperationsForConcept('task');
    expect(taskOps.length).toBe(Object.keys(TASK_OPERATIONS).length);

    for (const op of taskOps) {
      expect(op.concept).toBe('task');
    }
  });

  it('should return all workflow operations', () => {
    const workflowOps = getOperationsForConcept('workflow');
    expect(workflowOps.length).toBe(Object.keys(WORKFLOW_OPERATIONS).length);

    for (const op of workflowOps) {
      expect(op.concept).toBe('workflow');
    }
  });

  it('should return all playbook operations', () => {
    const playbookOps = getOperationsForConcept('playbook');
    expect(playbookOps.length).toBe(Object.keys(PLAYBOOK_OPERATIONS).length);

    for (const op of playbookOps) {
      expect(op.concept).toBe('playbook');
    }
  });

  it('should return empty array for unknown concept', () => {
    const ops = getOperationsForConcept('unknown');
    expect(ops).toEqual([]);
  });
});

describe('getAllOperationIds', () => {
  it('should return all operation IDs', () => {
    const ids = getAllOperationIds();
    expect(ids.length).toBe(Object.keys(OPERATION_CONTRACTS).length);

    for (const id of ids) {
      expect(OPERATION_CONTRACTS[id]).toBeDefined();
    }
  });
});

describe('getAllConcepts', () => {
  it('should return all concepts', () => {
    const concepts = getAllConcepts();
    expect(concepts).toContain('task');
    expect(concepts).toContain('workflow');
    expect(concepts).toContain('playbook');
  });
});

describe('detectOperation', () => {
  it('should detect task.create from input', () => {
    const inputs = [
      'Create a task for John',
      'Add a new task to review the document',
      'I need to create a task',
    ];

    for (const input of inputs) {
      const result = detectOperation(input);
      expect(result.operationId).toBe('task.create');
      expect(result.confidence).toBeGreaterThan(0);
    }
  });

  it('should detect workflow.create from input', () => {
    // Use exact trigger pattern phrases for reliable detection
    const inputs = [
      'Create workflow for photo shoots',
      'New workflow with multiple stages',
      'workflow for order fulfillment',
    ];

    for (const input of inputs) {
      const result = detectOperation(input);
      expect(result.operationId).toBe('workflow.create');
    }
  });

  it('should detect playbook.create from input', () => {
    const inputs = [
      'Create playbook that runs every Monday',
      'Set up automation for sample arrivals',
    ];

    for (const input of inputs) {
      const result = detectOperation(input);
      expect(result.operationId).toBe('playbook.create');
    }
  });

  it('should detect task.assign from input', () => {
    // Use multiple task.assign patterns to outscore task.create
    // 'reassign' + 'hand off' gives more points than any task.create pattern
    const result = detectOperation('Please reassign this work and hand off to another person');
    expect(result.operationId).toBe('task.assign');
  });

  it('should detect task.reschedule from input', () => {
    const result = detectOperation('Push back the deadline to next week');
    expect(result.operationId).toBe('task.reschedule');
  });

  it('should return null for unrecognized input', () => {
    const result = detectOperation('hello world');
    expect(result.operationId).toBeNull();
    expect(result.confidence).toBe(0);
  });
});

describe('Operation Contract Structure', () => {
  it('should have required fields in all contracts', () => {
    for (const contract of Object.values(OPERATION_CONTRACTS)) {
      // Basic fields
      expect(contract.operationId).toBeDefined();
      expect(contract.version).toBeDefined();
      expect(contract.definition).toBeDefined();
      expect(contract.intent).toBeDefined();
      expect(contract.concept).toBeDefined();
      expect(contract.action).toBeDefined();

      // Slots
      expect(Array.isArray(contract.slots)).toBe(true);
      expect(contract.slots.length).toBeGreaterThan(0);

      // Question library
      expect(Array.isArray(contract.questionLibrary)).toBe(true);

      // State diff hints
      expect(Array.isArray(contract.stateDiffHints)).toBe(true);

      // Examples
      expect(Array.isArray(contract.examples)).toBe(true);

      // Trigger patterns
      expect(Array.isArray(contract.triggerPatterns)).toBe(true);
    }
  });

  it('should have at least one required slot in create operations', () => {
    const createOps = Object.values(OPERATION_CONTRACTS).filter(
      (c) => c.action === 'create'
    );

    for (const contract of createOps) {
      const requiredSlots = contract.slots.filter((s) => s.requiredness === 'required');
      expect(requiredSlots.length).toBeGreaterThan(0);
    }
  });

  it('should have valid slot definitions', () => {
    for (const contract of Object.values(OPERATION_CONTRACTS)) {
      for (const slot of contract.slots) {
        expect(slot.name).toBeDefined();
        expect(slot.meaning).toBeDefined();
        expect(slot.typeHint).toBeDefined();
        expect(['required', 'conditional', 'optional']).toContain(slot.requiredness);
        expect(Array.isArray(slot.examples)).toBe(true);
      }
    }
  });

  it('should have valid question library entries', () => {
    for (const contract of Object.values(OPERATION_CONTRACTS)) {
      for (const q of contract.questionLibrary) {
        expect(q.questionId).toBeDefined();
        expect(q.template).toBeDefined();
        expect(Array.isArray(q.resolvesSlots)).toBe(true);
        expect(['blocking', 'recommended', 'optional']).toContain(q.priority);
        expect(typeof q.priorityOrder).toBe('number');
        expect(q.askWhen).toBeDefined();
        expect(q.rationale).toBeDefined();
      }
    }
  });
});

describe('getOperationContractAsPrompt', () => {
  it('should return formatted prompt for valid operation', () => {
    const prompt = getOperationContractAsPrompt('task.create');

    expect(prompt).toContain('## Operation: task.create');
    expect(prompt).toContain('### Definition');
    expect(prompt).toContain('### Semantic Slots');
    expect(prompt).toContain('### Blocking Questions');
  });

  it('should return empty string for invalid operation', () => {
    const prompt = getOperationContractAsPrompt('invalid.op');
    expect(prompt).toBe('');
  });
});

describe('getOperationContractsAsPrompt', () => {
  it('should combine multiple operation prompts', () => {
    const prompt = getOperationContractsAsPrompt(['task.create', 'task.update']);

    expect(prompt).toContain('task.create');
    expect(prompt).toContain('task.update');
  });

  it('should skip invalid operations', () => {
    const prompt = getOperationContractsAsPrompt(['task.create', 'invalid.op']);

    expect(prompt).toContain('task.create');
    expect(prompt).not.toContain('invalid.op');
  });
});

describe('getBlockingQuestions', () => {
  it('should return blocking questions for operation', () => {
    const questions = getBlockingQuestions('task.create');

    expect(questions.length).toBeGreaterThan(0);
    for (const q of questions) {
      expect(q.priority).toBe('blocking');
    }
  });

  it('should return questions sorted by priority order', () => {
    const questions = getBlockingQuestions('task.create');

    for (let i = 1; i < questions.length; i++) {
      expect(questions[i].priorityOrder).toBeGreaterThanOrEqual(questions[i - 1].priorityOrder);
    }
  });

  it('should return empty array for invalid operation', () => {
    const questions = getBlockingQuestions('invalid.op');
    expect(questions).toEqual([]);
  });
});

describe('getQuestionsForMissingSlots', () => {
  it('should return questions for missing slots', () => {
    const questions = getQuestionsForMissingSlots('task.create', ['task_objective']);

    expect(questions.length).toBeGreaterThan(0);
    expect(questions.some((q) => q.resolvesSlots.includes('task_objective'))).toBe(true);
  });

  it('should return empty array when no slots missing', () => {
    const questions = getQuestionsForMissingSlots('task.create', []);
    expect(questions).toEqual([]);
  });
});

describe('validateSlotValues', () => {
  it('should pass validation for complete slots', () => {
    const result = validateSlotValues('task.create', {
      task_objective: 'Review the document',
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should fail validation for missing required slots', () => {
    const result = validateSlotValues('task.create', {
      owner_ref: 'John',
      // Missing task_objective
    });

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.some((e) => e.slot === 'task_objective')).toBe(true);
  });

  it('should return error for unknown operation', () => {
    const result = validateSlotValues('invalid.op', {});

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe('Task Operations', () => {
  it('should have task.create with required objective slot', () => {
    const contract = TASK_OPERATIONS['task.create'];

    expect(contract).toBeDefined();
    expect(contract.concept).toBe('task');
    expect(contract.action).toBe('create');

    const objectiveSlot = contract.slots.find((s) => s.name === 'task_objective');
    expect(objectiveSlot).toBeDefined();
    expect(objectiveSlot!.requiredness).toBe('required');
  });

  it('should have task.assign with required target and new_owner slots', () => {
    const contract = TASK_OPERATIONS['task.assign'];

    expect(contract).toBeDefined();

    const targetSlot = contract.slots.find((s) => s.name === 'target_task_ref');
    const ownerSlot = contract.slots.find((s) => s.name === 'new_owner_ref');

    expect(targetSlot).toBeDefined();
    expect(targetSlot!.requiredness).toBe('required');
    expect(ownerSlot).toBeDefined();
    expect(ownerSlot!.requiredness).toBe('required');
  });
});

describe('Workflow Operations', () => {
  it('should have workflow.create with stages slot', () => {
    const contract = WORKFLOW_OPERATIONS['workflow.create'];

    expect(contract).toBeDefined();
    expect(contract.concept).toBe('workflow');
    expect(contract.action).toBe('create');

    const nameSlot = contract.slots.find((s) => s.name === 'workflow_name');
    expect(nameSlot).toBeDefined();
    expect(nameSlot!.requiredness).toBe('required');

    const stagesSlot = contract.slots.find((s) => s.name === 'stages_list');
    expect(stagesSlot).toBeDefined();
  });

  it('should have workflow.stage.add operation', () => {
    const contract = WORKFLOW_OPERATIONS['workflow.stage.add'];

    expect(contract).toBeDefined();
    expect(contract.concept).toBe('workflow');
    expect(contract.action).toBe('add');
  });
});

describe('Playbook Operations', () => {
  it('should have playbook.create with trigger slot', () => {
    const contract = PLAYBOOK_OPERATIONS['playbook.create'];

    expect(contract).toBeDefined();
    expect(contract.concept).toBe('playbook');
    expect(contract.action).toBe('create');

    const triggerSlot = contract.slots.find((s) =>
      s.name === 'trigger_type' || s.name === 'trigger_description'
    );
    expect(triggerSlot).toBeDefined();
  });

  it('should have playbook.task_recipe.add operation', () => {
    const contract = PLAYBOOK_OPERATIONS['playbook.task_recipe.add'];

    expect(contract).toBeDefined();
    expect(contract.concept).toBe('playbook');
    expect(contract.action).toBe('add');
  });

  it('should have disambiguation between playbook and task', () => {
    const contract = PLAYBOOK_OPERATIONS['playbook.create'];

    expect(contract.disambiguation).toBeDefined();
    expect(contract.disambiguation!.length).toBeGreaterThan(0);
    expect(contract.disambiguation!.some((d) => d.confusedWith === 'task.create')).toBe(true);
  });
});

describe('Disambiguation', () => {
  it('task.create should have disambiguation with workflow and playbook', () => {
    const contract = TASK_OPERATIONS['task.create'];

    expect(contract.disambiguation).toBeDefined();
    expect(contract.disambiguation!.some((d) => d.confusedWith === 'workflow.create')).toBe(true);
    expect(contract.disambiguation!.some((d) => d.confusedWith.includes('playbook'))).toBe(true);
  });

  it('workflow.create should have disambiguation with task and playbook', () => {
    const contract = WORKFLOW_OPERATIONS['workflow.create'];

    expect(contract.disambiguation).toBeDefined();
    expect(contract.disambiguation!.some((d) => d.confusedWith === 'task.create')).toBe(true);
    expect(contract.disambiguation!.some((d) => d.confusedWith.includes('playbook'))).toBe(true);
  });
});
