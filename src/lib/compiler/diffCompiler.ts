/**
 * Diff Compiler
 *
 * Deterministically compiles ExpectedStateDiff operations into validated ToolCalls.
 */

import { v4 as uuidv4 } from 'uuid';
import type {
  ExpectedStateDiff,
  StateDiffOperation,
  EntityRef,
  FieldUpdate,
  CreateEntityOp,
  UpdateEntityOp,
  DeleteEntityOp,
  LinkEntitiesOp,
  TransitionStateOp,
  ExecuteActionOp,
} from '../stateDiff';
import type {
  ToolDefinition,
  ToolInjectionBundle,
  CompactTool,
} from '../tools/types';
import { validatePlanToolCalls } from '../tools/toolValidator';
import type {
  CompilerOutput,
  CompiledToolCall,
  OperationCompileResult,
  CompileDiagnostic,
  CompilerOptions,
  CompilerContext,
  OperationToolMapping,
} from './types';

/**
 * Default tool mappings for common operation types
 */
const DEFAULT_TOOL_MAPPINGS: OperationToolMapping[] = [
  // Task operations
  { operation_type: 'create_entity', entity_type: 'task', tool_name: 'groovy.task.create', priority: 1 },
  { operation_type: 'update_entity', entity_type: 'task', tool_name: 'groovy.task.update', priority: 1 },
  { operation_type: 'delete_entity', entity_type: 'task', tool_name: 'groovy.task.delete', priority: 1 },
  { operation_type: 'transition_state', entity_type: 'task', tool_name: 'groovy.task.transition', priority: 1 },

  // Workflow operations
  { operation_type: 'create_entity', entity_type: 'workflow', tool_name: 'groovy.workflow.create', priority: 1 },
  { operation_type: 'update_entity', entity_type: 'workflow', tool_name: 'groovy.workflow.update', priority: 1 },
  { operation_type: 'add_workflow_stage', tool_name: 'groovy.workflow.addStage', priority: 1 },
  { operation_type: 'set_stage_io', tool_name: 'groovy.workflow.setStageIO', priority: 1 },

  // Entity operations (generic fallbacks)
  { operation_type: 'create_entity', tool_name: 'groovy.entity.create', priority: 10 },
  { operation_type: 'update_entity', tool_name: 'groovy.entity.update', priority: 10 },
  { operation_type: 'delete_entity', tool_name: 'groovy.entity.delete', priority: 10 },

  // Relation operations
  { operation_type: 'link_entities', tool_name: 'groovy.entity.link', priority: 1 },
  { operation_type: 'unlink_entities', tool_name: 'groovy.entity.unlink', priority: 1 },

  // Action operations
  { operation_type: 'execute_action', tool_name: 'groovy.action.execute', priority: 10 },
];

const DEFAULT_OPTIONS: Required<CompilerOptions> = {
  toolMappings: DEFAULT_TOOL_MAPPINGS,
  validateCalls: true,
  continueOnError: true,
  preferIdempotent: true,
  defaultMaxRetries: 2,
};

/**
 * Compile an ExpectedStateDiff into ToolCalls
 */
