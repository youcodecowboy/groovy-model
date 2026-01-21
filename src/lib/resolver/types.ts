/**
 * Resolver Types
 *
 * Types for the Reference Resolution system that resolves entity references
 * (like "the workflow we always use") to explicit IDs before planning.
 */

// ===== Rule Types =====

export interface ResolverRulePattern {
  type: 'phrase' | 'regex' | 'keyword';
  value: string;
  weight: number;
  examples?: string[];
}

export interface RetrievalPlanStep {
  tool_name: string;
  args_template: Record<string, unknown>;
  max_results: number;
  purpose: string;
  order: number;
  condition?: string;
}

export interface RankingWeights {
  recency: number;
  usage: number;
  tagMatch: number;
  nameMatch: number;
  contextMatch: number;
}

export interface RankingConfig {
  method: 'heuristic' | 'llm' | 'hybrid';
  weights: RankingWeights;
  llm_prompt_template?: string;
}

export interface DisambiguationConfig {
  ask_if_ambiguous: boolean;
  max_candidates: number;
  question_template: string;
  include_previews: boolean;
}

export interface ThresholdConfig {
  auto_resolve_min_confidence: number;
  ask_min_confidence: number;
  min_pattern_score?: number;
}

export interface ResolverRule {
  rule_id: string;
  name: string;
  description?: string;
  is_active: boolean;
  applies_to_concepts: string[];
  applies_to_slots: string[];
  patterns: ResolverRulePattern[];
  required_slots: string[];
  retrieval_plan: RetrievalPlanStep[];
  ranking: RankingConfig;
  disambiguation: DisambiguationConfig;
  thresholds: ThresholdConfig;
  examples: ResolverRuleExample[];
  version: number;
  domain?: string;
  priority: number;
}

export interface ResolverRuleExample {
  input_text: string;
  context?: Record<string, unknown>;
  expected_tool_calls?: Array<{
    tool_name: string;
    args: Record<string, unknown>;
  }>;
  expected_resolution?: {
    resolved_id?: string;
    candidates?: Array<Record<string, unknown>>;
    status: 'resolved' | 'ambiguous' | 'missing';
  };
  notes?: string;
}

// ===== Resolution Types =====

export type ResolutionStatus = 'resolved' | 'ambiguous' | 'missing' | 'unchanged';

export interface ResolutionCandidate {
  id: string;
  name: string;
  score: number;
  why: string;
  entity?: Record<string, unknown>;
  scores?: CandidateScores;
}

export interface CandidateScores {
  recency: number;
  usage: number;
  tagMatch: number;
  nameMatch: number;
  contextMatch: number;
  total: number;
}

export interface ToolCallRecord {
  tool_name: string;
  args: Record<string, unknown>;
  result?: unknown;
  result_count?: number;
  duration_ms?: number;
  error?: string;
}

export interface BlockingQuestion {
  question_id: string;
  question: string;
  candidates: ResolutionCandidate[];
  slot_name: string;
  draft_index: number;
}

export interface RankingTrace {
  candidate_id: string;
  scores: CandidateScores;
  total_score: number;
}

export interface ResolvedRef {
  draft_index: number;
  slot_name: string;
  original_ref: unknown;
  status: ResolutionStatus;
  resolved_id?: string;
  resolved_entity?: Record<string, unknown>;
  candidates?: ResolutionCandidate[];
  tool_calls_made: ToolCallRecord[];
  confidence: number;
  blocking_question?: BlockingQuestion;
  rule_used?: string;
  ranking_trace?: RankingTrace[];
}

// ===== Input/Output Types =====

export interface ResolverInput {
  /** Contract drafts from Interpreter stage */
  contractDrafts: ContractDraftForResolver[];
  /** Context from the run (domain, user, team, etc.) */
  context: ResolverContext;
  /** Active resolver rules to use */
  rules: ResolverRule[];
  /** Fixture data for mock execution (optional) */
  fixtures?: ResolverFixtures;
}

export interface ContractDraftForResolver {
  contractType: string;
  confidence: number;
  slotValues: Record<string, unknown>;
  entities: Array<{
    id?: string;
    type?: string;
    name?: string;
    value?: unknown;
    needs_resolution?: boolean;
    reference_text?: string;
  }>;
  conceptClassification?: {
    chosenConcept: string;
    rationale: string;
    confidence: number;
  };
  openQuestions: Array<{
    questionId: string;
    question: string;
    forSlot: string;
    priority: string;
  }>;
  assumptions: Array<{
    assumption: string;
    confidence: number;
  }>;
}

export interface ResolverContext {
  domain: string;
  user_id?: string;
  team_id?: string;
  org_id?: string;
  recent_entities?: Array<{
    type: string;
    id: string;
    name: string;
    accessed_at: string;
  }>;
  conversation_context?: string;
  extracted_keywords?: string[];
}

export interface ResolverOutput {
  /** Per-slot resolution results */
  resolved_refs: ResolvedRef[];
  /** Updated contract drafts with resolved IDs */
  updated_drafts: ContractDraftForResolver[];
  /** Rules that matched and were used */
  rules_matched: string[];
  /** Total number of tool calls made */
  total_tool_calls: number;
  /** Total duration of resolution */
  total_duration_ms: number;
  /** Whether all refs were resolved */
  all_resolved: boolean;
  /** Questions that need user input */
  blocking_questions: BlockingQuestion[];
}

// ===== Fixture Types =====

export interface ResolverFixtures {
  fixture_id: string;
  domain?: string;
  workflows?: FixtureWorkflow[];
  playbooks?: FixturePlaybook[];
  tasks?: FixtureTask[];
  users?: FixtureUser[];
  teams?: FixtureTeam[];
  items?: FixtureItem[];
  usage_stats?: {
    workflow_usage?: Record<string, number>;
    playbook_usage?: Record<string, number>;
    last_accessed?: Record<string, string>;
  };
  aliases?: {
    workflows?: Record<string, string>;
    playbooks?: Record<string, string>;
    users?: Record<string, string>;
  };
}

export interface FixtureWorkflow {
  id: string;
  name: string;
  description?: string;
  tags: string[];
  domain?: string;
  stages?: Array<{
    stage_id: string;
    name: string;
    order: number;
  }>;
  usage_count?: number;
  usage_score?: number;
  last_used_at?: string;
  updated_at?: string;
}

export interface FixturePlaybook {
  id: string;
  name: string;
  description?: string;
  tags: string[];
  domain?: string;
  trigger_type?: string;
  run_count?: number;
  usage_score?: number;
  last_used_at?: string;
}

export interface FixtureTask {
  id: string;
  name: string;
  description?: string;
  status?: string;
  assignee?: {
    id: string;
    name: string;
  };
  workflow_id?: string;
  due_date?: string;
  priority?: string;
}

export interface FixtureUser {
  id: string;
  name: string;
  email?: string;
  role?: string;
  team_id?: string;
}

export interface FixtureTeam {
  id: string;
  name: string;
  domain?: string;
  member_count?: number;
}

export interface FixtureItem {
  id: string;
  code: string;
  code_type: string;
  name: string;
  type: string;
  status?: string;
  location?: {
    id: string;
    name: string;
  };
}

// ===== Pattern Matching Types =====

export interface PatternMatchResult {
  rule: ResolverRule;
  pattern: ResolverRulePattern;
  matched_text: string;
  score: number;
  extracted_values?: Record<string, string>;
}

export interface RuleMatchResult {
  rule: ResolverRule;
  total_score: number;
  matched_patterns: PatternMatchResult[];
  applicable_slots: string[];
}
