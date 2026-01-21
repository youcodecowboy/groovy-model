/**
 * Contract Specifications Registry
 *
 * Each ContractSpec defines:
 * - Semantic slots (flexible, not rigid field names)
 * - Clarifying questions with conditional triggers
 * - Validation rules (human-readable + machine-checkable)
 * - Minimal few-shot examples
 */

import { CONTRACT_TYPES, type ContractType } from './contractTypes';
import type { Domain } from './domainPacks';

/**
 * Semantic slot definition - flexible placeholder for intent data
 */
export interface SemanticSlot {
  name: string;
  description: string;
  required: boolean;
  slotType: 'text' | 'entity_ref' | 'datetime' | 'number' | 'enum' | 'list';
  enumValues?: string[]; // For enum type
  examples: string[];
  extractionHints?: string[]; // Patterns to help extract this slot
}

/**
 * Clarifying question template
 */
export interface ClarifyingQuestion {
  questionId: string;
  template: string; // May include {slot} placeholders
  askWhenMissingSlot: string; // Slot name that triggers this question
  priority: 'blocking' | 'recommended' | 'optional';
  acceptableAnswerTypes: string[];
}

/**
 * Validation rule - can be human-readable or machine-checkable
 */
export interface ValidationRule {
  ruleId: string;
  description: string; // Human-readable
  severity: 'error' | 'warning' | 'info';
  checkType: 'slot_required' | 'slot_format' | 'slot_reference' | 'cross_slot' | 'business_logic';
  // Machine-checkable specification (optional)
  check?: {
    slot?: string;
    condition: 'present' | 'not_empty' | 'matches_pattern' | 'in_enum' | 'valid_reference';
    pattern?: string;
    enumValues?: string[];
  };
}

/**
 * Minimal example for few-shot learning
 */
export interface MinimalExample {
  input: string;
  extractedSlots: Record<string, string | string[]>;
  notes?: string;
}

/**
 * Complete contract specification
 */
export interface ContractSpec {
  contractType: ContractType;
  version: string;
  purpose: string;
  semanticSlots: SemanticSlot[];
  clarifyingQuestions: ClarifyingQuestion[];
  validationRules: ValidationRule[];
  minimalExamples: MinimalExample[];
}

/**
 * The contract registry - maps contractType to spec
 */
