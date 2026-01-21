/**
 * Routing Configuration
 *
 * Thresholds, weights, and patterns for contract routing.
 * These can be tuned based on observed routing accuracy.
 */

import type { ScoringWeights, IntentVerbCategory } from './types';
import { CONTRACT_TYPES, type ContractType } from '../contracts/contractTypes';

/**
 * Confidence thresholds
 */
export const ROUTING_THRESHOLDS = {
  /** Minimum confidence to accept without LLM fallback */
  minConfidence: 0.6,

  /** If top two candidates are within this score difference, mark as ambiguous */
  ambiguityThreshold: 0.15,

  /** Minimum score to be considered a viable candidate */
  minCandidateScore: 0.2,

  /** Score boost when multiple signals align */
  alignmentBonus: 0.1,
} as const;

/**
 * Scoring weights for different signal types
 */
export const SCORING_WEIGHTS: ScoringWeights = {
  /** Base weight for pattern detection from contractTypes */
  patternMatch: 0.3,

  /** Weight for matching intent verbs */
  verbAlignment: 0.25,

  /** Weight for domain-specific term matches */
  domainTermMatch: 0.15,

  /** Weight for entity alias matches */
  entityAliasMatch: 0.15,

  /** Weight for explicit count patterns (e.g., "5 stages") */
  explicitCount: 0.1,

  /** Weight for embedding similarity (when available) */
  embeddingSimilarity: 0.05,
};

/**
 * Intent verbs mapped to their categories
 */
export const INTENT_VERBS: Record<IntentVerbCategory, string[]> = {
  create: [
    'create',
    'make',
    'add',
    'new',
    'build',
    'setup',
    'set up',
    'establish',
    'generate',
    'draft',
    'start',
    'begin',
    'initialize',
    'define',
  ],
  read: [
    'show',
    'get',
    'find',
    'search',
    'list',
    'view',
    'display',
    'check',
    'look',
    'see',
    'what',
    'where',
    'status',
    'report',
    'summary',
  ],
  update: [
    'update',
    'change',
    'modify',
    'edit',
    'set',
    'adjust',
    'move',
    'rename',
    'mark',
    'assign',
    'reassign',
  ],
  delete: ['delete', 'remove', 'cancel', 'archive', 'close', 'clear', 'drop'],
  process: [
    'run',
    'execute',
    'process',
    'trigger',
    'start',
    'kick off',
    'initiate',
    'complete',
    'finish',
  ],
  sync: ['sync', 'synchronize', 'integrate', 'connect', 'push', 'pull', 'transfer', 'export', 'import'],
};

/**
 * Map verb categories to contract types they strongly indicate
 */
export const VERB_TO_CONTRACT_TYPE: Record<IntentVerbCategory, ContractType[]> = {
  create: [
    CONTRACT_TYPES.TASK_INTENT,
    CONTRACT_TYPES.WORKFLOW_INTENT,
    CONTRACT_TYPES.PLAYBOOK_INTENT,
    CONTRACT_TYPES.EXCEPTION_INTENT,
  ],
  read: [CONTRACT_TYPES.STATUS_QUERY, CONTRACT_TYPES.SEARCH_QUERY, CONTRACT_TYPES.REPORT_QUERY],
  update: [CONTRACT_TYPES.UPDATE_INTENT, CONTRACT_TYPES.REASSIGN_INTENT],
  delete: [CONTRACT_TYPES.DELETE_INTENT],
  process: [CONTRACT_TYPES.TASK_INTENT, CONTRACT_TYPES.WORKFLOW_INTENT],
  sync: [CONTRACT_TYPES.UPDATE_INTENT], // Could add SYNC_INTENT later
};

/**
 * Explicit patterns that strongly indicate specific contract types
 * These are high-confidence signals that boost scores significantly
 */
