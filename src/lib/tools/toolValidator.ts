/**
 * Tool Validator
 *
 * Validates tool calls against the tool registry deterministically.
 * Used to verify that Planner-generated tool calls are valid.
 */

import type {
  ToolDefinition,
  ToolInjectionBundle,
  CompactTool,
  ToolCallValidation,
  ToolCallError,
  ToolCallWarning,
} from './types';

/**
 * A tool call from an ActionPlan
 */
export interface ToolCall {
  call_id: string;
  tool_name: string;
  parameters: Record<string, unknown>;
  description?: string;
  expected_result?: string;
  sequence: number;
  depends_on: string[];
  idempotent: boolean;
  max_retries: number;
}

/**
 * Result of validating all tool calls in a plan
 */
export interface PlanToolValidationResult {
  valid: boolean;
  totalCalls: number;
  validCalls: number;
  invalidCalls: number;
  unknownTools: string[];
  missingRequiredArgs: Array<{ tool: string; args: string[] }>;
  validations: ToolCallValidation[];
  summary: string;
}

/**
 * Options for tool validation
 */
export interface ToolValidationOptions {
  /** Strict mode - unknown tools are errors, not warnings */
  strict?: boolean;
  /** Check for deprecated tools */
  checkDeprecated?: boolean;
  /** Warn on high-risk tools */
  warnOnHighRisk?: boolean;
}

const DEFAULT_OPTIONS: Required<ToolValidationOptions> = {
  strict: true,
  checkDeprecated: true,
  warnOnHighRisk: true,
};

/**
 * Validate a single tool call against the registry
 */
