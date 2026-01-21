/**
 * Tool Return Validator
 *
 * Validates tool outputs against the returns_schema_json deterministically.
 * Mirrors the approach used in validateToolCall for inputs.
 */

import type {
  ToolDefinition,
  ToolInjectionBundle,
  CompactTool,
} from './types';

/**
 * A tool return/output
 */
export interface ToolReturn {
  tool_name: string;
  output: Record<string, unknown>;
}

/**
 * Error types for return validation
 */
export type ReturnErrorType =
  | 'unknown_tool'
  | 'missing_field'
  | 'invalid_field_type'
  | 'extra_field'
  | 'enum_violation';

/**
 * Return validation error
 */
export interface ReturnValidationError {
  type: ReturnErrorType;
  message: string;
  field?: string;
  expected?: string;
  actual?: string;
}

/**
 * Return validation warning
 */
export interface ReturnValidationWarning {
  type: 'extra_field' | 'undocumented';
  message: string;
  field?: string;
}

/**
 * Result of validating a tool return
 */
export interface ToolReturnValidation {
  valid: boolean;
  tool_name: string;
  errors: ReturnValidationError[];
  warnings: ReturnValidationWarning[];
}

/**
 * Options for return validation
 */
export interface ReturnValidationOptions {
  /** Strict mode - extra fields are errors, not warnings */
  strict?: boolean;
  /** Allow missing optional fields (default: true) */
  allowMissingOptional?: boolean;
}

const DEFAULT_OPTIONS: Required<ReturnValidationOptions> = {
  strict: false,
  allowMissingOptional: true,
};

/**
 * Validate a tool return against the registry
 */
export function validateToolReturn(
  toolReturn: ToolReturn,
  tools: ToolDefinition[] | CompactTool[],
  options: ReturnValidationOptions = {}
): ToolReturnValidation {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const errors: ReturnValidationError[] = [];
  const warnings: ReturnValidationWarning[] = [];

  // Find the tool definition
  const tool = tools.find(t =>
    'tool_name' in t ? t.tool_name === toolReturn.tool_name : t.name === toolReturn.tool_name
  );

  if (!tool) {
    errors.push({
      type: 'unknown_tool',
      message: `Tool "${toolReturn.tool_name}" not found in registry`,
    });
    return {
      valid: false,
      tool_name: toolReturn.tool_name,
      errors,
      warnings,
    };
  }

  // Get the returns schema
  const returnsSchema = 'tool_name' in tool
    ? tool.returns_schema_json as { properties?: Record<string, unknown>; required?: string[] }
    : { properties: tool.returns, required: Object.entries(tool.returns).filter(([, v]) => v.required).map(([k]) => k) };

  const schemaProperties = returnsSchema.properties || {};
  const requiredFields = returnsSchema.required || [];

  // Check for missing required fields
  for (const requiredField of requiredFields) {
    const value = toolReturn.output[requiredField];
    if (value === undefined || value === null) {
      errors.push({
        type: 'missing_field',
        message: `Required return field "${requiredField}" is missing`,
        field: requiredField,
      });
    }
  }

  // Check for extra fields not in schema
  for (const fieldName of Object.keys(toolReturn.output)) {
    if (!(fieldName in schemaProperties)) {
      if (opts.strict) {
        errors.push({
          type: 'extra_field',
          message: `Unexpected return field "${fieldName}" not in schema`,
          field: fieldName,
        });
      } else {
        warnings.push({
          type: 'extra_field',
          message: `Return field "${fieldName}" not defined in schema`,
          field: fieldName,
        });
      }
    }
  }

  // Type checking for provided fields
  for (const [fieldName, fieldValue] of Object.entries(toolReturn.output)) {
    const propSchema = schemaProperties[fieldName] as { type?: string; enum?: string[] } | undefined;
    if (!propSchema) continue;

    const expectedType = propSchema.type;
    const actualType = getValueType(fieldValue);

    if (expectedType && expectedType !== 'any' && actualType !== expectedType) {
      // Allow some type coercion
      const compatible = isTypeCompatible(actualType, expectedType, fieldValue);
      if (!compatible) {
        errors.push({
          type: 'invalid_field_type',
          message: `Return field "${fieldName}" has type "${actualType}", expected "${expectedType}"`,
          field: fieldName,
          expected: expectedType,
          actual: actualType,
        });
      }
    }

    // Check enum constraints
    if (propSchema.enum && !propSchema.enum.includes(fieldValue as string)) {
      errors.push({
        type: 'enum_violation',
        message: `Return field "${fieldName}" value "${fieldValue}" not in allowed values: ${propSchema.enum.join(', ')}`,
        field: fieldName,
        expected: propSchema.enum.join('|'),
        actual: String(fieldValue),
      });
    }
  }

  return {
    valid: errors.length === 0,
    tool_name: toolReturn.tool_name,
    errors,
    warnings,
  };
}

/**
 * Validate a tool return using a ToolInjectionBundle
 */
export function validateReturnWithBundle(
  toolReturn: ToolReturn,
  bundle: ToolInjectionBundle,
  options: ReturnValidationOptions = {}
): ToolReturnValidation {
  return validateToolReturn(toolReturn, bundle.tools, options);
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
