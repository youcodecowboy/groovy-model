/**
 * Tool Registry Types
 *
 * Defines types for tool definitions used by the Planner
 */

export type SideEffect = 'none' | 'write_canonical' | 'write_external';
export type RiskLevel = 'low' | 'medium' | 'high';

/**
 * Tool definition as stored in the database
 */
export interface ToolDefinition {
  tool_name: string;
  title: string;
  description: string;
  args_schema_json: object;
  returns_schema_json: object;
  side_effects: SideEffect;
  risk_level: RiskLevel;
  required_permissions: string[];
  tags: string[];
  examples: ToolExample[];
  version: string;
  is_active: boolean;
  notes?: string;
}

export interface ToolExample {
  args: Record<string, unknown>;
  returns: Record<string, unknown>;
  description?: string;
}

/**
 * Toolset definition
 */
export interface ToolsetDefinition {
  toolset_id: string;
  name: string;
  description?: string;
  tool_names: string[];
  is_default: boolean;
  domain?: string;
}

/**
 * Compact tool representation for prompt injection
 * Only includes info needed for the Planner to generate tool calls
 */
export interface CompactTool {
  name: string;
  description: string;
  args: Record<string, ArgSchema>;
  returns: Record<string, ArgSchema>;
  side_effects: SideEffect;
  risk: RiskLevel;
}

export interface ArgSchema {
  type: string;
  description?: string;
  required?: boolean;
  enum?: string[];
  default?: unknown;
}

/**
 * Tool injection bundle for the Planner
 */
export interface ToolInjectionBundle {
  toolset_id: string;
  toolset_name: string;
  tools: CompactTool[];
  prompt_text: string;
  token_estimate: number;
}

/**
 * Injection options
 */
export interface ToolInjectionOptions {
  /** Include examples in the prompt */
  includeExamples?: boolean;
  /** Maximum number of examples per tool */
  maxExamplesPerTool?: number;
  /** Include full JSON schemas (more verbose) */
  includeFullSchemas?: boolean;
  /** Filter to only include certain tags */
  filterTags?: string[];
  /** Exclude tools with certain tags */
  excludeTags?: string[];
  /** Maximum total tokens for the bundle */
  maxTokens?: number;
}

/**
 * Tool call validation result
 */
export interface ToolCallValidation {
  valid: boolean;
  tool_name: string;
  errors: ToolCallError[];
  warnings: ToolCallWarning[];
}

export interface ToolCallError {
  type: 'unknown_tool' | 'missing_arg' | 'invalid_arg_type' | 'extra_arg';
  message: string;
  field?: string;
  expected?: string;
  actual?: string;
}

export interface ToolCallWarning {
  type: 'deprecated' | 'risk' | 'permission';
  message: string;
}