export function validateToolCall(
  toolCall: ToolCall,
  tools: ToolDefinition[] | CompactTool[],
  options: ToolValidationOptions = {}
): ToolCallValidation {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const errors: ToolCallError[] = [];
  const warnings: ToolCallWarning[] = [];

  // Find the tool definition
  const tool = tools.find(t =>
    'tool_name' in t ? t.tool_name === toolCall.tool_name : t.name === toolCall.tool_name
  );

  if (!tool) {
    errors.push({
      type: 'unknown_tool',
      message: `Tool "${toolCall.tool_name}" not found in registry`,
    });
    return {
      valid: false,
      tool_name: toolCall.tool_name,
      errors,
      warnings,
    };
  }

  // Get the args schema
  const argsSchema = 'tool_name' in tool
    ? tool.args_schema_json as { properties?: Record<string, unknown>; required?: string[] }
    : { properties: tool.args, required: Object.entries(tool.args).filter(([, v]) => v.required).map(([k]) => k) };

  const schemaProperties = argsSchema.properties || {};
  const requiredArgs = argsSchema.required || [];

  // Check for missing required arguments
  for (const requiredArg of requiredArgs) {
    const value = toolCall.parameters[requiredArg];
    if (value === undefined || value === null || value === '') {
      errors.push({
        type: 'missing_arg',
        message: `Required argument "${requiredArg}" is missing`,
        field: requiredArg,
      });
    }
  }

  // Check for extra arguments not in schema
  for (const paramName of Object.keys(toolCall.parameters)) {
    if (!(paramName in schemaProperties)) {
      errors.push({
        type: 'extra_arg',
        message: `Unknown argument "${paramName}" not in tool schema`,
        field: paramName,
      });
    }
  }

  // Type checking for provided arguments
  for (const [paramName, paramValue] of Object.entries(toolCall.parameters)) {
    const propSchema = schemaProperties[paramName] as { type?: string; enum?: string[] } | undefined;
    if (!propSchema) continue;

    const expectedType = propSchema.type;
    const actualType = getValueType(paramValue);

    if (expectedType && expectedType !== 'any' && actualType !== expectedType) {
      // Allow some type coercion
      const compatible = isTypeCompatible(actualType, expectedType, paramValue);
      if (!compatible) {
        errors.push({
          type: 'invalid_arg_type',
          message: `Argument "${paramName}" has type "${actualType}", expected "${expectedType}"`,
          field: paramName,
          expected: expectedType,
          actual: actualType,
        });
      }
    }

    // Check enum constraints
    if (propSchema.enum && !propSchema.enum.includes(paramValue as string)) {
      errors.push({
        type: 'invalid_arg_type',
        message: `Argument "${paramName}" value "${paramValue}" not in allowed values: ${propSchema.enum.join(', ')}`,
        field: paramName,
        expected: propSchema.enum.join('|'),
        actual: String(paramValue),
      });
    }
  }

  // Warnings for tool metadata
  if ('tool_name' in tool) {
    // Check risk level
    if (opts.warnOnHighRisk && tool.risk_level === 'high') {
      warnings.push({
        type: 'risk',
        message: `Tool "${tool.tool_name}" has high risk level`,
      });
    }

    // Check if tool is inactive (deprecated)
    if (opts.checkDeprecated && !tool.is_active) {
      warnings.push({
        type: 'deprecated',
        message: `Tool "${tool.tool_name}" is inactive/deprecated`,
      });
    }
  } else {
    // CompactTool format
    if (opts.warnOnHighRisk && tool.risk === 'high') {
      warnings.push({
        type: 'risk',
        message: `Tool "${tool.name}" has high risk level`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    tool_name: toolCall.tool_name,
    errors,
    warnings,
  };
}

/**
 * Validate all tool calls in a plan
 */
export function validatePlanToolCalls(
  toolCalls: ToolCall[],
  tools: ToolDefinition[] | CompactTool[],
  options: ToolValidationOptions = {}
): PlanToolValidationResult {
  const validations: ToolCallValidation[] = [];
  const unknownTools: string[] = [];
  const missingRequiredArgs: Array<{ tool: string; args: string[] }> = [];
  let validCalls = 0;
  let invalidCalls = 0;

  for (const toolCall of toolCalls) {
    const validation = validateToolCall(toolCall, tools, options);
    validations.push(validation);

    if (validation.valid) {
      validCalls++;
    } else {
      invalidCalls++;

      // Collect specific error types
      const unknownError = validation.errors.find(e => e.type === 'unknown_tool');
      if (unknownError) {
        unknownTools.push(toolCall.tool_name);
      }

      const missingArgs = validation.errors
        .filter(e => e.type === 'missing_arg')
        .map(e => e.field!)
        .filter(Boolean);
      if (missingArgs.length > 0) {
        missingRequiredArgs.push({ tool: toolCall.tool_name, args: missingArgs });
      }
    }
  }

  const valid = invalidCalls === 0;
  const summary = buildValidationSummary(toolCalls.length, validCalls, invalidCalls, unknownTools, missingRequiredArgs);

  return {
    valid,
    totalCalls: toolCalls.length,
    validCalls,
    invalidCalls,
    unknownTools,
    missingRequiredArgs,
    validations,
    summary,
  };
}

/**
 * Validate tool calls using a ToolInjectionBundle
 */
export function validateWithBundle(
  toolCalls: ToolCall[],
  bundle: ToolInjectionBundle,
  options: ToolValidationOptions = {}
): PlanToolValidationResult {
  return validatePlanToolCalls(toolCalls, bundle.tools, options);
}

/**
 * Check if all tool calls use tools from the bundle
 */
export function allToolsInBundle(toolCalls: ToolCall[], bundle: ToolInjectionBundle): boolean {
  const bundleToolNames = new Set(bundle.tools.map(t => t.name));
  return toolCalls.every(tc => bundleToolNames.has(tc.tool_name));
}

/**
 * Get tools used in plan that are not in bundle
 */
export function getUnknownTools(toolCalls: ToolCall[], bundle: ToolInjectionBundle): string[] {
  const bundleToolNames = new Set(bundle.tools.map(t => t.name));
  const unknownTools = toolCalls
    .filter(tc => !bundleToolNames.has(tc.tool_name))
    .map(tc => tc.tool_name);
  return [...new Set(unknownTools)];
}

/**
 * Get a simple type name for a value
 */
function getValueType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/**
 * Check if types are compatible (with some coercion)
 */
function isTypeCompatible(actual: string, expected: string, value: unknown): boolean {
  // Exact match
  if (actual === expected) return true;

  // null is compatible with optional fields
  if (actual === 'null') return true;

  // string can be coerced to number if it's a numeric string
  if (expected === 'number' && actual === 'string') {
    return !isNaN(Number(value));
  }

  // number can be coerced to string
  if (expected === 'string' && actual === 'number') {
    return true;
  }

  // Arrays
  if (expected === 'array' && actual === 'object' && Array.isArray(value)) {
    return true;
  }

  return false;
}

/**
 * Build a human-readable validation summary
 */
function buildValidationSummary(
  total: number,
  valid: number,
  invalid: number,
  unknownTools: string[],
  missingArgs: Array<{ tool: string; args: string[] }>
): string {
  if (invalid === 0) {
    return `All ${total} tool calls valid`;
  }

  const parts: string[] = [`${invalid}/${total} tool calls invalid`];

  if (unknownTools.length > 0) {
    parts.push(`Unknown tools: ${unknownTools.join(', ')}`);
  }

  if (missingArgs.length > 0) {
    const missingParts = missingArgs.map(m => `${m.tool}(${m.args.join(', ')})`);
    parts.push(`Missing required args: ${missingParts.join('; ')}`);
  }

  return parts.join('. ');
}