export function compileDiff(
  diff: ExpectedStateDiff,
  tools: ToolDefinition[] | CompactTool[] | ToolInjectionBundle,
  options: CompilerOptions = {}
): CompilerOutput {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const startTime = Date.now();

  // Extract tools array
  const toolsArray: (ToolDefinition | CompactTool)[] = 'tools' in tools
    ? tools.tools
    : tools;

  // Build tool name set for lookup
  const availableTools = new Set(toolsArray.map(t =>
    'tool_name' in t ? t.tool_name : t.name
  ));

  // Initialize context
  const context: CompilerContext = {
    sequence: 1,
    tempRefToCallId: new Map(),
    callIds: new Set(),
    diagnostics: [],
  };

  // Compile each operation
  const operationResults: OperationCompileResult[] = [];
  const allToolCalls: CompiledToolCall[] = [];
  let compiledOperations = 0;
  const uncompilableOperations: string[] = [];

  for (const operation of diff.operations) {
    const result = compileOperation(
      operation,
      toolsArray,
      availableTools,
      opts,
      context
    );

    operationResults.push(result);

    if (result.success) {
      compiledOperations++;
      allToolCalls.push(...result.tool_calls);
    } else {
      uncompilableOperations.push(operation.operation_id);
      if (!opts.continueOnError) {
        break;
      }
    }
  }

  // Validate compiled tool calls if requested
  let validation;
  if (opts.validateCalls && allToolCalls.length > 0) {
    const validationResult = validatePlanToolCalls(allToolCalls, toolsArray as ToolDefinition[]);
    validation = {
      valid: validationResult.valid,
      validations: validationResult.validations,
      summary: validationResult.summary,
    };

    if (!validationResult.valid) {
      context.diagnostics.push({
        level: 'error',
        code: 'VALIDATION_FAILED',
        message: validationResult.summary,
      });
    }
  }

  // Calculate coverage
  const totalOperations = diff.operations.length;
  const coveragePercentage = totalOperations > 0
    ? (compiledOperations / totalOperations) * 100
    : 100;

  // Determine overall success
  const hasErrors = context.diagnostics.some(d => d.level === 'error');
  const success = !hasErrors && compiledOperations === totalOperations;

  // Generate summary
  const summary = generateCompileSummary(
    compiledOperations,
    totalOperations,
    allToolCalls.length,
    context.diagnostics,
    validation
  );

  return {
    success,
    diff_id: diff.diff_id,
    compiled_at: new Date().toISOString(),
    tool_calls: allToolCalls,
    operation_results: operationResults,
    diagnostics: context.diagnostics,
    validation,
    coverage: {
      total_operations: totalOperations,
      compiled_operations: compiledOperations,
      coverage_percentage: coveragePercentage,
      uncompilable_operations: uncompilableOperations,
    },
    summary,
  };
}

/**
 * Compile a single operation to tool calls
 */
function compileOperation(
  operation: StateDiffOperation,
  tools: (ToolDefinition | CompactTool)[],
  availableTools: Set<string>,
  options: Required<CompilerOptions>,
  context: CompilerContext
): OperationCompileResult {
  const diagnostics: CompileDiagnostic[] = [];
  const toolCalls: CompiledToolCall[] = [];

  try {
    switch (operation.type) {
      case 'create_entity':
        compileCreateEntity(operation, tools, availableTools, options, context, toolCalls, diagnostics);
        break;
      case 'update_entity':
        compileUpdateEntity(operation, tools, availableTools, options, context, toolCalls, diagnostics);
        break;
      case 'delete_entity':
        compileDeleteEntity(operation, tools, availableTools, options, context, toolCalls, diagnostics);
        break;
      case 'link_entities':
        compileLinkEntities(operation, tools, availableTools, options, context, toolCalls, diagnostics);
        break;
      case 'transition_state':
        compileTransitionState(operation, tools, availableTools, options, context, toolCalls, diagnostics);
        break;
      case 'execute_action':
        compileExecuteAction(operation, tools, availableTools, options, context, toolCalls, diagnostics);
        break;
      case 'batch':
        // Recursively compile batch operations
        for (const subOp of operation.operations) {
          const subResult = compileOperation(subOp, tools, availableTools, options, context);
          toolCalls.push(...subResult.tool_calls);
          diagnostics.push(...subResult.diagnostics);
        }
        break;
      default:
        diagnostics.push({
          level: 'warning',
          code: 'UNSUPPORTED_OPERATION',
          message: `Operation type "${(operation as StateDiffOperation).type}" not yet supported`,
          operation_id: operation.operation_id,
        });
    }
  } catch (error) {
    diagnostics.push({
      level: 'error',
      code: 'COMPILE_ERROR',
      message: error instanceof Error ? error.message : String(error),
      operation_id: operation.operation_id,
    });
  }

  // Add diagnostics to context
  context.diagnostics.push(...diagnostics);

  const hasErrors = diagnostics.some(d => d.level === 'error');

  return {
    operation_id: operation.operation_id,
    operation_type: operation.type,
    success: !hasErrors && toolCalls.length > 0,
    tool_calls: toolCalls,
    diagnostics,
  };
}