export const EXPLICIT_PATTERNS: Array<{
  pattern: RegExp;
  contractType: ContractType;
  boost: number;
  reason: string;
}> = [
  // Workflow patterns
  {
    pattern: /\b(\d+)\s*(stage|step|phase)s?\b/i,
    contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
    boost: 0.3,
    reason: 'explicit stage/step count',
  },
  {
    pattern: /\bworkflow\s+(for|to)\b/i,
    contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
    boost: 0.25,
    reason: 'explicit workflow request',
  },
  {
    pattern: /\bprocess\s+(for|to|with)\b/i,
    contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
    boost: 0.2,
    reason: 'explicit process request',
  },
  {
    pattern: /\bpipeline\b/i,
    contractType: CONTRACT_TYPES.WORKFLOW_INTENT,
    boost: 0.2,
    reason: 'pipeline keyword',
  },

  // Task patterns
  {
    pattern: /\b(\d+)\s*tasks?\b/i,
    contractType: CONTRACT_TYPES.TASK_INTENT,
    boost: 0.3,
    reason: 'explicit task count',
  },
  {
    pattern: /\btask\s+(list|for|to)\b/i,
    contractType: CONTRACT_TYPES.TASK_INTENT,
    boost: 0.25,
    reason: 'explicit task request',
  },
  {
    pattern: /\bto[-\s]?do\b/i,
    contractType: CONTRACT_TYPES.TASK_INTENT,
    boost: 0.2,
    reason: 'to-do keyword',
  },
  {
    pattern: /\bassign\s+(to|this)\b/i,
    contractType: CONTRACT_TYPES.TASK_INTENT,
    boost: 0.15,
    reason: 'assignment keyword',
  },

  // Playbook patterns
  {
    pattern: /\bplaybook\b/i,
    contractType: CONTRACT_TYPES.PLAYBOOK_INTENT,
    boost: 0.35,
    reason: 'explicit playbook keyword',
  },
  {
    pattern: /\btemplate\s+(for|to)\b/i,
    contractType: CONTRACT_TYPES.PLAYBOOK_INTENT,
    boost: 0.25,
    reason: 'template request',
  },
  {
    pattern: /\bsop\b/i,
    contractType: CONTRACT_TYPES.PLAYBOOK_INTENT,
    boost: 0.3,
    reason: 'SOP keyword',
  },
  {
    pattern: /\bstandard\s+(procedure|operating)\b/i,
    contractType: CONTRACT_TYPES.PLAYBOOK_INTENT,
    boost: 0.25,
    reason: 'standard procedure',
  },

  // Exception patterns
  {
    pattern: /\b(problem|issue|broken|failed|error)\b/i,
    contractType: CONTRACT_TYPES.EXCEPTION_INTENT,
    boost: 0.25,
    reason: 'problem keyword',
  },
  {
    pattern: /\bnot\s+working\b/i,
    contractType: CONTRACT_TYPES.EXCEPTION_INTENT,
    boost: 0.3,
    reason: 'not working pattern',
  },
  {
    pattern: /\bstuck\b/i,
    contractType: CONTRACT_TYPES.EXCEPTION_INTENT,
    boost: 0.2,
    reason: 'stuck keyword',
  },

  // Escalation patterns
  {
    pattern: /\bescalate\b/i,
    contractType: CONTRACT_TYPES.ESCALATION_INTENT,
    boost: 0.4,
    reason: 'explicit escalate keyword',
  },
  {
    pattern: /\burgent\b.*\b(manager|supervisor|help)\b/i,
    contractType: CONTRACT_TYPES.ESCALATION_INTENT,
    boost: 0.25,
    reason: 'urgent escalation pattern',
  },

  // Query patterns
  {
    pattern: /\b(where|what)\s+is\b/i,
    contractType: CONTRACT_TYPES.STATUS_QUERY,
    boost: 0.2,
    reason: 'status question pattern',
  },
  {
    pattern: /\bstatus\s+(of|for)\b/i,
    contractType: CONTRACT_TYPES.STATUS_QUERY,
    boost: 0.3,
    reason: 'explicit status request',
  },
  {
    pattern: /\bshow\s+me\s+(all|the)\b/i,
    contractType: CONTRACT_TYPES.SEARCH_QUERY,
    boost: 0.25,
    reason: 'show me pattern',
  },
  {
    pattern: /\bfind\s+(all|the|any)\b/i,
    contractType: CONTRACT_TYPES.SEARCH_QUERY,
    boost: 0.25,
    reason: 'find pattern',
  },
  {
    pattern: /\b(report|summary|overview)\s+(of|for|on)\b/i,
    contractType: CONTRACT_TYPES.REPORT_QUERY,
    boost: 0.3,
    reason: 'report request pattern',
  },

  // Update patterns
  {
    pattern: /\bmark\s+(as|it)\b/i,
    contractType: CONTRACT_TYPES.UPDATE_INTENT,
    boost: 0.25,
    reason: 'mark as pattern',
  },
  {
    pattern: /\bchange\s+(the|this)\b/i,
    contractType: CONTRACT_TYPES.UPDATE_INTENT,
    boost: 0.2,
    reason: 'change pattern',
  },

  // Delete patterns
  {
    pattern: /\bdelete\s+(the|this)\b/i,
    contractType: CONTRACT_TYPES.DELETE_INTENT,
    boost: 0.3,
    reason: 'delete pattern',
  },
  {
    pattern: /\bremove\s+(the|this|from)\b/i,
    contractType: CONTRACT_TYPES.DELETE_INTENT,
    boost: 0.25,
    reason: 'remove pattern',
  },

  // Reassign patterns
  {
    pattern: /\breassign\b/i,
    contractType: CONTRACT_TYPES.REASSIGN_INTENT,
    boost: 0.4,
    reason: 'explicit reassign keyword',
  },
  {
    pattern: /\btransfer\s+(to|this)\b/i,
    contractType: CONTRACT_TYPES.REASSIGN_INTENT,
    boost: 0.25,
    reason: 'transfer pattern',
  },

  // Undo patterns
  {
    pattern: /\bundo\b/i,
    contractType: CONTRACT_TYPES.UNDO_INTENT,
    boost: 0.4,
    reason: 'explicit undo keyword',
  },
  {
    pattern: /\brevert\b/i,
    contractType: CONTRACT_TYPES.UNDO_INTENT,
    boost: 0.35,
    reason: 'revert keyword',
  },
];

