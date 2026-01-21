/**
 * Tool Semantics Pack
 *
 * Rules and guidelines for tool usage that are injected into Planner prompts.
 * These rules ensure consistent, safe, and correct tool call generation.
 */

import type { SideEffect, RiskLevel } from './types';

/**
 * A semantic rule for tool usage
 */
export interface ToolSemanticRule {
  id: string;
  category: 'identification' | 'safety' | 'chaining' | 'parameters' | 'risk' | 'approval' | 'reference_resolution';
  rule: string;
  rationale: string;
  severity: 'critical' | 'important' | 'recommended';
}

/**
 * Core semantic rules for tool usage
 * These are domain-agnostic and apply to all toolsets
 */
export const CORE_SEMANTIC_RULES: ToolSemanticRule[] = [
  // Identification rules
  {
    id: 'never_invent_ids',
    category: 'identification',
    rule: 'Never invent entity IDs. If an ID is required but unknown, either ask a blocking question or call a lookup tool first.',
    rationale: 'Invented IDs will cause errors or operate on wrong entities. Always resolve references before use.',
    severity: 'critical',
  },
  {
    id: 'use_placeholders',
    category: 'identification',
    rule: 'Use placeholder references (e.g., $ref:created_entity) when IDs will be available from previous tool calls in the plan.',
    rationale: 'Placeholders enable the executor to resolve dependencies between tool calls.',
    severity: 'important',
  },

  // Parameters rules
  {
    id: 'required_args_or_questions',
    category: 'parameters',
    rule: 'If required arguments are missing and cannot be inferred, generate blocking questions. Never guess required parameter values.',
    rationale: 'Missing required arguments cause tool call failures. Better to ask than assume.',
    severity: 'critical',
  },
  {
    id: 'validate_enums',
    category: 'parameters',
    rule: 'When a parameter has enum constraints, only use values from that enum. If the user input doesn\'t map cleanly, ask for clarification.',
    rationale: 'Enum violations cause validation errors. User input may need mapping to valid values.',
    severity: 'important',
  },

  // Safety rules
  {
    id: 'prefer_update_over_create',
    category: 'safety',
    rule: 'Prefer update operations over create when a stable reference to an existing entity is present.',
    rationale: 'Creating duplicates when updating was intended causes data inconsistency.',
    severity: 'important',
  },
  {
    id: 'check_before_delete',
    category: 'safety',
    rule: 'Before deleting entities, verify the target exists and consider if soft-delete or archive is more appropriate.',
    rationale: 'Deletes are often irreversible. Verify intent and consider safer alternatives.',
    severity: 'important',
  },

  // Risk rules
  {
    id: 'high_risk_approval',
    category: 'risk',
    rule: 'High-risk tools require an approval gate. Set needs_approval=true in plan metadata when using high-risk tools.',
    rationale: 'High-risk operations should have human review before execution.',
    severity: 'critical',
  },
  {
    id: 'external_write_label',
    category: 'risk',
    rule: 'If a tool has side_effects="write_external", label that step as needs_approval in the plan.',
    rationale: 'External writes (emails, webhooks, external APIs) are harder to reverse and need oversight.',
    severity: 'important',
  },

  // Chaining rules
  {
    id: 'explicit_chaining',
    category: 'chaining',
    rule: 'When operations must be chained (e.g., create then link), make the chain explicit in the plan with proper depends_on references.',
    rationale: 'Implicit dependencies cause execution order issues. Make dependencies explicit.',
    severity: 'important',
  },
  {
    id: 'notification_explicit',
    category: 'chaining',
    rule: 'Unless a tool contract explicitly states it includes notifications, chain a separate notification tool call if notifications are expected.',
    rationale: 'Don\'t assume tools have side effects they don\'t declare. Be explicit about notifications.',
    severity: 'recommended',
  },

  // Approval rules
  {
    id: 'batch_approval',
    category: 'approval',
    rule: 'When multiple high-risk operations are planned, consider grouping them for a single approval checkpoint rather than individual approvals.',
    rationale: 'Too many approval prompts harm UX. Batch related operations when possible.',
    severity: 'recommended',
  },

  // Reference Resolution rules
  {
    id: 'resolve_refs_before_writes',
    category: 'reference_resolution',
    rule: 'If the request references existing objects ("the workflow we always use", "last playbook", pronouns like "that task", or ordinal references like "step 3"), you MUST resolve those references using context lookup tools BEFORE proposing any write operations.',
    rationale: 'Fuzzy references like "always use" or "last time" must be resolved to explicit IDs before planning writes. Never guess or invent IDs for referenced entities.',
    severity: 'critical',
  },
  {
    id: 'ask_if_ambiguous',
    category: 'reference_resolution',
    rule: 'If a reference cannot be resolved to a single entity with high confidence, ask a clarifying question presenting the top candidates. Do not guess which entity the user meant.',
    rationale: 'Guessing at ambiguous references leads to operating on wrong entities. User disambiguation is preferable to wrong operations.',
    severity: 'critical',
  },
  {
    id: 'use_context_lookup_tools',
    category: 'reference_resolution',
    rule: 'Use the read-only context lookup tools (groovy.*.search, groovy.*.list_recent, groovy.*.get_most_used, groovy.*.get_by_id) to resolve references. These tools have no side effects and can be called freely.',
    rationale: 'Context lookup tools provide the data needed to resolve fuzzy references to explicit IDs without any risk of modifying data.',
    severity: 'important',
  },
  {
    id: 'never_fabricate_entity_refs',
    category: 'reference_resolution',
    rule: 'NEVER fabricate or hallucinate entity IDs, workflow IDs, playbook IDs, or user IDs. If a lookup returns no results and no ID can be determined, report this as a blocking gap.',
    rationale: 'Fabricated IDs will either fail at execution or, worse, operate on an unintended entity that happens to have that ID.',
    severity: 'critical',
  },
];