/**
 * Compile create_entity operation
 */
function compileCreateEntity(
  op: CreateEntityOp,
  tools: (ToolDefinition | CompactTool)[],
  availableTools: Set<string>,
  options: Required<CompilerOptions>,
  context: CompilerContext,
  toolCalls: CompiledToolCall[],
  diagnostics: CompileDiagnostic[]
): void {
  // Find appropriate tool
  const toolName = findToolForOperation(op.type, op.entity_type, options.toolMappings, availableTools);

  if (!toolName) {
    diagnostics.push({
      level: 'error',
      code: 'NO_TOOL_MAPPING',
      message: `No tool found for create_entity on ${op.entity_type}`,
      operation_id: op.operation_id,
    });
    return;
  }

  // Build parameters from fields
  const parameters: Record<string, unknown> = {
    entity_type: op.entity_type,
  };

  const unresolvedRefs: CompiledToolCall['unresolved_refs'] = [];

  for (const field of op.fields) {
    parameters[field.field] = field.value;
  }

  // Handle parent reference
  if (op.parent_ref) {
    const resolvedRef = resolveEntityRef(op.parent_ref, context, unresolvedRefs, 'parent_id');
    parameters.parent_id = resolvedRef;
  }

  // Generate call
  const callId = generateCallId(context);
  const call: CompiledToolCall = {
    call_id: callId,
    tool_name: toolName,
    parameters,
    description: `Create ${op.entity_type}`,
    expected_result: `New ${op.entity_type} created with temp_ref ${op.temp_ref}`,
    sequence: context.sequence++,
    depends_on: extractDependencies(unresolvedRefs, context),
    idempotent: false,
    max_retries: 1,
    source_operation_id: op.operation_id,
    needs_approval: false,
    unresolved_refs: unresolvedRefs,
  };

  // Map temp_ref to call_id
  context.tempRefToCallId.set(op.temp_ref, callId);

  toolCalls.push(call);
}

/**
 * Compile update_entity operation
 */
function compileUpdateEntity(
  op: UpdateEntityOp,
  tools: (ToolDefinition | CompactTool)[],
  availableTools: Set<string>,
  options: Required<CompilerOptions>,
  context: CompilerContext,
  toolCalls: CompiledToolCall[],
  diagnostics: CompileDiagnostic[]
): void {
  const toolName = findToolForOperation(op.type, op.entity_type, options.toolMappings, availableTools);

  if (!toolName) {
    diagnostics.push({
      level: 'error',
      code: 'NO_TOOL_MAPPING',
      message: `No tool found for update_entity on ${op.entity_type}`,
      operation_id: op.operation_id,
    });
    return;
  }

  const parameters: Record<string, unknown> = {};
  const unresolvedRefs: CompiledToolCall['unresolved_refs'] = [];

  // Resolve entity reference
  const entityId = resolveEntityRef(op.id_ref, context, unresolvedRefs, 'id');
  parameters.id = entityId;

  // Build patch from fields
  const patch: Record<string, unknown> = {};
  for (const field of op.patch) {
    patch[field.field] = field.value;
  }
  parameters.fields = patch;

  const callId = generateCallId(context);
  const call: CompiledToolCall = {
    call_id: callId,
    tool_name: toolName,
    parameters,
    description: `Update ${op.entity_type}`,
    expected_result: `${op.entity_type} updated`,
    sequence: context.sequence++,
    depends_on: extractDependencies(unresolvedRefs, context),
    idempotent: options.preferIdempotent,
    max_retries: options.defaultMaxRetries,
    source_operation_id: op.operation_id,
    needs_approval: false,
    unresolved_refs: unresolvedRefs,
  };

  toolCalls.push(call);
}

