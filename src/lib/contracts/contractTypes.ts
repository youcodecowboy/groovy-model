/**
 * Canonical contract type identifiers for intent classification.
 *
 * These represent the different types of user intents the pipeline can handle.
 * Each maps to a ContractSpec that defines semantic slots and validation rules.
 */

export const CONTRACT_TYPES = {
  // Core workflow intents
  TASK_INTENT: 'task_intent',
  WORKFLOW_INTENT: 'workflow_intent',
  PLAYBOOK_INTENT: 'playbook_intent',

  // Exception handling
  EXCEPTION_INTENT: 'exception_intent',
  ESCALATION_INTENT: 'escalation_intent',

  // Query/Read intents
  STATUS_QUERY: 'status_query',
  SEARCH_QUERY: 'search_query',
  REPORT_QUERY: 'report_query',

  // Modification intents
  UPDATE_INTENT: 'update_intent',
  DELETE_INTENT: 'delete_intent',
  REASSIGN_INTENT: 'reassign_intent',

  // Meta intents
  CLARIFICATION_INTENT: 'clarification_intent',
  UNDO_INTENT: 'undo_intent',
} as const;

export type ContractType = (typeof CONTRACT_TYPES)[keyof typeof CONTRACT_TYPES];

/**
 * Contract type metadata for classification hints
 */
export const CONTRACT_TYPE_META: Record<
  ContractType,
  {
    category: 'create' | 'read' | 'update' | 'delete' | 'meta';
    description: string;
    triggerPatterns: string[];
  }
> = {
  [CONTRACT_TYPES.TASK_INTENT]: {
    category: 'create',
    description: 'User wants to create or define a single task or action item',
    triggerPatterns: ['create task', 'add task', 'new task', 'assign', 'todo', 'action item'],
  },
  [CONTRACT_TYPES.WORKFLOW_INTENT]: {
    category: 'create',
    description: 'User wants to create or modify a multi-step workflow or process',
    triggerPatterns: ['workflow', 'process', 'pipeline', 'stages', 'steps', 'sequence'],
  },
  [CONTRACT_TYPES.PLAYBOOK_INTENT]: {
    category: 'create',
    description: 'User wants to create a reusable template or playbook',
    triggerPatterns: ['playbook', 'template', 'standard', 'sop', 'procedure', 'guideline'],
  },
  [CONTRACT_TYPES.EXCEPTION_INTENT]: {
    category: 'create',
    description: 'User is reporting an exception, issue, or problem',
    triggerPatterns: ['problem', 'issue', 'exception', 'error', 'broken', 'failed', 'stuck'],
  },
  [CONTRACT_TYPES.ESCALATION_INTENT]: {
    category: 'create',
    description: 'User wants to escalate something to a higher level',
    triggerPatterns: ['escalate', 'urgent', 'priority', 'manager', 'supervisor', 'critical'],
  },
  [CONTRACT_TYPES.STATUS_QUERY]: {
    category: 'read',
    description: 'User wants to check status of something',
    triggerPatterns: ['status', 'where is', 'progress', 'how is', 'state of', 'update on'],
  },
  [CONTRACT_TYPES.SEARCH_QUERY]: {
    category: 'read',
    description: 'User wants to find or search for something',
    triggerPatterns: ['find', 'search', 'look for', 'where', 'which', 'list', 'show me'],
  },
  [CONTRACT_TYPES.REPORT_QUERY]: {
    category: 'read',
    description: 'User wants a summary or report',
    triggerPatterns: ['report', 'summary', 'overview', 'dashboard', 'metrics', 'analytics'],
  },
  [CONTRACT_TYPES.UPDATE_INTENT]: {
    category: 'update',
    description: 'User wants to modify existing data',
    triggerPatterns: ['update', 'change', 'modify', 'edit', 'set', 'adjust'],
  },
  [CONTRACT_TYPES.DELETE_INTENT]: {
    category: 'delete',
    description: 'User wants to remove something',
    triggerPatterns: ['delete', 'remove', 'cancel', 'archive', 'close'],
  },
  [CONTRACT_TYPES.REASSIGN_INTENT]: {
    category: 'update',
    description: 'User wants to change ownership or assignment',
    triggerPatterns: ['reassign', 'transfer', 'delegate', 'hand off', 'move to'],
  },
  [CONTRACT_TYPES.CLARIFICATION_INTENT]: {
    category: 'meta',
    description: 'User is providing clarification to a previous question',
    triggerPatterns: ['yes', 'no', 'correct', 'actually', 'i meant', 'to clarify'],
  },
  [CONTRACT_TYPES.UNDO_INTENT]: {
    category: 'meta',
    description: 'User wants to reverse a previous action',
    triggerPatterns: ['undo', 'revert', 'rollback', 'go back', 'cancel that'],
  },
};

/**
 * Detect likely contract type from input text
 */
export function detectContractType(input: string): ContractType | null {
  const normalizedInput = input.toLowerCase();

  // Score each contract type based on trigger pattern matches
  let bestMatch: ContractType | null = null;
  let bestScore = 0;

  for (const [contractType, meta] of Object.entries(CONTRACT_TYPE_META)) {
    let score = 0;
    for (const pattern of meta.triggerPatterns) {
      if (normalizedInput.includes(pattern)) {
        score += pattern.split(' ').length; // Longer patterns score higher
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestMatch = contractType as ContractType;
    }
  }

  return bestMatch;
}
