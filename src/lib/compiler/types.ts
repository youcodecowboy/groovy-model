/**
 * Compiler Types
 *
 * Types for the ExpectedStateDiff to ToolCall compiler.
 */

import type { StateDiffOperation, ExpectedStateDiff } from '../stateDiff';
import type { ToolCall } from '../tools/toolValidator';
import type { ToolCallValidation } from '../tools/types';

/**
 * Mapping from operation type to tool names
 */
export interface OperationToolMapping {
  operation_type: StateDiffOperation['type'];
  entity_type?: string;
  tool_name: string;
  priority: number;
}

/**
 * Compilation diagnostic
 */
export interface CompileDiagnostic {
  level: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  operation_id?: string;
  tool_name?: string;
  field?: string;
}

/**
 * Compiled tool call with metadata
 */
export interface CompiledToolCall extends ToolCall {
  /** Source operation ID */
  source_operation_id: string;
  /** Whether this call needs approval */
  needs_approval: boolean;
  /** Unresolved references that need runtime resolution */
  unresolved_refs: Array<{
    param_path: string;
    ref_type: 'temp_ref' | 'lookup' | 'input_ref';
    ref_value: string;
  }>;
}

/**
 * Compilation result for a single operation
 */
export interface OperationCompileResult {
  operation_id: string;
  operation_type: StateDiffOperation['type'];
  success: boolean;
  tool_calls: CompiledToolCall[];
  diagnostics: CompileDiagnostic[];
}

/**
 * Overall compilation result
 */
export interface CompilerOutput {
  success: boolean;
  diff_id: string;
  compiled_at: string;

  /** Compiled tool calls in execution order */
  tool_calls: CompiledToolCall[];

  /** Results per operation */
  operation_results: OperationCompileResult[];

  /** All diagnostics */
  diagnostics: CompileDiagnostic[];

  /** Tool validation results */
  validation?: {
    valid: boolean;
    validations: ToolCallValidation[];
    summary: string;
  };

  /** Coverage metrics */
  coverage: {
    total_operations: number;
    compiled_operations: number;
    coverage_percentage: number;
    uncompilable_operations: string[];
  };

  /** Summary */
  summary: string;
}

/**
 * Compiler options
 */
export interface CompilerOptions {
  /** Tool mappings (operation type -> tool name) */
  toolMappings?: OperationToolMapping[];
  /** Validate tool calls after compilation */
  validateCalls?: boolean;
  /** Continue compilation on errors */
  continueOnError?: boolean;
  /** Generate idempotent calls where possible */
  preferIdempotent?: boolean;
  /** Default max retries for calls */
  defaultMaxRetries?: number;
}

/**
 * Compiler context during compilation
 */
export interface CompilerContext {
  /** Sequence counter for tool calls */
  sequence: number;
  /** Map of temp_ref to call_id for dependencies */
  tempRefToCallId: Map<string, string>;
  /** Generated call IDs */
  callIds: Set<string>;
  /** Current diagnostics */
  diagnostics: CompileDiagnostic[];
}
