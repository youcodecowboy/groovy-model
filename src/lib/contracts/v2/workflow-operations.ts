/**
 * Workflow Operation Contracts
 *
 * Defines operation-specific contracts for Workflow operations:
 * - workflow.create: Create a new workflow definition
 * - workflow.update: Update workflow properties
 * - workflow.stage.add: Add a stage to a workflow
 * - workflow.stage.update: Update a stage
 * - workflow.stage.io.set: Set inputs/outputs/dependencies for a stage
 */

import type { OperationContract } from './operation-contracts.types';

const now = new Date().toISOString();

// ============================================================================
// workflow.create
// ============================================================================

export const WORKFLOW_CREATE_CONTRACT: OperationContract = {
  operationId: 'workflow.create',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Create a new workflow - a multi-stage, repeatable process.',

  intent: `A Workflow in Groovy is a multi-stage process that defines HOW work flows through stages.

Key characteristics:
- Has ordered stages (steps) that work moves through
- Each stage can have inputs, outputs, and dependencies
- Can be instantiated multiple times (each instance tracks one item through the process)
- Has an overall purpose and trigger condition

Workflows are NOT:
- Single tasks (use Task for one-off work)
- Automation templates (use Playbook for event-driven automation)
- Just a list of tasks (stages have inputs/outputs/transitions)

Example: "Wash Bin Dispatch" is a workflow with stages: Scan → Sort → Wash → Dry → QC`,

  concept: 'workflow',
  action: 'create',

  slots: [
    {
      name: 'workflow_name',
      meaning: 'The name/title of the workflow',
      typeHint: 'text',
      examples: ['Sample Approval Process', 'Equipment Maintenance', 'Wash Bin Dispatch'],
      requiredness: 'required',
      extractionHints: [
        'Noun phrase describing the process',
        'After "called", "named"',
        'Process name patterns',
      ],
    },
    {
      name: 'workflow_purpose',
      meaning: 'What this workflow accomplishes',
      typeHint: 'text',
      examples: [
        'To streamline sample approvals from design to production',
        'To ensure equipment is maintained on schedule',
      ],
      requiredness: 'conditional',
      conditionalRule: 'Required if not obvious from workflow_name',
      extractionHints: ['After "for", "to", "purpose is"'],
    },
    {
      name: 'stages_list',
      meaning: 'The stages/steps in order',
      typeHint: 'list',
      examples: [
        'Design Review, Sample Creation, QC Check, Final Approval',
        'Intake, Triage, Repair, Test, Release',
      ],
      requiredness: 'conditional',
      conditionalRule: 'Either stages_list or stages_count is needed',
      extractionHints: [
        'Comma-separated list of steps',
        'Numbered steps',
        'After "stages:", "steps:"',
      ],
    },
    {
      name: 'stages_count',
      meaning: 'Number of stages if not listing them',
      typeHint: 'number',
      examples: ['5', '3 stages', 'about 4 steps'],
      requiredness: 'conditional',
      conditionalRule: 'Needed if stages_list not provided',
      extractionHints: ['Number before "stages" or "steps"'],
    },
    {
      name: 'trigger_condition',
      meaning: 'What starts an instance of this workflow',
      typeHint: 'text',
      examples: [
        'When a new order is placed',
        'When a bin arrives at the station',
        'Manual trigger',
      ],
      requiredness: 'optional',
      extractionHints: ['After "when", "triggered by", "starts when"'],
    },
    {
      name: 'owner_team_ref',
      meaning: 'Which team/department owns this workflow',
      typeHint: 'entity_ref',
      examples: ['Production team', 'Maintenance department', 'Design'],
      requiredness: 'optional',
      extractionHints: ['After "owned by", "managed by"'],
    },
    {
      name: 'expected_duration',
      meaning: 'How long the workflow typically takes end-to-end',
      typeHint: 'text',
      examples: ['2-3 days', 'about a week', '4 hours'],
      requiredness: 'optional',
      extractionHints: ['Duration expressions'],
    },
  ],

  questionLibrary: [
    {
      questionId: 'workflow_create_q_name',
      template: 'What should this workflow be called?',
      resolvesSlots: ['workflow_name'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'workflow_name is missing',
      rationale: 'Workflow needs a name for identification',
    },
    {
      questionId: 'workflow_create_q_stages',
      template:
        'What are the main stages of this workflow? (You can list them or tell me how many)',
      resolvesSlots: ['stages_list', 'stages_count'],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'Neither stages_list nor stages_count is provided',
      rationale: 'A workflow must have defined stages',
    },
    {
      questionId: 'workflow_create_q_purpose',
      template: 'What does this workflow accomplish?',
      resolvesSlots: ['workflow_purpose'],
      priority: 'recommended',
      priorityOrder: 3,
      askWhen: 'workflow_purpose missing and not obvious from name',
      rationale: 'Purpose helps users understand when to use this workflow',
    },
    {
      questionId: 'workflow_create_q_trigger',
      template: 'What triggers this workflow to start?',
      resolvesSlots: ['trigger_condition'],
      priority: 'optional',
      priorityOrder: 4,
      askWhen: 'trigger_condition missing',
      suggestedAnswers: ['Manual start', 'When a new item arrives', 'On schedule'],
      rationale: 'Trigger helps with workflow automation',
    },
    {
      questionId: 'workflow_create_q_repeatable',
      template:
        'Is this a repeatable process or a one-time sequence of tasks? If repeatable, describe when it repeats.',
      resolvesSlots: [],
      priority: 'blocking',
      priorityOrder: 0,
      askWhen:
        'Ambiguous whether user wants a Workflow (repeatable process) or just a sequence of Tasks',
      rationale: 'Critical to disambiguate Workflow vs Task sequence',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'Workflow',
      operationType: 'create',
      slotMappings: {
        workflow_name: 'name',
        workflow_purpose: 'description',
        trigger_condition: 'trigger',
        owner_team_ref: 'owner_team_id',
        expected_duration: 'expected_duration',
      },
      notes: 'Creates the Workflow entity',
    },
    {
      entityType: 'WorkflowStage',
      operationType: 'create',
      slotMappings: {
        stages_list: 'stage_names',
      },
      notes: 'If stages_list provided, creates Stage entities for each',
    },
  ],

  examples: [
    {
      exampleId: 'workflow_create_ex_1',
      input: 'Create a workflow for photo shoots with 5 stages',
      domain: 'fashion',
      expectedSlots: {
        workflow_name: 'Photo Shoot Workflow',
        workflow_purpose: 'for photo shoots',
        stages_count: 5,
      },
      expectedQuestions: ['What are the 5 stages?'],
      validationStatus: 'validated',
    },
    {
      exampleId: 'workflow_create_ex_2',
      input:
        'I need a process for handling equipment breakdowns: Report, Triage, Repair, Test, Release',
      domain: 'mro',
      expectedSlots: {
        workflow_name: 'Equipment Breakdown Process',
        workflow_purpose: 'handling equipment breakdowns',
        stages_list: ['Report', 'Triage', 'Repair', 'Test', 'Release'],
      },
      validationStatus: 'validated',
    },
    {
      exampleId: 'workflow_create_ex_3',
      input: 'Set up a Sample Approval workflow triggered when new samples arrive',
      domain: 'fashion',
      expectedSlots: {
        workflow_name: 'Sample Approval',
        trigger_condition: 'when new samples arrive',
      },
      expectedQuestions: ['What are the stages of this workflow?'],
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'create workflow',
    'new workflow',
    'set up a process',
    'create process',
    'workflow for',
    'multi-stage process',
    'stages',
    'steps in the process',
  ],

  disambiguation: [
    {
      confusedWith: 'task.create',
      howToDistinguish:
        'A Workflow has multiple stages that items move through. A Task is a single action.',
    },
    {
      confusedWith: 'playbook.create',
      howToDistinguish:
        'A Workflow defines the stages of a process. A Playbook is automation that GENERATES tasks/workflows when triggered.',
    },
  ],
};

// ============================================================================
// workflow.update
// ============================================================================

export const WORKFLOW_UPDATE_CONTRACT: OperationContract = {
  operationId: 'workflow.update',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Update properties of an existing workflow.',

  intent: `Modify workflow-level properties like name, purpose, or trigger.
Does NOT modify stages (use workflow.stage.update for that).`,

  concept: 'workflow',
  action: 'update',

  slots: [
    {
      name: 'target_workflow_ref',
      meaning: 'Which workflow to update',
      typeHint: 'entity_ref',
      examples: ['Sample Approval workflow', 'the equipment process'],
      requiredness: 'required',
    },
    {
      name: 'updated_name',
      meaning: 'New name for the workflow',
      typeHint: 'text',
      examples: ['Sample Review Process'],
      requiredness: 'optional',
    },
    {
      name: 'updated_purpose',
      meaning: 'New purpose/description',
      typeHint: 'text',
      examples: ['Now includes pre-production samples'],
      requiredness: 'optional',
    },
    {
      name: 'updated_trigger',
      meaning: 'New trigger condition',
      typeHint: 'text',
      examples: ['When samples are flagged for review'],
      requiredness: 'optional',
    },
    {
      name: 'updated_status',
      meaning: 'Workflow status (active/paused/archived)',
      typeHint: 'enum',
      examples: ['active', 'paused', 'archived'],
      requiredness: 'optional',
    },
  ],

  questionLibrary: [
    {
      questionId: 'workflow_update_q_which',
      template: 'Which workflow do you want to update?',
      resolvesSlots: ['target_workflow_ref'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'target_workflow_ref is missing',
      rationale: 'Must identify the workflow',
    },
    {
      questionId: 'workflow_update_q_what',
      template: 'What would you like to change about this workflow?',
      resolvesSlots: ['updated_name', 'updated_purpose', 'updated_trigger', 'updated_status'],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'No update fields specified',
      rationale: 'Need to know what to update',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'Workflow',
      operationType: 'update',
      slotMappings: {
        target_workflow_ref: 'id',
        updated_name: 'name',
        updated_purpose: 'description',
        updated_trigger: 'trigger',
        updated_status: 'status',
      },
    },
  ],

  examples: [
    {
      exampleId: 'workflow_update_ex_1',
      input: 'Rename the Sample Approval workflow to Sample Review Process',
      expectedSlots: {
        target_workflow_ref: 'Sample Approval workflow',
        updated_name: 'Sample Review Process',
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: ['update workflow', 'change workflow', 'modify workflow', 'rename workflow'],
};

// ============================================================================
// workflow.stage.add
// ============================================================================

export const WORKFLOW_STAGE_ADD_CONTRACT: OperationContract = {
  operationId: 'workflow.stage.add',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Add a new stage to an existing workflow.',

  intent: `Add a stage to a workflow at a specific position.
The stage can be inserted at the beginning, end, or between existing stages.`,

  concept: 'workflow',
  action: 'add',

  slots: [
    {
      name: 'target_workflow_ref',
      meaning: 'Which workflow to add the stage to',
      typeHint: 'entity_ref',
      examples: ['Sample Approval workflow', 'the wash process'],
      requiredness: 'required',
    },
    {
      name: 'stage_name',
      meaning: 'Name of the new stage',
      typeHint: 'text',
      examples: ['Pre-QC Check', 'Final Review', 'Packaging'],
      requiredness: 'required',
    },
    {
      name: 'stage_description',
      meaning: 'What happens in this stage',
      typeHint: 'text',
      examples: ['Items are inspected before QC', 'Final sign-off from manager'],
      requiredness: 'optional',
    },
    {
      name: 'position',
      meaning: 'Where to insert the stage',
      typeHint: 'text',
      examples: ['at the end', 'before QC', 'after Wash', 'at position 3'],
      requiredness: 'conditional',
      conditionalRule: 'Required if workflow has stages; defaults to end',
      extractionHints: ['After "before", "after", "at the"'],
    },
    {
      name: 'stage_assignee_rule',
      meaning: 'Who should work on items in this stage',
      typeHint: 'text',
      examples: ['QC team', 'same as previous stage', 'auto-assign from pool'],
      requiredness: 'optional',
    },
  ],

  questionLibrary: [
    {
      questionId: 'workflow_stage_add_q_workflow',
      template: 'Which workflow should this stage be added to?',
      resolvesSlots: ['target_workflow_ref'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'target_workflow_ref is missing',
      rationale: 'Must identify the workflow',
    },
    {
      questionId: 'workflow_stage_add_q_name',
      template: 'What should this stage be called?',
      resolvesSlots: ['stage_name'],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'stage_name is missing',
      rationale: 'Stage needs a name',
    },
    {
      questionId: 'workflow_stage_add_q_position',
      template: 'Where in the workflow should this stage be added? (beginning, end, or after a specific stage)',
      resolvesSlots: ['position'],
      priority: 'recommended',
      priorityOrder: 3,
      askWhen: 'position not specified and workflow has multiple stages',
      suggestedAnswers: ['At the end', 'At the beginning'],
      rationale: 'Position affects workflow flow',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'WorkflowStage',
      operationType: 'create',
      slotMappings: {
        stage_name: 'name',
        stage_description: 'description',
        stage_assignee_rule: 'assignee_rule',
      },
    },
    {
      entityType: 'Workflow',
      operationType: 'link',
      slotMappings: {
        target_workflow_ref: 'workflow_id',
        position: 'stage_order',
      },
      notes: 'Links new stage to workflow at specified position',
    },
  ],

  examples: [
    {
      exampleId: 'workflow_stage_add_ex_1',
      input: 'Add a Pre-QC Check stage to the Wash workflow before QC',
      domain: 'fashion',
      expectedSlots: {
        target_workflow_ref: 'Wash workflow',
        stage_name: 'Pre-QC Check',
        position: 'before QC',
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'add stage',
    'add step',
    'new stage',
    'insert stage',
    'add a stage to',
  ],
};

// ============================================================================
// workflow.stage.io.set
// ============================================================================

export const WORKFLOW_STAGE_IO_SET_CONTRACT: OperationContract = {
  operationId: 'workflow.stage.io.set',
  version: '1.0.0',
  createdAt: now,
  updatedAt: now,

  definition: 'Set the inputs, outputs, or dependencies for a workflow stage.',

  intent: `Configure what a stage needs to start (inputs), what it produces (outputs),
and what it depends on from previous stages.

This enables tracking of work-in-progress and validation of stage transitions.`,

  concept: 'workflow',
  action: 'set',

  slots: [
    {
      name: 'target_workflow_ref',
      meaning: 'Which workflow contains the stage',
      typeHint: 'entity_ref',
      examples: ['Sample Approval workflow'],
      requiredness: 'required',
    },
    {
      name: 'target_stage_ref',
      meaning: 'Which stage to configure',
      typeHint: 'entity_ref',
      examples: ['QC stage', 'the first stage', 'Wash'],
      requiredness: 'required',
    },
    {
      name: 'stage_inputs',
      meaning: 'What this stage needs to start',
      typeHint: 'list',
      examples: [
        'Approved tech pack, Fabric sample',
        'Washed garment, QC checklist',
      ],
      requiredness: 'optional',
    },
    {
      name: 'stage_outputs',
      meaning: 'What this stage produces',
      typeHint: 'list',
      examples: [
        'QC report, Pass/Fail status',
        'Finished sample',
      ],
      requiredness: 'optional',
    },
    {
      name: 'stage_dependencies',
      meaning: 'Which previous stage outputs are required',
      typeHint: 'list',
      examples: [
        'Design approval from Design stage',
        'Wash completion from Wash stage',
      ],
      requiredness: 'optional',
    },
    {
      name: 'completion_criteria',
      meaning: 'What marks this stage as complete',
      typeHint: 'text',
      examples: ['All checklist items passed', 'Manager sign-off received'],
      requiredness: 'optional',
    },
  ],

  questionLibrary: [
    {
      questionId: 'workflow_stage_io_q_workflow',
      template: 'Which workflow contains this stage?',
      resolvesSlots: ['target_workflow_ref'],
      priority: 'blocking',
      priorityOrder: 1,
      askWhen: 'target_workflow_ref is missing',
      rationale: 'Must identify the workflow',
    },
    {
      questionId: 'workflow_stage_io_q_stage',
      template: 'Which stage do you want to configure?',
      resolvesSlots: ['target_stage_ref'],
      priority: 'blocking',
      priorityOrder: 2,
      askWhen: 'target_stage_ref is missing',
      rationale: 'Must identify the stage',
    },
    {
      questionId: 'workflow_stage_io_q_what',
      template: 'What would you like to configure? (inputs, outputs, or dependencies)',
      resolvesSlots: ['stage_inputs', 'stage_outputs', 'stage_dependencies'],
      priority: 'blocking',
      priorityOrder: 3,
      askWhen: 'No IO configuration specified',
      suggestedAnswers: ['Inputs', 'Outputs', 'Dependencies', 'All of the above'],
      rationale: 'Need to know what to configure',
    },
  ],

  stateDiffHints: [
    {
      entityType: 'WorkflowStage',
      operationType: 'update',
      slotMappings: {
        target_stage_ref: 'id',
        stage_inputs: 'inputs',
        stage_outputs: 'outputs',
        stage_dependencies: 'dependencies',
        completion_criteria: 'completion_criteria',
      },
    },
  ],

  examples: [
    {
      exampleId: 'workflow_stage_io_ex_1',
      input: 'Set the QC stage inputs to: washed garment, QC checklist',
      domain: 'fashion',
      expectedSlots: {
        target_stage_ref: 'QC stage',
        stage_inputs: ['washed garment', 'QC checklist'],
      },
      validationStatus: 'validated',
    },
  ],

  triggerPatterns: [
    'set inputs',
    'set outputs',
    'configure stage',
    'stage needs',
    'stage produces',
    'depends on',
  ],
};

// ============================================================================
// Export all Workflow operations
// ============================================================================

export const WORKFLOW_OPERATIONS: Record<string, OperationContract> = {
  'workflow.create': WORKFLOW_CREATE_CONTRACT,
  'workflow.update': WORKFLOW_UPDATE_CONTRACT,
  'workflow.stage.add': WORKFLOW_STAGE_ADD_CONTRACT,
  'workflow.stage.io.set': WORKFLOW_STAGE_IO_SET_CONTRACT,
};
