/**
 * Task Operation Contracts
 *
 * Defines operation-specific contracts for Task operations:
 * - task.create: Create a new task
 * - task.update: Update an existing task
 * - task.assign: Assign a task to someone
 * - task.reschedule: Change task timing/deadline
 */

import type { OperationContract } from './operation-contracts.types';

const now = new Date().toISOString();

// ============================================================================
// task.create
// ============================================================================

export const TASK_CREATE_CONTRACT: OperationContract = {
  operationId: 'task.create',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Create a new standalone task - a single, actionable unit of work.',

  intent: `A Task in Groovy is a one-off, atomic work item. It has:
- A clear objective (what needs to be done)
- An optional owner/assignee
- An optional deadline
- An optional definition of done
- Optional context linking it to a workflow, project, or campaign

Tasks are NOT repeatable templates (use Playbook for that).
Tasks are NOT multi-stage processes (use Workflow for that).
A Task is live and trackable once created.`,

  concept: 'task',
  action: 'create',

  slots: [
    {
      name: 'task_objective',
      meaning: 'What needs to be accomplished - the core action or goal',
      typeHint: 'text',
      examples: [
        'Review the tech pack for Style 1234',
        'Fix the conveyor belt motor',
        'Approve the sample before Friday',
      ],
      requiredness: 'required',
      extractionHints: [
        'Look for verb phrases describing actions',
        'After "create task to", "need to", "please"',
        'Imperative statements',
      ],
    },
    {
      name: 'task_title',
      meaning: 'Short title for the task (derived from objective if not explicit)',
      typeHint: 'text',
      examples: ['Review Tech Pack', 'Fix Motor', 'Sample Approval'],
      requiredness: 'optional',
      extractionHints: ['If user says "called" or "titled"'],
      defaultValue: '[Derived from task_objective]',
    },
    {
      name: 'definition_of_done',
      meaning: 'What marks this task as complete - acceptance criteria',
      typeHint: 'text',
      examples: [
        'Tech pack marked approved in system',
        'Motor running at spec RPM',
        'Sign-off email received',
      ],
      requiredness: 'optional',
      extractionHints: [
        'After "done when", "complete when", "finished if"',
        'Acceptance criteria language',
      ],
    },
    {
      name: 'owner_ref',
      meaning: 'Who is responsible for this task',
      typeHint: 'entity_ref',
      examples: ['John', 'the design team', 'maintenance crew', '@john.doe'],
      requiredness: 'optional',
      extractionHints: [
        'After "assign to", "for", "owned by"',
        'Person names, team names, @-mentions',
      ],
    },
    {
      name: 'due_date',
      meaning: 'When this task should be completed',
      typeHint: 'datetime',
      examples: ['by Friday', 'end of day', 'before the sample deadline', '2024-03-15'],
      requiredness: 'optional',
      extractionHints: [
        'Temporal expressions after "by", "before", "due"',
        'Relative dates (tomorrow, next week)',
      ],
    },
    {
      name: 'priority',
      meaning: 'How urgent this task is',
      typeHint: 'enum',
      examples: ['critical', 'high', 'medium', 'low', 'urgent'],
      requiredness: 'optional',
      extractionHints: [
        'Urgency words: "urgent", "ASAP", "when you can"',
        'Priority markers: "high priority", "P0"',
      ],
      defaultValue: 'medium',
    },
    {
      name: 'context_workflow_ref',
      meaning: 'Link to a workflow this task belongs to',
      typeHint: 'entity_ref',
      examples: ['Sample Approval Workflow', 'the dyeing process'],
      requiredness: 'optional',
      extractionHints: ['After "part of", "in the", "for the ... workflow"'],
    },
    {
      name: 'context_project_ref',
      meaning: 'Link to a project this task belongs to',
      typeHint: 'entity_ref',
      examples: ['Project Alpha', 'the Q2 collection'],
      requiredness: 'optional',
      extractionHints: ['After "for project", "in project"'],
    },
    {
      name: 'notes',
      meaning: 'Additional context or instructions',
      typeHint: 'text',
      examples: ['Client will visit Thursday', 'Use the new template'],
      requiredness: 'optional',
      extractionHints: ['Context clauses starting with "because", "note that"'],
    },
  ],

  questionLibrary: [
    {
      questionId: 'task_create_q_objective',
      template: 'What specifically needs to be done?',
      resolvesSlots: ['task_objective'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'task_objective is missing or too vague to be actionable',
      rationale: 'A task must have a clear objective to be useful',
    },
    {
      questionId: 'task_create_q_assignee',
      template: 'Who should work on this task?',
      resolvesSlots: ['owner_ref'],
      priority: 'recommended',
      priorityOrder: 2,
      askWhen: 'owner_ref is missing and context does not imply the current user',
      suggestedAnswers: ['Me', 'Assign later'],
      rationale: 'Tasks are more actionable with an owner',
    },
    {
      questionId: 'task_create_q_deadline',
      template: 'When does this need to be completed?',
      resolvesSlots: ['due_date'],
      priority: 'optional',
      priorityOrder: 3,
      askWhen: 'due_date is missing and task seems time-sensitive',
      suggestedAnswers: ['No deadline', 'End of week', 'End of day'],
      rationale: 'Deadlines help prioritize work',
    },
    {
      questionId: 'task_create_q_priority',
      template: 'How urgent is this?',
      resolvesSlots: ['priority'],
      priority: 'optional',
      priorityOrder: 4,
      askWhen: 'priority is missing and context contains urgency signals',
      suggestedAnswers: ['Critical', 'High', 'Medium', 'Low'],
      rationale: 'Priority helps with task triage',
    },
    {
      questionId: 'task_create_q_workflow_link',
      template: 'Should this task be linked to a workflow?',
      resolvesSlots: ['context_workflow_ref'],
      priority: 'optional',
      priorityOrder: 5,
      askWhen: 'context mentions a workflow or process but reference is ambiguous',
      rationale: 'Linking to workflow provides context and tracking',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'Task',
      operationType: 'create',
      slotMappings: {
        task_objective: 'objective',
        task_title: 'title',
        definition_of_done: 'definition_of_done',
        owner_ref: 'owner_id',
        due_date: 'due_date',
        priority: 'priority',
        notes: 'notes',
      },
      notes: 'Creates a new Task entity with the extracted values',
    },
    {
      entityType: 'Task',
      operationType: 'link',
      slotMappings: {
        context_workflow_ref: 'workflow_id',
        context_project_ref: 'project_id',
      },
      notes: 'If context refs provided, link task to workflow/project',
    },
  ],

  examples: [
    {
      exampleId: 'task_create_ex_1',
      input: 'Create a task for John to review the tech pack by Friday',
      domain: 'fashion',
      expectedSlots: {
        task_objective: 'review the tech pack',
        owner_ref: 'John',
        due_date: 'Friday',
      },
      validationStatus: 'validated',
      notes: 'Simple task with assignee and deadline',
    },
    {
      exampleId: 'task_create_ex_2',
      input: 'Need to fix the conveyor belt - urgent',
      domain: 'mro',
      expectedSlots: {
        task_objective: 'fix the conveyor belt',
        priority: 'critical',
      },
      validationStatus: 'validated',
      notes: 'Task with urgency marker but no assignee',
    },
    {
      exampleId: 'task_create_ex_3',
      input: 'Approve the dye lot sample before the customer visit Thursday',
      domain: 'fashion',
      expectedSlots: {
        task_objective: 'approve the dye lot sample',
        due_date: 'before Thursday',
        notes: 'customer visit Thursday',
      },
      validationStatus: 'validated',
      notes: 'Task with implicit deadline from context',
    },
  ],

  triggerPatterns: [
    'create task',
    'add task',
    'new task',
    'make a task',
    'task to',
    'need to',
    'please',
    'can you',
    'i want to',
  ],

  disambiguation: [
    {
      confusedWith: 'workflow.create',
      howToDistinguish:
        'A Task is a single action. If user describes multiple stages or a repeatable process, that is a Workflow.',
    },
    {
      confusedWith: 'playbook.task_recipe.add',
      howToDistinguish:
        'A Task is live and immediate. A Playbook task recipe is a template that generates tasks when triggered.',
    },
  ],
};

// ============================================================================
// task.update
// ============================================================================

export const TASK_UPDATE_CONTRACT: OperationContract = {
  operationId: 'task.update',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Update properties of an existing task.',

  intent: `Modify one or more properties of a task that already exists.
This includes changing the objective, notes, definition of done, or status.
Does NOT include changing assignee (use task.assign) or deadline (use task.reschedule).`,

  concept: 'task',
  action: 'update',

  slots: [
    {
      name: 'target_task_ref',
      meaning: 'Which task to update',
      typeHint: 'entity_ref',
      examples: ['task 123', 'the tech pack review task', 'my last task'],
      requiredness: 'required',
      extractionHints: [
        'Task ID reference',
        'Descriptive reference to a task',
        'Relative reference like "the task", "that task"',
      ],
    },
    {
      name: 'updated_objective',
      meaning: 'New objective text (if changing)',
      typeHint: 'text',
      examples: ['review ALL tech packs, not just the first one'],
      requiredness: 'optional',
      extractionHints: ['After "change to", "should be", "update to"'],
    },
    {
      name: 'updated_notes',
      meaning: 'New or additional notes',
      typeHint: 'text',
      examples: ['Client requested rush delivery'],
      requiredness: 'optional',
      extractionHints: ['After "add note", "note that"'],
    },
    {
      name: 'updated_status',
      meaning: 'New status for the task',
      typeHint: 'enum',
      examples: ['in_progress', 'completed', 'blocked', 'on_hold'],
      requiredness: 'optional',
      extractionHints: ['Status words: "mark as", "set to", "done", "complete"'],
    },
    {
      name: 'updated_priority',
      meaning: 'New priority level',
      typeHint: 'enum',
      examples: ['critical', 'high', 'medium', 'low'],
      requiredness: 'optional',
      extractionHints: ['Priority words after "change priority"'],
    },
  ],

  questionLibrary: [
    {
      questionId: 'task_update_q_which_task',
      template: 'Which task do you want to update?',
      resolvesSlots: ['target_task_ref'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'target_task_ref is missing or ambiguous',
      rationale: 'Must identify the task to update it',
    },
    {
      questionId: 'task_update_q_what_change',
      template: 'What would you like to change about this task?',
      resolvesSlots: [
        'updated_objective',
        'updated_notes',
        'updated_status',
        'updated_priority',
      ],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'No update fields specified',
      rationale: 'Need to know what to change',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'Task',
      operationType: 'update',
      slotMappings: {
        target_task_ref: 'id',
        updated_objective: 'objective',
        updated_notes: 'notes',
        updated_status: 'status',
        updated_priority: 'priority',
      },
    },
  ],

  examples: [
    {
      exampleId: 'task_update_ex_1',
      input: 'Mark task 123 as completed',
      expectedSlots: {
        target_task_ref: 'task 123',
        updated_status: 'completed',
      },
      validationStatus: 'validated',
    },
    {
      exampleId: 'task_update_ex_2',
      input: 'Add a note to the tech pack review: client requested changes',
      domain: 'fashion',
      expectedSlots: {
        target_task_ref: 'tech pack review',
        updated_notes: 'client requested changes',
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'update task',
    'change task',
    'modify task',
    'mark task',
    'mark as',
    'set status',
    'add note',
  ],
};

// ============================================================================
// task.assign
// ============================================================================

export const TASK_ASSIGN_CONTRACT: OperationContract = {
  operationId: 'task.assign',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Assign or reassign a task to a person or team.',

  intent: `Change who is responsible for a task.
This is specifically for ownership changes, not general updates.
Can be used to assign an unassigned task or reassign from one person to another.`,

  concept: 'task',
  action: 'assign',

  slots: [
    {
      name: 'target_task_ref',
      meaning: 'Which task to assign',
      typeHint: 'entity_ref',
      examples: ['task 456', 'the sample review', 'all my open tasks'],
      requiredness: 'required',
    },
    {
      name: 'new_owner_ref',
      meaning: 'Who to assign the task to',
      typeHint: 'entity_ref',
      examples: ['Sarah', 'the QC team', '@john.doe'],
      requiredness: 'required',
      extractionHints: ['After "to", "assign to"'],
    },
    {
      name: 'reassignment_reason',
      meaning: 'Why the reassignment is happening',
      typeHint: 'text',
      examples: ["I'm going on vacation", 'They have more bandwidth'],
      requiredness: 'optional',
      extractionHints: ['After "because"'],
    },
    {
      name: 'notify_original_owner',
      meaning: 'Whether to notify the current owner',
      typeHint: 'enum',
      examples: ['yes', 'no'],
      requiredness: 'optional',
      defaultValue: 'yes',
    },
  ],

  questionLibrary: [
    {
      questionId: 'task_assign_q_which_task',
      template: 'Which task do you want to reassign?',
      resolvesSlots: ['target_task_ref'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'target_task_ref is missing',
      rationale: 'Must identify the task',
    },
    {
      questionId: 'task_assign_q_to_whom',
      template: 'Who should this task be assigned to?',
      resolvesSlots: ['new_owner_ref'],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'new_owner_ref is missing',
      rationale: 'Must know the new owner',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'Task',
      operationType: 'update',
      slotMappings: {
        target_task_ref: 'id',
        new_owner_ref: 'owner_id',
      },
    },
  ],

  examples: [
    {
      exampleId: 'task_assign_ex_1',
      input: 'Reassign task 456 to Sarah',
      expectedSlots: {
        target_task_ref: 'task 456',
        new_owner_ref: 'Sarah',
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'assign task',
    'reassign',
    'give task to',
    'transfer task',
    'hand off',
    'delegate',
  ],
};

// ============================================================================
// task.reschedule
// ============================================================================

export const TASK_RESCHEDULE_CONTRACT: OperationContract = {
  operationId: 'task.reschedule',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Change the deadline or timing of a task.',

  intent: `Modify when a task is due.
This is specifically for timing changes, not general updates.
Can move deadline forward, back, or to a specific date.`,

  concept: 'task',
  action: 'reschedule',

  slots: [
    {
      name: 'target_task_ref',
      meaning: 'Which task to reschedule',
      typeHint: 'entity_ref',
      examples: ['task 789', 'the client meeting prep'],
      requiredness: 'required',
    },
    {
      name: 'new_due_date',
      meaning: 'The new deadline',
      typeHint: 'datetime',
      examples: ['next Monday', 'March 20', 'end of month'],
      requiredness: 'required',
      extractionHints: ['After "to", "move to", "push to"'],
    },
    {
      name: 'reschedule_reason',
      meaning: 'Why rescheduling',
      typeHint: 'text',
      examples: ['Dependencies delayed', 'Client requested more time'],
      requiredness: 'optional',
    },
  ],

  questionLibrary: [
    {
      questionId: 'task_reschedule_q_which',
      template: 'Which task do you want to reschedule?',
      resolvesSlots: ['target_task_ref'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'target_task_ref is missing',
      rationale: 'Must identify the task',
    },
    {
      questionId: 'task_reschedule_q_when',
      template: 'When should this task now be due?',
      resolvesSlots: ['new_due_date'],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'new_due_date is missing',
      rationale: 'Must know the new deadline',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'Task',
      operationType: 'update',
      slotMappings: {
        target_task_ref: 'id',
        new_due_date: 'due_date',
      },
    },
  ],

  examples: [
    {
      exampleId: 'task_reschedule_ex_1',
      input: 'Push the sample review to next week',
      domain: 'fashion',
      expectedSlots: {
        target_task_ref: 'sample review',
        new_due_date: 'next week',
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'reschedule',
    'push back',
    'move deadline',
    'change due date',
    'extend deadline',
    'postpone',
  ],
};

// ============================================================================
// Export all Task operations
// ============================================================================

export const TASK_OPERATIONS: Record<string, OperationContract> = {
  'task.create': TASK_CREATE_CONTRACT,
  'task.update': TASK_UPDATE_CONTRACT,
  'task.assign': TASK_ASSIGN_CONTRACT,
  'task.reschedule': TASK_RESCHEDULE_CONTRACT,
};
