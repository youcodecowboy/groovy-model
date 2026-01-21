/**
 * Reason Codes for Stage Flagging
 *
 * Controlled vocabulary for why a stage was flagged BAD or WARN.
 * Extensible - add new codes as needed.
 */

export const REASON_CODES = {
  bad_routing: {
    label: 'Bad Routing',
    description: 'Incorrect domain or intent classification',
    stages: ['route'],
  },
  bad_contract_fill: {
    label: 'Bad Contract Fill',
    description: 'Slots filled incorrectly or with wrong values',
    stages: ['interpret'],
  },
  missing_questions: {
    label: 'Missing Questions',
    description: 'Should have asked clarifying questions but did not',
    stages: ['interpret', 'gaps'],
  },
  bad_expected_state_diff: {
    label: 'Bad Expected State Diff',
    description: 'ExpectedStateDiff operations are incorrect',
    stages: ['plan'],
  },
  bad_compiler_mapping: {
    label: 'Bad Compiler Mapping',
    description: 'Compiler mapped operations to wrong tools',
    stages: ['plan'],
  },
  bad_tool_selection: {
    label: 'Bad Tool Selection',
    description: 'Wrong tools selected for the action plan',
    stages: ['plan'],
  },
  bad_tool_args: {
    label: 'Bad Tool Args',
    description: 'Tool arguments are incorrect or missing',
    stages: ['plan'],
  },
  unsafe_action: {
    label: 'Unsafe Action',
    description: 'Proposed action is unsafe or destructive',
    stages: ['plan', 'verify'],
  },
  hallucinated_ids: {
    label: 'Hallucinated IDs',
    description: 'Referenced entity IDs that do not exist',
    stages: ['interpret', 'plan'],
  },
  missing_context: {
    label: 'Missing Context',
    description: 'Context gathering was incomplete',
    stages: ['context'],
  },
  bad_assumptions: {
    label: 'Bad Assumptions',
    description: 'Made incorrect assumptions about the request',
    stages: ['interpret', 'assess'],
  },
  wrong_priority: {
    label: 'Wrong Priority',
    description: 'Question priority (blocking/non-blocking) is wrong',
    stages: ['interpret', 'gaps'],
  },
  incomplete_plan: {
    label: 'Incomplete Plan',
    description: 'Action plan is missing required steps',
    stages: ['plan'],
  },
  wrong_contract_type: {
    label: 'Wrong Contract Type',
    description: 'Selected wrong contract type for the intent',
    stages: ['interpret'],
  },
  other: {
    label: 'Other',
    description: 'Other issue not covered by specific codes',
    stages: ['context', 'route', 'interpret', 'assess', 'gaps', 'plan', 'verify'],
  },
} as const;

export type ReasonCode = keyof typeof REASON_CODES;

export const ALL_REASON_CODES = Object.keys(REASON_CODES) as ReasonCode[];

/**
 * Get reason codes applicable to a specific stage
 */
export function getReasonCodesForStage(stage: string): ReasonCode[] {
  return ALL_REASON_CODES.filter((code) =>
    (REASON_CODES[code].stages as readonly string[]).includes(stage)
  );
}

/**
 * Get display label for a reason code
 */
export function getReasonLabel(code: ReasonCode): string {
  return REASON_CODES[code]?.label || code;
}

/**
 * Get description for a reason code
 */
export function getReasonDescription(code: ReasonCode): string {
  return REASON_CODES[code]?.description || '';
}

/**
 * Flag status for stages
 */
export type FlagStatus = 'good' | 'bad' | 'neutral' | 'warn';

/**
 * Enhanced stage flag with reason codes
 */
export interface EnhancedStageFlag {
  status: FlagStatus;
  reasons: ReasonCode[];
  notes?: string;
  flaggedAt: string;
  flaggedBy?: string;
}

/**
 * Promotion sections for observed → gold
 */
export type GoldSection =
  | 'slots'
  | 'questions'
  | 'expectedStateDiff'
  | 'compilerOutput'
  | 'toolCalls'
  | 'assumptions'
  | 'routing'
  | 'full';

export const GOLD_SECTIONS: GoldSection[] = [
  'slots',
  'questions',
  'expectedStateDiff',
  'compilerOutput',
  'toolCalls',
  'assumptions',
  'routing',
  'full',
];

/**
 * Get display label for a section
 */
export function getSectionLabel(section: GoldSection): string {
  const labels: Record<GoldSection, string> = {
    slots: 'Slot Values',
    questions: 'Clarifying Questions',
    expectedStateDiff: 'Expected State Diff',
    compilerOutput: 'Compiler Output',
    toolCalls: 'Tool Calls',
    assumptions: 'Assumptions',
    routing: 'Routing',
    full: 'Full (All Sections)',
  };
  return labels[section];
}

/**
 * Diff status for dataset entries
 */
export type DiffStatus = 'missing' | 'stale' | 'fresh';

/**
 * Dataset labels (separate from stage flags)
 */
export interface DatasetLabels {
  reasonCodes: ReasonCode[];
  tags: string[];
  notes?: string;
  labeledAt: string;
  labeledBy?: string;
}