export const CONTRACT_SPECS: Record<ContractType, ContractSpec> = {
  // ============================================
  // TASK INTENT
  // ============================================
  [CONTRACT_TYPES.TASK_INTENT]: {
    contractType: CONTRACT_TYPES.TASK_INTENT,
    version: '1.0',
    purpose: 'Capture intent to create a single task or action item',
    semanticSlots: [
      {
        name: 'action_description',
        description: 'What needs to be done',
        required: true,
        slotType: 'text',
        examples: ['review the tech pack', 'fix the login bug', 'order spare parts'],
        extractionHints: ['verb phrase', 'imperative statement', 'after "need to"'],
      },
      {
        name: 'target_entity',
        description: 'The thing being acted upon',
        required: false,
        slotType: 'entity_ref',
        examples: ['tech pack for Style 1234', 'the conveyor belt', 'user authentication'],
        extractionHints: ['noun phrase after action verb', 'the object of the action'],
      },
      {
        name: 'assignee',
        description: 'Who should do this',
        required: false,
        slotType: 'entity_ref',
        examples: ['John', 'the design team', 'maintenance crew'],
        extractionHints: ['after "assign to"', 'person/team name'],
      },
      {
        name: 'due_date',
        description: 'When this should be completed',
        required: false,
        slotType: 'datetime',
        examples: ['by Friday', 'end of day', 'before the sample deadline'],
        extractionHints: ['temporal expression', 'after "by" or "before"'],
      },
      {
        name: 'priority',
        description: 'How urgent this is',
        required: false,
        slotType: 'enum',
        enumValues: ['critical', 'high', 'medium', 'low'],
        examples: ['urgent', 'high priority', 'when you have time'],
        extractionHints: ['urgency words', 'priority indicators'],
      },
      {
        name: 'context',
        description: 'Additional context or reason',
        required: false,
        slotType: 'text',
        examples: ['because the client is visiting', 'part of the Q2 release'],
        extractionHints: ['after "because"', 'explanatory clause'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'task_what',
        template: 'What specifically needs to be done?',
        askWhenMissingSlot: 'action_description',
        priority: 'blocking',
        acceptableAnswerTypes: ['action phrase', 'task description'],
      },
      {
        questionId: 'task_who',
        template: 'Who should work on this task?',
        askWhenMissingSlot: 'assignee',
        priority: 'recommended',
        acceptableAnswerTypes: ['person name', 'team name', 'role'],
      },
      {
        questionId: 'task_when',
        template: 'When does this need to be completed?',
        askWhenMissingSlot: 'due_date',
        priority: 'optional',
        acceptableAnswerTypes: ['date', 'relative time', 'deadline reference'],
      },
    ],
    validationRules: [
      {
        ruleId: 'task_has_action',
        description: 'Task must have a clear action description',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'action_description', condition: 'not_empty' },
      },
      {
        ruleId: 'task_actionable',
        description: 'Action should contain a verb (be actionable)',
        severity: 'warning',
        checkType: 'business_logic',
      },
      {
        ruleId: 'task_due_date_future',
        description: 'Due date should be in the future',
        severity: 'warning',
        checkType: 'slot_format',
      },
    ],
    minimalExamples: [
      {
        input: 'Create a task for John to review the tech pack by Friday',
        extractedSlots: {
          action_description: 'review the tech pack',
          assignee: 'John',
          due_date: 'Friday',
        },
      },
      {
        input: 'Need to fix the conveyor belt - urgent',
        extractedSlots: {
          action_description: 'fix the conveyor belt',
          priority: 'critical',
        },
      },
    ],
  },

  // ============================================
  // WORKFLOW INTENT
  // ============================================
  [CONTRACT_TYPES.WORKFLOW_INTENT]: {
    contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
    version: '1.0',
    purpose: 'Capture intent to create or modify a multi-step workflow',
    semanticSlots: [
      {
        name: 'workflow_name',
        description: 'Name or title of the workflow',
        required: true,
        slotType: 'text',
        examples: ['Photo Shoot Process', 'Equipment Maintenance', 'Order Fulfillment'],
        extractionHints: ['noun phrase', 'process name'],
      },
      {
        name: 'workflow_purpose',
        description: 'What this workflow accomplishes',
        required: false,
        slotType: 'text',
        examples: ['to streamline sample approvals', 'for handling returns'],
        extractionHints: ['after "for" or "to"', 'goal statement'],
      },
      {
        name: 'stages',
        description: 'The steps or stages in the workflow',
        required: false,
        slotType: 'list',
        examples: ['Design, Sample, Production', 'Request, Approve, Execute'],
        extractionHints: ['comma-separated list', 'numbered steps'],
      },
      {
        name: 'stage_count',
        description: 'Number of stages if not explicitly listed',
        required: false,
        slotType: 'number',
        examples: ['5 stages', 'three steps'],
        extractionHints: ['number + "stages/steps"'],
      },
      {
        name: 'trigger',
        description: 'What starts this workflow',
        required: false,
        slotType: 'text',
        examples: ['when a new order comes in', 'on equipment failure'],
        extractionHints: ['after "when" or "on"', 'triggering event'],
      },
      {
        name: 'owner',
        description: 'Who owns this workflow',
        required: false,
        slotType: 'entity_ref',
        examples: ['production team', 'maintenance department'],
        extractionHints: ['after "owned by"', 'responsible party'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'workflow_name',
        template: 'What should this workflow be called?',
        askWhenMissingSlot: 'workflow_name',
        priority: 'blocking',
        acceptableAnswerTypes: ['workflow name', 'process name'],
      },
      {
        questionId: 'workflow_stages',
        template:
          'What are the main stages of this workflow? (You can list them or tell me how many)',
        askWhenMissingSlot: 'stages',
        priority: 'recommended',
        acceptableAnswerTypes: ['stage list', 'stage count'],
      },
      {
        questionId: 'workflow_trigger',
        template: 'What triggers this workflow to start?',
        askWhenMissingSlot: 'trigger',
        priority: 'optional',
        acceptableAnswerTypes: ['event description', 'trigger condition'],
      },
    ],
    validationRules: [
      {
        ruleId: 'workflow_has_name',
        description: 'Workflow must have a name',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'workflow_name', condition: 'not_empty' },
      },
      {
        ruleId: 'workflow_has_stages',
        description: 'Workflow should have defined stages or stage count',
        severity: 'warning',
        checkType: 'business_logic',
      },
      {
        ruleId: 'workflow_min_stages',
        description: 'Workflow should have at least 2 stages',
        severity: 'warning',
        checkType: 'business_logic',
      },
    ],
    minimalExamples: [
      {
        input: 'Create a workflow for photo shoots with 5 stages',
        extractedSlots: {
          workflow_name: 'Photo Shoot Workflow',
          workflow_purpose: 'for photo shoots',
          stage_count: '5',
        },
      },
      {
        input: 'I need a process for handling equipment breakdowns: Report, Triage, Fix, Verify',
        extractedSlots: {
          workflow_name: 'Equipment Breakdown Process',
          workflow_purpose: 'handling equipment breakdowns',
          stages: ['Report', 'Triage', 'Fix', 'Verify'],
        },
      },
    ],
  },

  // ============================================
  // PLAYBOOK INTENT
  // ============================================
  [CONTRACT_TYPES.PLAYBOOK_INTENT]: {
    contractType: CONTRACT_TYPES.PLAYBOOK_INTENT,
    version: '1.0',
    purpose: 'Capture intent to create a reusable template or standard procedure',
    semanticSlots: [
      {
        name: 'playbook_name',
        description: 'Name of the playbook or template',
        required: true,
        slotType: 'text',
        examples: ['Sample Review SOP', 'Emergency Maintenance Playbook'],
      },
      {
        name: 'playbook_type',
        description: 'Type of playbook',
        required: false,
        slotType: 'enum',
        enumValues: ['sop', 'template', 'checklist', 'guideline', 'protocol'],
        examples: ['SOP', 'template', 'checklist'],
      },
      {
        name: 'applicable_to',
        description: 'What situations this playbook applies to',
        required: false,
        slotType: 'text',
        examples: ['all new hires', 'critical equipment failures'],
      },
      {
        name: 'steps',
        description: 'Steps in the playbook',
        required: false,
        slotType: 'list',
        examples: ['1. Assess 2. Document 3. Execute'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'playbook_name',
        template: 'What should this playbook/template be called?',
        askWhenMissingSlot: 'playbook_name',
        priority: 'blocking',
        acceptableAnswerTypes: ['playbook name'],
      },
      {
        questionId: 'playbook_when',
        template: 'When should this playbook be used?',
        askWhenMissingSlot: 'applicable_to',
        priority: 'recommended',
        acceptableAnswerTypes: ['situation description', 'trigger condition'],
      },
    ],
    validationRules: [
      {
        ruleId: 'playbook_has_name',
        description: 'Playbook must have a name',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'playbook_name', condition: 'not_empty' },
      },
    ],
    minimalExamples: [
      {
        input: 'Create a checklist template for sample reviews',
        extractedSlots: {
          playbook_name: 'Sample Review Checklist',
          playbook_type: 'checklist',
          applicable_to: 'sample reviews',
        },
      },
    ],
  },

  // ============================================
  // EXCEPTION INTENT
  // ============================================
  [CONTRACT_TYPES.EXCEPTION_INTENT]: {
    contractType: CONTRACT_TYPES.EXCEPTION_INTENT,
    version: '1.0',
    purpose: 'Capture a reported problem, issue, or exception',
    semanticSlots: [
      {
        name: 'problem_description',
        description: 'What is the problem',
        required: true,
        slotType: 'text',
        examples: ['machine is making strange noise', 'order is stuck in processing'],
      },
      {
        name: 'affected_entity',
        description: 'What is affected by the problem',
        required: false,
        slotType: 'entity_ref',
        examples: ['Conveyor Belt #3', 'Order 12345', 'Style ABC'],
      },
      {
        name: 'severity',
        description: 'How severe is the problem',
        required: false,
        slotType: 'enum',
        enumValues: ['critical', 'major', 'minor', 'cosmetic'],
        examples: ['critical - production stopped', 'minor annoyance'],
      },
      {
        name: 'observed_symptoms',
        description: 'What symptoms were observed',
        required: false,
        slotType: 'list',
        examples: ['loud noise', 'error message on screen', 'smoke'],
      },
      {
        name: 'first_noticed',
        description: 'When the problem was first noticed',
        required: false,
        slotType: 'datetime',
        examples: ['this morning', 'about an hour ago'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'exception_what',
        template: 'Can you describe the problem in more detail?',
        askWhenMissingSlot: 'problem_description',
        priority: 'blocking',
        acceptableAnswerTypes: ['problem description'],
      },
      {
        questionId: 'exception_severity',
        template: 'How severe is this issue? Is it blocking work?',
        askWhenMissingSlot: 'severity',
        priority: 'recommended',
        acceptableAnswerTypes: ['severity level', 'impact description'],
      },
      {
        questionId: 'exception_what_affected',
        template: 'What equipment, order, or item is affected?',
        askWhenMissingSlot: 'affected_entity',
        priority: 'recommended',
        acceptableAnswerTypes: ['entity reference', 'item identifier'],
      },
    ],
    validationRules: [
      {
        ruleId: 'exception_has_description',
        description: 'Exception must have a problem description',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'problem_description', condition: 'not_empty' },
      },
    ],
    minimalExamples: [
      {
        input: 'The conveyor belt stopped working, its making a grinding noise',
        extractedSlots: {
          problem_description: 'conveyor belt stopped working',
          affected_entity: 'conveyor belt',
          observed_symptoms: ['grinding noise'],
        },
      },
    ],
  },

  // ============================================
  // ESCALATION INTENT
  // ============================================
  [CONTRACT_TYPES.ESCALATION_INTENT]: {
    contractType: CONTRACT_TYPES.ESCALATION_INTENT,
    version: '1.0',
    purpose: 'Capture intent to escalate an issue to higher authority',
    semanticSlots: [
      {
        name: 'escalation_reason',
        description: 'Why escalation is needed',
        required: true,
        slotType: 'text',
        examples: ['no response for 2 days', 'beyond my authority'],
      },
      {
        name: 'original_issue',
        description: 'The original issue being escalated',
        required: false,
        slotType: 'entity_ref',
        examples: ['ticket #1234', 'the delayed shipment'],
      },
      {
        name: 'escalate_to',
        description: 'Who to escalate to',
        required: false,
        slotType: 'entity_ref',
        examples: ['manager', 'department head', 'vendor'],
      },
      {
        name: 'urgency',
        description: 'How urgent the escalation is',
        required: false,
        slotType: 'enum',
        enumValues: ['immediate', 'today', 'this_week'],
        examples: ['needs attention now', 'by end of day'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'escalation_why',
        template: 'Why does this need to be escalated?',
        askWhenMissingSlot: 'escalation_reason',
        priority: 'blocking',
        acceptableAnswerTypes: ['reason description'],
      },
      {
        questionId: 'escalation_to',
        template: 'Who should this be escalated to?',
        askWhenMissingSlot: 'escalate_to',
        priority: 'recommended',
        acceptableAnswerTypes: ['person', 'role', 'department'],
      },
    ],
    validationRules: [
      {
        ruleId: 'escalation_has_reason',
        description: 'Escalation must have a reason',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'escalation_reason', condition: 'not_empty' },
      },
    ],
    minimalExamples: [
      {
        input: 'Need to escalate ticket 1234 to the manager - no response for 3 days',
        extractedSlots: {
          escalation_reason: 'no response for 3 days',
          original_issue: 'ticket 1234',
          escalate_to: 'manager',
        },
      },
    ],
  },

  // ============================================
  // STATUS QUERY
  // ============================================
  [CONTRACT_TYPES.STATUS_QUERY]: {
    contractType: CONTRACT_TYPES.STATUS_QUERY,
    version: '1.0',
    purpose: 'User wants to check status of something',
    semanticSlots: [
      {
        name: 'query_target',
        description: 'What to check status of',
        required: true,
        slotType: 'entity_ref',
        examples: ['order 12345', 'the sample shipment', 'my open tasks'],
      },
      {
        name: 'status_aspect',
        description: 'What aspect of status to check',
        required: false,
        slotType: 'enum',
        enumValues: ['progress', 'location', 'owner', 'deadline', 'blockers'],
        examples: ['where is it', 'who is working on it', 'when is it due'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'status_what',
        template: 'What would you like to check the status of?',
        askWhenMissingSlot: 'query_target',
        priority: 'blocking',
        acceptableAnswerTypes: ['entity reference', 'item identifier'],
      },
    ],
    validationRules: [
      {
        ruleId: 'status_has_target',
        description: 'Status query must specify what to check',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'query_target', condition: 'not_empty' },
      },
    ],
    minimalExamples: [
      {
        input: 'Where is order 12345?',
        extractedSlots: {
          query_target: 'order 12345',
          status_aspect: 'location',
        },
      },
    ],
  },

  // ============================================
  // SEARCH QUERY
  // ============================================
  [CONTRACT_TYPES.SEARCH_QUERY]: {
    contractType: CONTRACT_TYPES.SEARCH_QUERY,
    version: '1.0',
    purpose: 'User wants to find or search for items',
    semanticSlots: [
      {
        name: 'search_type',
        description: 'What type of thing to search for',
        required: true,
        slotType: 'text',
        examples: ['tasks', 'orders', 'equipment', 'styles'],
      },
      {
        name: 'search_criteria',
        description: 'Criteria to filter by',
        required: false,
        slotType: 'text',
        examples: ['overdue', 'assigned to me', 'in warehouse A'],
      },
      {
        name: 'time_range',
        description: 'Time range for the search',
        required: false,
        slotType: 'text',
        examples: ['this week', 'last month', 'since January'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'search_what',
        template: 'What type of items are you looking for?',
        askWhenMissingSlot: 'search_type',
        priority: 'blocking',
        acceptableAnswerTypes: ['entity type'],
      },
    ],
    validationRules: [
      {
        ruleId: 'search_has_type',
        description: 'Search must specify what to search for',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'search_type', condition: 'not_empty' },
      },
    ],
    minimalExamples: [
      {
        input: 'Show me all overdue tasks',
        extractedSlots: {
          search_type: 'tasks',
          search_criteria: 'overdue',
        },
      },
    ],
  },

  // ============================================
  // REPORT QUERY
  // ============================================
  [CONTRACT_TYPES.REPORT_QUERY]: {
    contractType: CONTRACT_TYPES.REPORT_QUERY,
    version: '1.0',
    purpose: 'User wants a summary or report',
    semanticSlots: [
      {
        name: 'report_type',
        description: 'Type of report requested',
        required: true,
        slotType: 'text',
        examples: ['summary', 'breakdown', 'metrics', 'overview'],
      },
      {
        name: 'report_scope',
        description: 'What the report should cover',
        required: false,
        slotType: 'text',
        examples: ['all open tasks', 'production progress', 'team workload'],
      },
      {
        name: 'time_period',
        description: 'Time period for the report',
        required: false,
        slotType: 'text',
        examples: ['this week', 'Q2', 'year to date'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'report_scope',
        template: 'What should this report cover?',
        askWhenMissingSlot: 'report_scope',
        priority: 'recommended',
        acceptableAnswerTypes: ['scope description'],
      },
    ],
    validationRules: [
      {
        ruleId: 'report_has_type',
        description: 'Report query must specify type',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'report_type', condition: 'not_empty' },
      },
    ],
    minimalExamples: [
      {
        input: 'Give me a summary of this weeks production',
        extractedSlots: {
          report_type: 'summary',
          report_scope: 'production',
          time_period: 'this week',
        },
      },
    ],
  },

  // ============================================
  // UPDATE INTENT
  // ============================================
  [CONTRACT_TYPES.UPDATE_INTENT]: {
    contractType: CONTRACT_TYPES.UPDATE_INTENT,
    version: '1.0',
    purpose: 'User wants to modify existing data',
    semanticSlots: [
      {
        name: 'target_entity',
        description: 'What to update',
        required: true,
        slotType: 'entity_ref',
        examples: ['task 123', 'the workflow', 'order status'],
      },
      {
        name: 'field_to_update',
        description: 'What field/property to change',
        required: false,
        slotType: 'text',
        examples: ['status', 'due date', 'assignee', 'priority'],
      },
      {
        name: 'new_value',
        description: 'The new value to set',
        required: false,
        slotType: 'text',
        examples: ['completed', 'next Friday', 'high priority'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'update_what',
        template: 'What would you like to update?',
        askWhenMissingSlot: 'target_entity',
        priority: 'blocking',
        acceptableAnswerTypes: ['entity reference'],
      },
      {
        questionId: 'update_value',
        template: 'What should the new value be?',
        askWhenMissingSlot: 'new_value',
        priority: 'blocking',
        acceptableAnswerTypes: ['new value'],
      },
    ],
    validationRules: [
      {
        ruleId: 'update_has_target',
        description: 'Update must specify what to update',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'target_entity', condition: 'not_empty' },
      },
    ],
    minimalExamples: [
      {
        input: 'Mark task 123 as completed',
        extractedSlots: {
          target_entity: 'task 123',
          field_to_update: 'status',
          new_value: 'completed',
        },
      },
    ],
  },

  // ============================================
  // DELETE INTENT
  // ============================================
  [CONTRACT_TYPES.DELETE_INTENT]: {
    contractType: CONTRACT_TYPES.DELETE_INTENT,
    version: '1.0',
    purpose: 'User wants to remove something',
    semanticSlots: [
      {
        name: 'target_entity',
        description: 'What to delete',
        required: true,
        slotType: 'entity_ref',
        examples: ['task 123', 'the draft workflow', 'duplicate entry'],
      },
      {
        name: 'delete_type',
        description: 'Type of deletion',
        required: false,
        slotType: 'enum',
        enumValues: ['permanent', 'archive', 'cancel'],
        examples: ['delete permanently', 'archive', 'cancel'],
      },
      {
        name: 'reason',
        description: 'Reason for deletion',
        required: false,
        slotType: 'text',
        examples: ['created by mistake', 'no longer needed'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'delete_what',
        template: 'What would you like to delete?',
        askWhenMissingSlot: 'target_entity',
        priority: 'blocking',
        acceptableAnswerTypes: ['entity reference'],
      },
      {
        questionId: 'delete_confirm',
        template: 'Are you sure you want to delete {target_entity}? This may not be reversible.',
        askWhenMissingSlot: '',
        priority: 'blocking',
        acceptableAnswerTypes: ['confirmation'],
      },
    ],
    validationRules: [
      {
        ruleId: 'delete_has_target',
        description: 'Delete must specify what to delete',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'target_entity', condition: 'not_empty' },
      },
    ],
    minimalExamples: [
      {
        input: 'Delete the draft workflow',
        extractedSlots: {
          target_entity: 'draft workflow',
          delete_type: 'permanent',
        },
      },
    ],
  },

  // ============================================
  // REASSIGN INTENT
  // ============================================
  [CONTRACT_TYPES.REASSIGN_INTENT]: {
    contractType: CONTRACT_TYPES.REASSIGN_INTENT,
    version: '1.0',
    purpose: 'User wants to change ownership or assignment',
    semanticSlots: [
      {
        name: 'target_entity',
        description: 'What to reassign',
        required: true,
        slotType: 'entity_ref',
        examples: ['task 123', 'the project', 'all my open tasks'],
      },
      {
        name: 'new_assignee',
        description: 'Who to reassign to',
        required: true,
        slotType: 'entity_ref',
        examples: ['John', 'the design team', 'Sarah'],
      },
      {
        name: 'reason',
        description: 'Reason for reassignment',
        required: false,
        slotType: 'text',
        examples: ['Im going on vacation', 'they have more capacity'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'reassign_what',
        template: 'What would you like to reassign?',
        askWhenMissingSlot: 'target_entity',
        priority: 'blocking',
        acceptableAnswerTypes: ['entity reference'],
      },
      {
        questionId: 'reassign_to',
        template: 'Who should this be reassigned to?',
        askWhenMissingSlot: 'new_assignee',
        priority: 'blocking',
        acceptableAnswerTypes: ['person', 'team'],
      },
    ],
    validationRules: [
      {
        ruleId: 'reassign_has_target',
        description: 'Reassign must specify what to reassign',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'target_entity', condition: 'not_empty' },
      },
      {
        ruleId: 'reassign_has_assignee',
        description: 'Reassign must specify new assignee',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'new_assignee', condition: 'not_empty' },
      },
    ],
    minimalExamples: [
      {
        input: 'Reassign task 123 to Sarah',
        extractedSlots: {
          target_entity: 'task 123',
          new_assignee: 'Sarah',
        },
      },
    ],
  },

  // ============================================
  // CLARIFICATION INTENT
  // ============================================
  [CONTRACT_TYPES.CLARIFICATION_INTENT]: {
    contractType: CONTRACT_TYPES.CLARIFICATION_INTENT,
    version: '1.0',
    purpose: 'User is providing clarification to a previous question',
    semanticSlots: [
      {
        name: 'clarification_type',
        description: 'Type of clarification',
        required: false,
        slotType: 'enum',
        enumValues: ['confirmation', 'correction', 'elaboration', 'selection'],
        examples: ['yes', 'no, I meant...', 'option B'],
      },
      {
        name: 'clarification_value',
        description: 'The clarifying information',
        required: true,
        slotType: 'text',
        examples: ['yes, thats correct', 'I meant the other one', 'all of them'],
      },
      {
        name: 'refers_to_slot',
        description: 'What slot this clarifies',
        required: false,
        slotType: 'text',
        examples: ['assignee', 'due_date', 'priority'],
      },
    ],
    clarifyingQuestions: [],
    validationRules: [
      {
        ruleId: 'clarification_has_value',
        description: 'Clarification must have a value',
        severity: 'error',
        checkType: 'slot_required',
        check: { slot: 'clarification_value', condition: 'not_empty' },
      },
    ],
    minimalExamples: [
      {
        input: 'Yes, assign it to John',
        extractedSlots: {
          clarification_type: 'confirmation',
          clarification_value: 'assign it to John',
          refers_to_slot: 'assignee',
        },
      },
    ],
  },

  // ============================================
  // UNDO INTENT
  // ============================================
  [CONTRACT_TYPES.UNDO_INTENT]: {
    contractType: CONTRACT_TYPES.UNDO_INTENT,
    version: '1.0',
    purpose: 'User wants to reverse a previous action',
    semanticSlots: [
      {
        name: 'action_to_undo',
        description: 'What action to undo',
        required: false,
        slotType: 'text',
        examples: ['the last change', 'that deletion', 'the reassignment'],
      },
      {
        name: 'undo_scope',
        description: 'Scope of the undo',
        required: false,
        slotType: 'enum',
        enumValues: ['last_action', 'specific_action', 'all_session'],
        examples: ['just the last one', 'everything I did today'],
      },
    ],
    clarifyingQuestions: [
      {
        questionId: 'undo_what',
        template: 'What would you like to undo? (Your last action was: {last_action})',
        askWhenMissingSlot: 'action_to_undo',
        priority: 'recommended',
        acceptableAnswerTypes: ['action reference', 'confirmation'],
      },
    ],
    validationRules: [],
    minimalExamples: [
      {
        input: 'Undo that',
        extractedSlots: {
          undo_scope: 'last_action',
        },
      },
    ],
  },
};