/**
 * Get all configured weights as a normalized object
 */
export function getNormalizedWeights(): ScoringWeights {
  const total = Object.values(SCORING_WEIGHTS).reduce((sum, w) => sum + w, 0);
  const normalized: Record<string, number> = {};

  for (const [key, value] of Object.entries(SCORING_WEIGHTS)) {
    normalized[key] = value / total;
  }

  return normalized as unknown as ScoringWeights;
}

/**
 * Get verb category for a given verb
 */
export function getVerbCategory(verb: string): IntentVerbCategory | null {
  const normalizedVerb = verb.toLowerCase();

  for (const [category, verbs] of Object.entries(INTENT_VERBS)) {
    if (verbs.some((v) => normalizedVerb.includes(v))) {
      return category as IntentVerbCategory;
    }
  }

  return null;
}

/**
 * Extract intent verbs from text
 */
export function extractIntentVerbs(text: string): Array<{ verb: string; category: IntentVerbCategory }> {
  const words = text.toLowerCase().split(/\s+/);
  const found: Array<{ verb: string; category: IntentVerbCategory }> = [];

  for (const word of words) {
    for (const [category, verbs] of Object.entries(INTENT_VERBS)) {
      for (const verb of verbs) {
        // Match single-word verbs or the start of multi-word verbs
        if (word === verb || (verb.includes(' ') && text.toLowerCase().includes(verb))) {
          found.push({ verb, category: category as IntentVerbCategory });
          break;
        }
      }
    }
  }

  return found;
}