/**
 * Compile delete_entity operation
 */
function compileDeleteEntity(
  op: DeleteEntityOp,
  tools: (ToolDefinition | CompactTool)[],
  availableTools: Set<string>,
  options: Required<CompilerOptions>,
  context: CompilerContext,
  toolCalls: CompiledToolCall[],
  diagnostics: CompileDiagnostic[]
): void {
  const toolName = findToolForOperation(op.type, op.entity_type, options.toolMappings, availableTools);

  if (!toolName) {
    diagnostics.push({
      level: 'error',
      code: 'NO_TOOL_MAPPING',
      message: `No tool found for delete_entity on ${op.entity_type}`,
      operation_id: op.operation_id,
    });
    return;
  }

  const parameters: Record<string, unknown> = {};
  const unresolvedRefs: CompiledToolCall['unresolved_refs'] = [];

  const entityId = resolveEntityRef(op.id_ref, context, unresolvedRefs, 'id');
  parameters.id = entityId;
  parameters.soft_delete = op.soft_delete ?? true;

  const callId = generateCallId(context);
  const call: CompiledToolCall = {
    call_id: callId,
    tool_name: toolName,
    parameters,
    description: `${op.soft_delete ? 'Soft delete' : 'Delete'} ${op.entity_type}`,
    expected_result: `${op.entity_type} deleted`,
    sequence: context.sequence++,
    depends_on: extractDependencies(unresolvedRefs, context),
    idempotent: false,
    max_retries: 1,
    source_operation_id: op.operation_id,
    needs_approval: !op.soft_delete,
    unresolved_refs: unresolvedRefs,
  };

  toolCalls.push(call);
}

/**
 * Compile link_entities operation
 */
function compileLinkEntities(
  op: LinkEntitiesOp,
  tools: (ToolDefinition | CompactTool)[],
  availableTools: Set<string>,
  options: Required<CompilerOptions>,
  context: CompilerContext,
  toolCalls: CompiledToolCall[],
  diagnostics: CompileDiagnostic[]
): void {
  const toolName = findToolForOperation(op.type, undefined, options.toolMappings, availableTools);

  if (!toolName) {
    diagnostics.push({
      level: 'error',
      code: 'NO_TOOL_MAPPING',
      message: `No tool found for link_entities`,
      operation_id: op.operation_id,
    });
    return;
  }

  const parameters: Record<string, unknown> = {};
  const unresolvedRefs: CompiledToolCall['unresolved_refs'] = [];

  parameters.from_id = resolveEntityRef(op.from_ref, context, unresolvedRefs, 'from_id');
  parameters.to_id = resolveEntityRef(op.to_ref, context, unresolvedRefs, 'to_id');
  parameters.relation_type = op.relation_type;

  if (op.relation_fields) {
    const relationData: Record<string, unknown> = {};
    for (const field of op.relation_fields) {
      relationData[field.field] = field.value;
    }
    parameters.relation_data = relationData;
  }

  const callId = generateCallId(context);
  const call: CompiledToolCall = {
    call_id: callId,
    tool_name: toolName,
    parameters,
    description: `Link entities via ${op.relation_type}`,
    expected_result: `Entities linked`,
    sequence: context.sequence++,
    depends_on: extractDependencies(unresolvedRefs, context),
    idempotent: options.preferIdempotent,
    max_retries: options.defaultMaxRetries,
    source_operation_id: op.operation_id,
    needs_approval: false,
    unresolved_refs: unresolvedRefs,
  };

  toolCalls.push(call);
}

/**
 * Compile transition_state operation
 */