/**
 * Risk-based rules that apply based on tool risk level
 */
export const RISK_BASED_RULES: Record<RiskLevel, string[]> = {
  low: [
    'Low-risk tools can proceed without explicit approval.',
    'Consider batching multiple low-risk calls for efficiency.',
  ],
  medium: [
    'Medium-risk tools should include clear expected_result descriptions.',
    'Include rollback strategy in plan metadata when available.',
  ],
  high: [
    'High-risk tools MUST have needs_approval=true.',
    'Provide detailed justification for why high-risk operation is necessary.',
    'Consider if a lower-risk alternative exists.',
  ],
};

/**
 * Side-effect based rules
 */
export const SIDE_EFFECT_RULES: Record<SideEffect, string[]> = {
  none: [
    'Read-only tools can be used freely for lookups and validation.',
    'Prefer read-only tools for verification before write operations.',
  ],
  write_canonical: [
    'Write operations to canonical data stores require clear intent.',
    'Include the expected state change in expected_result.',
    'Mark as idempotent=true only if the operation is truly idempotent.',
  ],
  write_external: [
    'External write operations (emails, webhooks, external APIs) need approval gates.',
    'These operations may not be reversible - clearly document intent.',
    'If the operation triggers external notifications, make this explicit.',
  ],
};

/**
 * Format options for prompt injection
 */
export interface SemanticsPackFormatOptions {
  /** Include all rules or just critical ones */
  includeLevel?: 'critical' | 'important' | 'all';
  /** Include rule rationales */
  includeRationales?: boolean;
  /** Include risk-based rules */
  includeRiskRules?: boolean;
  /** Include side-effect rules */
  includeSideEffectRules?: boolean;
  /** Maximum tokens for the pack */
  maxTokens?: number;
}

const DEFAULT_FORMAT_OPTIONS: Required<SemanticsPackFormatOptions> = {
  includeLevel: 'all',
  includeRationales: false,
  includeRiskRules: true,
  includeSideEffectRules: true,
  maxTokens: 1500,
};

/**
 * Get the Tool Semantics Pack formatted for prompt injection
 */
