/**
 * Tool Example Validator
 *
 * Validates tool examples against both args and returns schemas.
 * Also checks for side-effect consistency.
 */

import type {
  ToolDefinition,
  ToolExample,
  SideEffect,
} from './types';
import { validateToolCall, type ToolCall } from './toolValidator';
import { validateToolReturn, type ToolReturn } from './toolReturnValidator';

/**
 * Side-effect implications from return fields
 * Maps return field names/patterns to implied side effects
 */
const RETURN_FIELD_SIDE_EFFECT_IMPLICATIONS: Record<string, SideEffect[]> = {
  // Fields that imply write_external
  notified_users: ['write_external'],
  notification_sent: ['write_external'],
  email_sent: ['write_external'],
  sms_sent: ['write_external'],
  webhook_triggered: ['write_external'],
  external_id: ['write_external'],
  external_reference: ['write_external'],
  synced_to: ['write_external'],

  // Fields that imply write_canonical
  created_id: ['write_canonical'],
  updated_at: ['write_canonical'],
  modified_at: ['write_canonical'],
  record_id: ['write_canonical'],
  entity_id: ['write_canonical'],
  inserted_at: ['write_canonical'],
  deleted: ['write_canonical'],
};

/**
 * Example validation status
 */
export type ExampleValidationStatus = 'valid' | 'invalid' | 'warning';

/**
 * Issue severity
 */
export type IssueSeverity = 'error' | 'warning' | 'info';

/**
 * A validation issue
 */
export interface ExampleValidationIssue {
  severity: IssueSeverity;
  category: 'args' | 'returns' | 'side_effects' | 'consistency';
  field?: string;
  message: string;
  expected?: string;
  actual?: string;
}

/**
 * Result of validating a single example
 */
export interface ExampleValidationResult {
  exampleIndex: number;
  status: ExampleValidationStatus;
  issues: ExampleValidationIssue[];
  argsValid: boolean;
  returnsValid: boolean;
  sideEffectsConsistent: boolean;
}

/**
 * Result of validating all examples for a tool
 */
export interface ToolExampleValidationResult {
  tool_name: string;
  totalExamples: number;
  validExamples: number;
  invalidExamples: number;
  warningExamples: number;
  overallStatus: ExampleValidationStatus;
  exampleResults: ExampleValidationResult[];
  summary: string;
}

/**
 * Options for example validation
 */
export interface ExampleValidationOptions {
  /** Whether to check side-effect consistency (default: true) */
  checkSideEffects?: boolean;
  /** Whether extra fields in returns are warnings or errors (default: warning) */
  strictReturns?: boolean;
  /** Whether to validate each example (default: true) */
  validateAllExamples?: boolean;
}

const DEFAULT_OPTIONS: Required<ExampleValidationOptions> = {
  checkSideEffects: true,
  strictReturns: false,
  validateAllExamples: true,
};

/**
 * Validate a single tool example
 */
export function validateSingleExample(
  tool: ToolDefinition,
  example: ToolExample,
  exampleIndex: number,
  options: ExampleValidationOptions = {}
): ExampleValidationResult {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const issues: ExampleValidationIssue[] = [];

  // Validate args using existing validateToolCall
  const toolCall: ToolCall = {
    call_id: `example_${exampleIndex}`,
    tool_name: tool.tool_name,
    parameters: example.args,
    sequence: 0,
    depends_on: [],
    idempotent: false,
    max_retries: 0,
  };

  const argsValidation = validateToolCall(toolCall, [tool], { strict: true });
  const argsValid = argsValidation.valid;

  for (const error of argsValidation.errors) {
    issues.push({
      severity: 'error',
      category: 'args',
      field: error.field,
      message: error.message,
      expected: error.expected,
      actual: error.actual,
    });
  }

  for (const warning of argsValidation.warnings) {
    issues.push({
      severity: 'warning',
      category: 'args',
      message: warning.message,
    });
  }

  // Validate returns using validateToolReturn
  const toolReturn: ToolReturn = {
    tool_name: tool.tool_name,
    output: example.returns,
  };

  const returnsValidation = validateToolReturn(toolReturn, [tool], { strict: opts.strictReturns });
  const returnsValid = returnsValidation.valid;

  for (const error of returnsValidation.errors) {
    issues.push({
      severity: 'error',
      category: 'returns',
      field: error.field,
      message: error.message,
      expected: error.expected,
      actual: error.actual,
    });
  }

  for (const warning of returnsValidation.warnings) {
    issues.push({
      severity: 'warning',
      category: 'returns',
      field: warning.field,
      message: warning.message,
    });
  }

  // Check side-effect consistency
  let sideEffectsConsistent = true;
  if (opts.checkSideEffects) {
    const sideEffectIssues = checkSideEffectConsistency(tool, example);
    issues.push(...sideEffectIssues);
    sideEffectsConsistent = !sideEffectIssues.some(i => i.severity === 'error');
  }

  // Determine overall status
  const hasErrors = issues.some(i => i.severity === 'error');
  const hasWarnings = issues.some(i => i.severity === 'warning');
  const status: ExampleValidationStatus = hasErrors ? 'invalid' : hasWarnings ? 'warning' : 'valid';

  return {
    exampleIndex,
    status,
    issues,
    argsValid,
    returnsValid,
    sideEffectsConsistent,
  };
}