function compileTransitionState(
  op: TransitionStateOp,
  tools: (ToolDefinition | CompactTool)[],
  availableTools: Set<string>,
  options: Required<CompilerOptions>,
  context: CompilerContext,
  toolCalls: CompiledToolCall[],
  diagnostics: CompileDiagnostic[]
): void {
  // Try entity-specific tool first
  let toolName = findToolForOperation(op.type, undefined, options.toolMappings, availableTools);

  if (!toolName) {
    // Fall back to generic update
    toolName = findToolForOperation('update_entity', undefined, options.toolMappings, availableTools);
  }

  if (!toolName) {
    diagnostics.push({
      level: 'error',
      code: 'NO_TOOL_MAPPING',
      message: `No tool found for transition_state`,
      operation_id: op.operation_id,
    });
    return;
  }

  const parameters: Record<string, unknown> = {};
  const unresolvedRefs: CompiledToolCall['unresolved_refs'] = [];

  parameters.id = resolveEntityRef(op.entity_ref, context, unresolvedRefs, 'id');
  parameters.to_state = op.to_state;
  if (op.from_state) {
    parameters.from_state = op.from_state;
  }

  if (op.transition_fields) {
    const transitionData: Record<string, unknown> = {};
    for (const field of op.transition_fields) {
      transitionData[field.field] = field.value;
    }
    parameters.transition_data = transitionData;
  }

  const callId = generateCallId(context);
  const call: CompiledToolCall = {
    call_id: callId,
    tool_name: toolName,
    parameters,
    description: `Transition to state "${op.to_state}"`,
    expected_result: `State transitioned to ${op.to_state}`,
    sequence: context.sequence++,
    depends_on: extractDependencies(unresolvedRefs, context),
    idempotent: false,
    max_retries: 1,
    source_operation_id: op.operation_id,
    needs_approval: false,
    unresolved_refs: unresolvedRefs,
  };

  toolCalls.push(call);
}

/**
 * Compile execute_action operation
 */
function compileExecuteAction(
  op: ExecuteActionOp,
  tools: (ToolDefinition | CompactTool)[],
  availableTools: Set<string>,
  options: Required<CompilerOptions>,
  context: CompilerContext,
  toolCalls: CompiledToolCall[],
  diagnostics: CompileDiagnostic[]
): void {
  // Try to find a specific tool for this action type
  const specificToolName = `groovy.action.${op.action_type}`;
  let toolName = availableTools.has(specificToolName)
    ? specificToolName
    : findToolForOperation(op.type, undefined, options.toolMappings, availableTools);

  if (!toolName) {
    diagnostics.push({
      level: 'error',
      code: 'NO_TOOL_MAPPING',
      message: `No tool found for execute_action "${op.action_type}"`,
      operation_id: op.operation_id,
    });
    return;
  }

  const parameters: Record<string, unknown> = {
    action_type: op.action_type,
    ...op.parameters,
  };
  const unresolvedRefs: CompiledToolCall['unresolved_refs'] = [];

  if (op.target_ref) {
    parameters.target_id = resolveEntityRef(op.target_ref, context, unresolvedRefs, 'target_id');
  }

  const callId = generateCallId(context);
  const call: CompiledToolCall = {
    call_id: callId,
    tool_name: toolName,
    parameters,
    description: `Execute action "${op.action_type}"`,
    expected_result: `Action ${op.action_type} executed`,
    sequence: context.sequence++,
    depends_on: extractDependencies(unresolvedRefs, context),
    idempotent: false,
    max_retries: 1,
    source_operation_id: op.operation_id,
    needs_approval: op.needs_approval ?? false,
    unresolved_refs: unresolvedRefs,
  };

  toolCalls.push(call);
}

/**
 * Find the appropriate tool for an operation
 */