export function getToolSemanticsPack(
  options: SemanticsPackFormatOptions = {}
): string {
  const opts = { ...DEFAULT_FORMAT_OPTIONS, ...options };

  const parts: string[] = [
    '## Tool Usage Rules',
    '',
    'When generating tool calls, follow these rules:',
    '',
  ];

  // Filter rules by severity
  const filteredRules = CORE_SEMANTIC_RULES.filter(rule => {
    if (opts.includeLevel === 'critical') return rule.severity === 'critical';
    if (opts.includeLevel === 'important') return rule.severity !== 'recommended';
    return true;
  });

  // Group rules by category
  const rulesByCategory = groupBy(filteredRules, r => r.category);

  for (const [category, rules] of Object.entries(rulesByCategory)) {
    const categoryTitle = formatCategoryTitle(category as ToolSemanticRule['category']);
    parts.push(`### ${categoryTitle}`);
    parts.push('');

    for (const rule of rules) {
      const severity = rule.severity === 'critical' ? '**CRITICAL**' : rule.severity === 'important' ? '*Important*' : '';
      parts.push(`- ${severity}${severity ? ' ' : ''}${rule.rule}`);
      if (opts.includeRationales) {
        parts.push(`  _Rationale: ${rule.rationale}_`);
      }
    }
    parts.push('');
  }

  // Add risk-based rules
  if (opts.includeRiskRules) {
    parts.push('### Risk Level Guidelines');
    parts.push('');
    for (const [level, rules] of Object.entries(RISK_BASED_RULES)) {
      parts.push(`**${level.toUpperCase()} risk:**`);
      for (const rule of rules) {
        parts.push(`  - ${rule}`);
      }
    }
    parts.push('');
  }

  // Add side-effect rules
  if (opts.includeSideEffectRules) {
    parts.push('### Side Effect Guidelines');
    parts.push('');
    for (const [effect, rules] of Object.entries(SIDE_EFFECT_RULES)) {
      parts.push(`**${effect}:**`);
      for (const rule of rules) {
        parts.push(`  - ${rule}`);
      }
    }
    parts.push('');
  }

  let result = parts.join('\n');

  // Truncate if exceeds token budget (rough estimate: 4 chars/token)
  const maxChars = opts.maxTokens * 4;
  if (result.length > maxChars) {
    result = result.substring(0, maxChars - 100) + '\n\n[Rules truncated for token budget]';
  }

  return result;
}

/**
 * Get only critical rules (minimal version for tight token budgets)
 */
export function getCriticalToolRules(): string {
  return getToolSemanticsPack({
    includeLevel: 'critical',
    includeRationales: false,
    includeRiskRules: false,
    includeSideEffectRules: false,
  });
}

/**
 * Get rules formatted for a specific risk level
 */
export function getRulesForRiskLevel(riskLevel: RiskLevel): string[] {
  return RISK_BASED_RULES[riskLevel];
}

/**
 * Get rules formatted for a specific side effect type
 */
export function getRulesForSideEffect(sideEffect: SideEffect): string[] {
  return SIDE_EFFECT_RULES[sideEffect];
}

/**
 * Estimate token count for the semantics pack
 */
export function estimateSemanticsPackTokens(options: SemanticsPackFormatOptions = {}): number {
  const pack = getToolSemanticsPack(options);
  return Math.ceil(pack.length / 4);
}

/**
 * Helper: group array by key function
 */
function groupBy<T>(arr: T[], keyFn: (item: T) => string): Record<string, T[]> {
  const result: Record<string, T[]> = {};
  for (const item of arr) {
    const key = keyFn(item);
    if (!result[key]) result[key] = [];
    result[key].push(item);
  }
  return result;
}

/**
 * Helper: format category title
 */
function formatCategoryTitle(category: ToolSemanticRule['category']): string {
  const titles: Record<ToolSemanticRule['category'], string> = {
    identification: 'Entity Identification',
    safety: 'Safety & Data Integrity',
    chaining: 'Tool Chaining',
    parameters: 'Parameters & Arguments',
    risk: 'Risk Management',
    approval: 'Approval Gates',
    reference_resolution: 'Reference Resolution',
  };
  return titles[category];
}