/**
 * Check side-effect consistency between example output and tool declaration
 */
function checkSideEffectConsistency(
  tool: ToolDefinition,
  example: ToolExample
): ExampleValidationIssue[] {
  const issues: ExampleValidationIssue[] = [];
  const declaredSideEffects = tool.side_effects;

  // Check if return fields imply side effects not declared
  for (const [field, value] of Object.entries(example.returns)) {
    // Skip if value is null/undefined/empty
    if (value === null || value === undefined) continue;
    if (Array.isArray(value) && value.length === 0) continue;

    // Check field name patterns
    const fieldLower = field.toLowerCase();
    for (const [pattern, impliedEffects] of Object.entries(RETURN_FIELD_SIDE_EFFECT_IMPLICATIONS)) {
      if (fieldLower.includes(pattern.toLowerCase())) {
        for (const implied of impliedEffects) {
          // Check if the declared side_effects covers this
          if (!sideEffectCovers(declaredSideEffects, implied)) {
            issues.push({
              severity: 'warning',
              category: 'side_effects',
              field,
              message: `Return field "${field}" with value implies side effect "${implied}" but tool declares "${declaredSideEffects}"`,
              expected: implied,
              actual: declaredSideEffects,
            });
          }
        }
      }
    }
  }

  // Check if returns include creation/update confirmation but side_effects is 'none'
  if (declaredSideEffects === 'none') {
    const creationFields = ['id', 'created_at', 'created_id', 'entity_id', 'record_id'];
    for (const field of creationFields) {
      if (field in example.returns && example.returns[field] !== null) {
        issues.push({
          severity: 'warning',
          category: 'side_effects',
          field,
          message: `Return field "${field}" suggests data was created/modified but side_effects is "none"`,
          expected: 'write_canonical',
          actual: 'none',
        });
        break; // Only report once
      }
    }
  }

  return issues;
}

/**
 * Check if a declared side_effect covers an implied side_effect
 */
function sideEffectCovers(declared: SideEffect, implied: SideEffect): boolean {
  if (declared === implied) return true;

  // write_external covers write_canonical in terms of "does something"
  // But they're different categories, so be conservative
  if (declared === 'write_external' && implied === 'write_canonical') return false;
  if (declared === 'write_canonical' && implied === 'write_external') return false;

  // 'none' covers nothing
  if (declared === 'none') return false;

  return false;
}

/**
 * Validate all examples for a tool
 */
export function validateToolExamples(
  tool: ToolDefinition,
  options: ExampleValidationOptions = {}
): ToolExampleValidationResult {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const exampleResults: ExampleValidationResult[] = [];

  // Validate each example
  for (let i = 0; i < tool.examples.length; i++) {
    const example = tool.examples[i];
    const result = validateSingleExample(tool, example, i, opts);
    exampleResults.push(result);
  }

  // Count by status
  const validExamples = exampleResults.filter(r => r.status === 'valid').length;
  const invalidExamples = exampleResults.filter(r => r.status === 'invalid').length;
  const warningExamples = exampleResults.filter(r => r.status === 'warning').length;

  // Determine overall status
  let overallStatus: ExampleValidationStatus = 'valid';
  if (invalidExamples > 0) {
    overallStatus = 'invalid';
  } else if (warningExamples > 0) {
    overallStatus = 'warning';
  }

  // Build summary
  const summary = buildExampleValidationSummary(
    tool.tool_name,
    tool.examples.length,
    validExamples,
    invalidExamples,
    warningExamples
  );

  return {
    tool_name: tool.tool_name,
    totalExamples: tool.examples.length,
    validExamples,
    invalidExamples,
    warningExamples,
    overallStatus,
    exampleResults,
    summary,
  };
}

/**
 * Validate examples for multiple tools
 */
export function validateAllToolExamples(
  tools: ToolDefinition[],
  options: ExampleValidationOptions = {}
): ToolExampleValidationResult[] {
  return tools.map(tool => validateToolExamples(tool, options));
}

/**
 * Quick check if a tool's examples are valid
 */
export function areToolExamplesValid(
  tool: ToolDefinition,
  options: ExampleValidationOptions = {}
): boolean {
  if (tool.examples.length === 0) return true;
  const result = validateToolExamples(tool, options);
  return result.overallStatus === 'valid';
}

/**
 * Build a human-readable summary
 */
function buildExampleValidationSummary(
  toolName: string,
  total: number,
  valid: number,
  invalid: number,
  warning: number
): string {
  if (total === 0) {
    return `${toolName}: No examples defined`;
  }

  if (invalid === 0 && warning === 0) {
    return `${toolName}: All ${total} example(s) valid`;
  }

  const parts: string[] = [`${toolName}:`];

  if (invalid > 0) {
    parts.push(`${invalid} invalid`);
  }
  if (warning > 0) {
    parts.push(`${warning} with warnings`);
  }
  if (valid > 0) {
    parts.push(`${valid} valid`);
  }

  return `${parts[0]} ${parts.slice(1).join(', ')} (${total} total)`;
}