function findToolForOperation(
  operationType: StateDiffOperation['type'],
  entityType: string | undefined,
  mappings: OperationToolMapping[],
  availableTools: Set<string>
): string | null {
  // Sort by priority (lower = higher priority)
  const sortedMappings = [...mappings].sort((a, b) => a.priority - b.priority);

  // First try entity-specific mapping
  if (entityType) {
    for (const mapping of sortedMappings) {
      if (mapping.operation_type === operationType && mapping.entity_type === entityType) {
        if (availableTools.has(mapping.tool_name)) {
          return mapping.tool_name;
        }
      }
    }
  }

  // Fall back to generic mapping
  for (const mapping of sortedMappings) {
    if (mapping.operation_type === operationType && !mapping.entity_type) {
      if (availableTools.has(mapping.tool_name)) {
        return mapping.tool_name;
      }
    }
  }

  return null;
}

/**
 * Resolve an entity reference to a value
 */
function resolveEntityRef(
  ref: EntityRef,
  context: CompilerContext,
  unresolvedRefs: CompiledToolCall['unresolved_refs'],
  paramPath: string
): unknown {
  switch (ref.type) {
    case 'id':
      return ref.value;

    case 'temp_ref':
      // Check if we already have a call_id for this temp_ref
      const existingCallId = context.tempRefToCallId.get(ref.value);
      if (existingCallId) {
        // Still add to unresolved_refs for dependency tracking
        unresolvedRefs.push({
          param_path: paramPath,
          ref_type: 'temp_ref',
          ref_value: ref.value,
        });
        // Reference to previous call's output
        return `$result:${existingCallId}:id`;
      }
      // Add to unresolved refs
      unresolvedRefs.push({
        param_path: paramPath,
        ref_type: 'temp_ref',
        ref_value: ref.value,
      });
      return `$ref:${ref.value}`;

    case 'lookup':
      unresolvedRefs.push({
        param_path: paramPath,
        ref_type: 'lookup',
        ref_value: `${ref.field}:${ref.value}`,
      });
      return `$lookup:${ref.field}:${ref.value}`;

    case 'input_ref':
      unresolvedRefs.push({
        param_path: paramPath,
        ref_type: 'input_ref',
        ref_value: ref.value,
      });
      return `$input:${ref.value}`;

    default:
      return null;
  }
}

/**
 * Extract dependencies from unresolved refs
 */
function extractDependencies(
  unresolvedRefs: CompiledToolCall['unresolved_refs'],
  context: CompilerContext
): string[] {
  const deps: string[] = [];

  for (const ref of unresolvedRefs) {
    if (ref.ref_type === 'temp_ref') {
      const callId = context.tempRefToCallId.get(ref.ref_value);
      if (callId && !deps.includes(callId)) {
        deps.push(callId);
      }
    }
  }

  return deps;
}

/**
 * Generate a unique call ID
 */
function generateCallId(context: CompilerContext): string {
  let callId: string;
  do {
    callId = `call_${uuidv4().substring(0, 8)}`;
  } while (context.callIds.has(callId));

  context.callIds.add(callId);
  return callId;
}

/**
 * Generate compile summary
 */
function generateCompileSummary(
  compiledOps: number,
  totalOps: number,
  totalCalls: number,
  diagnostics: CompileDiagnostic[],
  validation?: { valid: boolean; validations?: unknown[]; summary: string }
): string {
  const parts: string[] = [];

  if (compiledOps === totalOps) {
    parts.push(`Compiled ${totalOps} operation(s) to ${totalCalls} tool call(s)`);
  } else {
    parts.push(`Compiled ${compiledOps}/${totalOps} operation(s) to ${totalCalls} tool call(s)`);
  }

  const errors = diagnostics.filter(d => d.level === 'error').length;
  const warnings = diagnostics.filter(d => d.level === 'warning').length;

  if (errors > 0) {
    parts.push(`${errors} error(s)`);
  }
  if (warnings > 0) {
    parts.push(`${warnings} warning(s)`);
  }

  if (validation) {
    parts.push(validation.valid ? 'Validation passed' : 'Validation failed');
  }

  return parts.join('. ');
}
