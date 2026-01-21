/**
 * Playbook Operation Contracts
 *
 * Defines operation-specific contracts for Playbook operations:
 * - playbook.create: Create a new playbook (automation template)
 * - playbook.update: Update playbook properties
 * - playbook.trigger.set: Configure what triggers the playbook
 * - playbook.task_recipe.add: Add a task recipe to a playbook
 * - playbook.task_recipe.update: Update a task recipe
 */

import type { OperationContract } from './operation-contracts.types';

const now = new Date().toISOString();

// ============================================================================
// playbook.create
// ============================================================================

export const PLAYBOOK_CREATE_CONTRACT: OperationContract = {
  operationId: 'playbook.create',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Create a new playbook - an automation template that generates tasks/workflows when triggered.',

  intent: `A Playbook in Groovy is an automation blueprint that responds to events.

Key characteristics:
- Has TRIGGERS that define when it activates (events, schedules, conditions)
- Contains TASK RECIPES - templates for tasks that get created when triggered
- May spawn WORKFLOW INSTANCES
- Is NOT a live workflow or task - it's a template/recipe

Critical distinction:
- Playbook TASKS are RECIPES, not live tasks
- When a Playbook triggers, it CREATES live tasks from its recipes
- The same Playbook can trigger multiple times, each creating new task instances

Example: "Weekly Maintenance Playbook" triggers every Monday and creates 5 inspection tasks from its recipes.
Example: "Sample Arrival Playbook" triggers when a sample is received and creates QC tasks + starts Sample Review workflow.`,

  concept: 'playbook',
  action: 'create',

  slots: [
    {
      name: 'playbook_name',
      meaning: 'Name of the playbook',
      typeHint: 'text',
      examples: [
        'Weekly Maintenance Playbook',
        'Sample Arrival Handler',
        'Emergency Response Protocol',
      ],
      requiredness: 'required',
      extractionHints: ['After "called", "named"', 'Playbook/protocol names'],
    },
    {
      name: 'playbook_description',
      meaning: 'What this playbook does when triggered',
      typeHint: 'text',
      examples: [
        'Creates inspection tasks for all active equipment',
        'Initiates the sample review process',
      ],
      requiredness: 'optional',
      extractionHints: ['After "that", "which", "to"'],
    },
    {
      name: 'playbook_type',
      meaning: 'Category of playbook',
      typeHint: 'enum',
      examples: ['sop', 'automation', 'protocol', 'checklist', 'template'],
      requiredness: 'optional',
      defaultValue: 'automation',
    },
    {
      name: 'trigger_type',
      meaning: 'Type of trigger (event, schedule, manual)',
      typeHint: 'enum',
      examples: ['event', 'schedule', 'manual', 'condition'],
      requiredness: 'conditional',
      conditionalRule: 'Either trigger_type or trigger_description should be provided',
    },
    {
      name: 'trigger_description',
      meaning: 'Description of what triggers this playbook',
      typeHint: 'text',
      examples: [
        'When a sample arrives at the warehouse',
        'Every Monday at 8am',
        'When inventory drops below threshold',
      ],
      requiredness: 'conditional',
      conditionalRule: 'Needed if trigger_type is not sufficient',
      extractionHints: ['After "when", "triggered by", "on"'],
    },
    {
      name: 'applicable_scope',
      meaning: 'What scope this playbook applies to',
      typeHint: 'text',
      examples: ['All equipment', 'Fashion samples only', 'Production floor A'],
      requiredness: 'optional',
    },
    {
      name: 'owner_ref',
      meaning: 'Who owns/manages this playbook',
      typeHint: 'entity_ref',
      examples: ['Operations team', 'Maintenance manager'],
      requiredness: 'optional',
    },
  ],

  questionLibrary: [
    {
      questionId: 'playbook_create_q_name',
      template: 'What should this playbook be called?',
      resolvesSlots: ['playbook_name'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'playbook_name is missing',
      rationale: 'Playbook needs a name',
    },
    {
      questionId: 'playbook_create_q_trigger',
      template: 'What should trigger this playbook? (event, schedule, or manual)',
      resolvesSlots: ['trigger_type', 'trigger_description'],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'Neither trigger_type nor trigger_description provided',
      suggestedAnswers: ['When an event occurs', 'On a schedule', 'Manual trigger only'],
      rationale: 'Playbook must have a trigger defined',
    },
    {
      questionId: 'playbook_create_q_automation_confirm',
      template:
        'Should this be triggered automatically, or is this a one-time setup? Playbooks are for repeatable automation.',
      resolvesSlots: [],
      priority: 'blocking',
      priorityOrder: 0,
      askWhen:
        'Ambiguous whether user wants a Playbook (automation template) or a one-time Workflow/Task',
      rationale: 'Critical to confirm automation intent',
    },
    {
      questionId: 'playbook_create_q_tasks',
      template: 'What tasks should this playbook create when triggered?',
      resolvesSlots: [],
      priority: 'recommended',
      priorityOrder: 3,
      askWhen: 'No task recipes mentioned',
      rationale: 'Playbooks typically have task recipes',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'Playbook',
      operationType: 'create',
      slotMappings: {
        playbook_name: 'name',
        playbook_description: 'description',
        playbook_type: 'type',
        applicable_scope: 'scope',
        owner_ref: 'owner_id',
      },
    },
    {
      entityType: 'PlaybookTrigger',
      operationType: 'create',
      slotMappings: {
        trigger_type: 'type',
        trigger_description: 'condition',
      },
      notes: 'Creates trigger configuration linked to playbook',
    },
  ],

  examples: [
    {
      exampleId: 'playbook_create_ex_1',
      input: 'Create a playbook that runs every Monday to generate weekly maintenance tasks',
      domain: 'mro',
      expectedSlots: {
        playbook_name: 'Weekly Maintenance Playbook',
        playbook_description: 'generate weekly maintenance tasks',
        trigger_type: 'schedule',
        trigger_description: 'every Monday',
      },
      validationStatus: 'validated',
    },
    {
      exampleId: 'playbook_create_ex_2',
      input: 'Set up an automation for when samples arrive - should create QC tasks',
      domain: 'fashion',
      expectedSlots: {
        playbook_name: 'Sample Arrival Automation',
        trigger_type: 'event',
        trigger_description: 'when samples arrive',
      },
      expectedQuestions: ['What QC tasks should be created?'],
      validationStatus: 'validated',
    },
    {
      exampleId: 'playbook_create_ex_3',
      input: 'Create an emergency response protocol for equipment failures',
      domain: 'mro',
      expectedSlots: {
        playbook_name: 'Emergency Response Protocol',
        playbook_type: 'protocol',
        trigger_type: 'event',
        trigger_description: 'equipment failures',
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'create playbook',
    'new playbook',
    'set up automation',
    'create protocol',
    'when.*happens.*create',
    'every.*create tasks',
    'automate',
    'recurring',
  ],

  disambiguation: [
    {
      confusedWith: 'workflow.create',
      howToDistinguish:
        'A Playbook is automation that CREATES workflows/tasks. A Workflow is the actual process stages.',
    },
    {
      confusedWith: 'task.create',
      howToDistinguish:
        'A Playbook task recipe is a TEMPLATE for future tasks. Use task.create for immediate one-off tasks.',
    },
  ],
};

// ============================================================================
// playbook.update
// ============================================================================

export const PLAYBOOK_UPDATE_CONTRACT: OperationContract = {
  operationId: 'playbook.update',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Update properties of an existing playbook.',

  intent: `Modify playbook-level properties.
Does NOT modify triggers (use playbook.trigger.set) or task recipes (use playbook.task_recipe.update).`,

  concept: 'playbook',
  action: 'update',

  slots: [
    {
      name: 'target_playbook_ref',
      meaning: 'Which playbook to update',
      typeHint: 'entity_ref',
      examples: ['Weekly Maintenance Playbook', 'the sample automation'],
      requiredness: 'required',
    },
    {
      name: 'updated_name',
      meaning: 'New name for the playbook',
      typeHint: 'text',
      examples: ['Bi-Weekly Maintenance'],
      requiredness: 'optional',
    },
    {
      name: 'updated_description',
      meaning: 'New description',
      typeHint: 'text',
      examples: ['Now includes all equipment types'],
      requiredness: 'optional',
    },
    {
      name: 'updated_status',
      meaning: 'Enable/disable the playbook',
      typeHint: 'enum',
      examples: ['active', 'paused', 'archived'],
      requiredness: 'optional',
    },
  ],

  questionLibrary: [
    {
      questionId: 'playbook_update_q_which',
      template: 'Which playbook do you want to update?',
      resolvesSlots: ['target_playbook_ref'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'target_playbook_ref is missing',
      rationale: 'Must identify the playbook',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'Playbook',
      operationType: 'update',
      slotMappings: {
        target_playbook_ref: 'id',
        updated_name: 'name',
        updated_description: 'description',
        updated_status: 'status',
      },
    },
  ],

  examples: [
    {
      exampleId: 'playbook_update_ex_1',
      input: 'Pause the Weekly Maintenance playbook',
      expectedSlots: {
        target_playbook_ref: 'Weekly Maintenance playbook',
        updated_status: 'paused',
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'update playbook',
    'modify playbook',
    'pause playbook',
    'enable playbook',
    'disable playbook',
  ],
};

// ============================================================================
// playbook.trigger.set
// ============================================================================

export const PLAYBOOK_TRIGGER_SET_CONTRACT: OperationContract = {
  operationId: 'playbook.trigger.set',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Configure or update the trigger condition for a playbook.',

  intent: `Set what causes a playbook to activate.

Trigger types:
- EVENT: Triggered by system events (item arrived, status changed, threshold crossed)
- SCHEDULE: Triggered on a schedule (daily, weekly, cron expression)
- MANUAL: Only triggered by user action
- CONDITION: Triggered when a condition becomes true`,

  concept: 'playbook',
  action: 'trigger',

  slots: [
    {
      name: 'target_playbook_ref',
      meaning: 'Which playbook to configure trigger for',
      typeHint: 'entity_ref',
      examples: ['Weekly Maintenance Playbook', 'Sample Arrival Handler'],
      requiredness: 'required',
    },
    {
      name: 'trigger_type',
      meaning: 'Type of trigger',
      typeHint: 'enum',
      examples: ['event', 'schedule', 'manual', 'condition'],
      requiredness: 'required',
    },
    {
      name: 'event_name',
      meaning: 'For event triggers: which event',
      typeHint: 'text',
      examples: ['sample.arrived', 'equipment.alarm', 'order.placed'],
      requiredness: 'conditional',
      conditionalRule: 'Required if trigger_type is event',
    },
    {
      name: 'schedule_expression',
      meaning: 'For schedule triggers: the schedule',
      typeHint: 'text',
      examples: ['every Monday at 8am', '0 8 * * MON', 'daily at 6pm'],
      requiredness: 'conditional',
      conditionalRule: 'Required if trigger_type is schedule',
    },
    {
      name: 'condition_expression',
      meaning: 'For condition triggers: the condition',
      typeHint: 'text',
      examples: ['inventory < 100', 'overdue_tasks > 5'],
      requiredness: 'conditional',
      conditionalRule: 'Required if trigger_type is condition',
    },
    {
      name: 'filter_criteria',
      meaning: 'Additional filter for when trigger applies',
      typeHint: 'text',
      examples: ['only for production equipment', 'fashion domain only'],
      requiredness: 'optional',
    },
  ],

  questionLibrary: [
    {
      questionId: 'playbook_trigger_q_playbook',
      template: 'Which playbook should this trigger be set for?',
      resolvesSlots: ['target_playbook_ref'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'target_playbook_ref is missing',
      rationale: 'Must identify the playbook',
    },
    {
      questionId: 'playbook_trigger_q_type',
      template: 'What type of trigger? (event, schedule, manual, or condition)',
      resolvesSlots: ['trigger_type'],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'trigger_type is missing',
      suggestedAnswers: ['Event-based', 'Scheduled', 'Manual only', 'Condition-based'],
      rationale: 'Trigger type determines required fields',
    },
    {
      questionId: 'playbook_trigger_q_event',
      template: 'Which event should trigger this playbook?',
      resolvesSlots: ['event_name'],
      priority: 'blocking',
      priorityOrder: 3,
      askWhen: 'trigger_type is event and event_name is missing',
      rationale: 'Event trigger needs event name',
    },
    {
      questionId: 'playbook_trigger_q_schedule',
      template: 'What schedule? (e.g., "every Monday at 8am", "daily")',
      resolvesSlots: ['schedule_expression'],
      priority: 'blocking',
      priorityOrder: 3,
      askWhen: 'trigger_type is schedule and schedule_expression is missing',
      rationale: 'Schedule trigger needs schedule',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'PlaybookTrigger',
      operationType: 'update',
      slotMappings: {
        target_playbook_ref: 'playbook_id',
        trigger_type: 'type',
        event_name: 'event_name',
        schedule_expression: 'schedule',
        condition_expression: 'condition',
        filter_criteria: 'filter',
      },
    },
  ],

  examples: [
    {
      exampleId: 'playbook_trigger_ex_1',
      input: 'Set the Weekly Maintenance playbook to trigger every Monday at 8am',
      expectedSlots: {
        target_playbook_ref: 'Weekly Maintenance playbook',
        trigger_type: 'schedule',
        schedule_expression: 'every Monday at 8am',
      },
      validationStatus: 'validated',
    },
    {
      exampleId: 'playbook_trigger_ex_2',
      input: 'Make the Sample Handler trigger when samples arrive',
      expectedSlots: {
        target_playbook_ref: 'Sample Handler',
        trigger_type: 'event',
        event_name: 'sample.arrived',
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'set trigger',
    'trigger when',
    'run every',
    'schedule playbook',
    'activate when',
    'fire when',
  ],
};

// ============================================================================
// playbook.task_recipe.add
// ============================================================================

export const PLAYBOOK_TASK_RECIPE_ADD_CONTRACT: OperationContract = {
  operationId: 'playbook.task_recipe.add',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Add a task recipe to a playbook - a template for tasks created when the playbook triggers.',

  intent: `A Task Recipe is NOT a live task. It is a TEMPLATE.

When the playbook triggers:
1. Each task recipe generates a live task
2. The recipe's template values become the task's properties
3. Variables in the recipe (like {trigger.item_name}) are resolved at runtime

Task recipes can have:
- Template objective (with variables)
- Default assignee rules
- Relative deadlines (e.g., "2 days after trigger")
- Dependencies on other recipes in the playbook`,

  concept: 'playbook',
  action: 'add',

  slots: [
    {
      name: 'target_playbook_ref',
      meaning: 'Which playbook to add the recipe to',
      typeHint: 'entity_ref',
      examples: ['Weekly Maintenance Playbook', 'Sample Arrival Handler'],
      requiredness: 'required',
    },
    {
      name: 'recipe_title',
      meaning: 'Title for tasks created from this recipe',
      typeHint: 'text',
      examples: [
        'Inspect {equipment_name}',
        'QC Check for {sample_id}',
        'Weekly safety review',
      ],
      requiredness: 'required',
      extractionHints: ['Task name/title', 'May include {variable} placeholders'],
    },
    {
      name: 'recipe_objective',
      meaning: 'Objective/description for generated tasks',
      typeHint: 'text',
      examples: [
        'Perform routine inspection of {equipment_name} per maintenance schedule',
        'Complete QC checklist for incoming sample',
      ],
      requiredness: 'optional',
    },
    {
      name: 'recipe_assignee_rule',
      meaning: 'How to assign generated tasks',
      typeHint: 'text',
      examples: [
        'Maintenance team',
        'equipment owner',
        'round-robin from QC pool',
        '{trigger.requester}',
      ],
      requiredness: 'optional',
      extractionHints: ['After "assigned to", "for"'],
    },
    {
      name: 'recipe_deadline_rule',
      meaning: 'When generated tasks are due (relative to trigger)',
      typeHint: 'text',
      examples: ['2 days after trigger', 'end of week', 'same day'],
      requiredness: 'optional',
      extractionHints: ['Relative time expressions'],
    },
    {
      name: 'recipe_priority',
      meaning: 'Default priority for generated tasks',
      typeHint: 'enum',
      examples: ['high', 'medium', 'low'],
      requiredness: 'optional',
      defaultValue: 'medium',
    },
    {
      name: 'depends_on_recipe',
      meaning: 'Other recipes this one depends on (must complete first)',
      typeHint: 'entity_ref',
      examples: ['Initial inspection recipe', 'the first task'],
      requiredness: 'optional',
    },
  ],

  questionLibrary: [
    {
      questionId: 'playbook_recipe_q_playbook',
      template: 'Which playbook should this task recipe be added to?',
      resolvesSlots: ['target_playbook_ref'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'target_playbook_ref is missing',
      rationale: 'Must identify the playbook',
    },
    {
      questionId: 'playbook_recipe_q_title',
      template: 'What should the generated tasks be titled?',
      resolvesSlots: ['recipe_title'],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'recipe_title is missing',
      rationale: 'Task recipe needs a title template',
    },
    {
      questionId: 'playbook_recipe_q_assignee',
      template: 'Who should the generated tasks be assigned to?',
      resolvesSlots: ['recipe_assignee_rule'],
      priority: 'recommended',
      priorityOrder: 3,
      askWhen: 'recipe_assignee_rule is missing',
      suggestedAnswers: ['Assign to me', 'Assign to team', 'Assign at runtime'],
      rationale: 'Assignment improves task actionability',
    },
    {
      questionId: 'playbook_recipe_q_deadline',
      template: 'When should generated tasks be due? (relative to trigger time)',
      resolvesSlots: ['recipe_deadline_rule'],
      priority: 'optional',
      priorityOrder: 4,
      askWhen: 'recipe_deadline_rule is missing',
      suggestedAnswers: ['Same day', 'Within 2 days', 'End of week', 'No deadline'],
      rationale: 'Deadlines help prioritization',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'PlaybookTaskRecipe',
      operationType: 'create',
      slotMappings: {
        recipe_title: 'title_template',
        recipe_objective: 'objective_template',
        recipe_assignee_rule: 'assignee_rule',
        recipe_deadline_rule: 'deadline_rule',
        recipe_priority: 'priority',
      },
    },
    {
      entityType: 'Playbook',
      operationType: 'link',
      slotMappings: {
        target_playbook_ref: 'playbook_id',
      },
      notes: 'Links recipe to playbook',
    },
  ],

  examples: [
    {
      exampleId: 'playbook_recipe_ex_1',
      input:
        'Add a task recipe to Weekly Maintenance: "Inspect {equipment_name}" assigned to maintenance team, due within 2 days',
      expectedSlots: {
        target_playbook_ref: 'Weekly Maintenance',
        recipe_title: 'Inspect {equipment_name}',
        recipe_assignee_rule: 'maintenance team',
        recipe_deadline_rule: 'within 2 days',
      },
      validationStatus: 'validated',
    },
    {
      exampleId: 'playbook_recipe_ex_2',
      input: 'The Sample Handler should create a "QC Check" task when triggered',
      expectedSlots: {
        target_playbook_ref: 'Sample Handler',
        recipe_title: 'QC Check',
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'add task recipe',
    'add task to playbook',
    'playbook should create',
    'when triggered create',
    'generate task',
  ],

  disambiguation: [
    {
      confusedWith: 'task.create',
      howToDistinguish:
        'task.create creates a LIVE task now. playbook.task_recipe.add creates a TEMPLATE for future tasks.',
    },
  ],
};

// ============================================================================
// playbook.task_recipe.update
// ============================================================================

export const PLAYBOOK_TASK_RECIPE_UPDATE_CONTRACT: OperationContract = {
  operationId: 'playbook.task_recipe.update',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Update an existing task recipe in a playbook.',

  intent: `Modify the template properties of a task recipe.
Changes affect FUTURE generated tasks, not already-created tasks.`,

  concept: 'playbook',
  action: 'update',

  slots: [
    {
      name: 'target_playbook_ref',
      meaning: 'Which playbook contains the recipe',
      typeHint: 'entity_ref',
      examples: ['Weekly Maintenance Playbook'],
      requiredness: 'required',
    },
    {
      name: 'target_recipe_ref',
      meaning: 'Which recipe to update',
      typeHint: 'entity_ref',
      examples: ['the inspection recipe', 'QC Check recipe'],
      requiredness: 'required',
    },
    {
      name: 'updated_title',
      meaning: 'New title template',
      typeHint: 'text',
      examples: ['Full Inspection of {equipment_name}'],
      requiredness: 'optional',
    },
    {
      name: 'updated_assignee_rule',
      meaning: 'New assignee rule',
      typeHint: 'text',
      examples: ['QC team instead of maintenance'],
      requiredness: 'optional',
    },
    {
      name: 'updated_deadline_rule',
      meaning: 'New deadline rule',
      typeHint: 'text',
      examples: ['same day instead of 2 days'],
      requiredness: 'optional',
    },
  ],

  questionLibrary: [
    {
      questionId: 'playbook_recipe_update_q_playbook',
      template: 'Which playbook contains the recipe you want to update?',
      resolvesSlots: ['target_playbook_ref'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'target_playbook_ref is missing',
      rationale: 'Must identify the playbook',
    },
    {
      questionId: 'playbook_recipe_update_q_recipe',
      template: 'Which task recipe do you want to update?',
      resolvesSlots: ['target_recipe_ref'],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'target_recipe_ref is missing',
      rationale: 'Must identify the recipe',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'PlaybookTaskRecipe',
      operationType: 'update',
      slotMappings: {
        target_recipe_ref: 'id',
        updated_title: 'title_template',
        updated_assignee_rule: 'assignee_rule',
        updated_deadline_rule: 'deadline_rule',
      },
    },
  ],

  examples: [
    {
      exampleId: 'playbook_recipe_update_ex_1',
      input:
        'Change the inspection recipe in Weekly Maintenance to be due same day instead of 2 days',
      expectedSlots: {
        target_playbook_ref: 'Weekly Maintenance',
        target_recipe_ref: 'inspection recipe',
        updated_deadline_rule: 'same day',
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'update recipe',
    'modify task recipe',
    'change recipe',
    'update the task in playbook',
  ],
};

// ============================================================================
// Export all Playbook operations
// ============================================================================

export const PLAYBOOK_OPERATIONS: Record<string, OperationContract> = {
  'playbook.create': PLAYBOOK_CREATE_CONTRACT,
  'playbook.update': PLAYBOOK_UPDATE_CONTRACT,
  'playbook.trigger.set': PLAYBOOK_TRIGGER_SET_CONTRACT,
  'playbook.task_recipe.add': PLAYBOOK_TASK_RECIPE_ADD_CONTRACT,
  'playbook.task_recipe.update': PLAYBOOK_TASK_RECIPE_UPDATE_CONTRACT,
};
