/**
 * Unit tests for Diff Compiler
 *
 * Run with: npx vitest run src/lib/compiler/__tests__/diffCompiler.test.ts
 */

import { describe, it, expect } from 'vitest';
import { compileDiff } from '../diffCompiler';
import type { CompilerOptions, OperationToolMapping } from '../types';
import type { ExpectedStateDiff, CreateEntityOp, UpdateEntityOp, DeleteEntityOp, LinkEntitiesOp } from '../../stateDiff';
import type { CompactTool } from '../../tools/types';
import { validateToolCall } from '../../tools/toolValidator';

// Sample toolset that matches the default mappings
const sampleTools: CompactTool[] = [
  {
    name: 'groovy.task.create',
    description: 'Creates a new task',
    args: {
      entity_type: { type: 'string', description: 'Entity type', required: true },
      name: { type: 'string', description: 'Task name', required: false },
      description: { type: 'string', description: 'Task description', required: false },
    },
    returns: {
      id: { type: 'string', description: 'Task ID', required: true },
    },
    side_effects: 'write_canonical',
    risk: 'low',
  },
  {
    name: 'groovy.task.update',
    description: 'Updates a task',
    args: {
      id: { type: 'string', description: 'Task ID', required: true },
      fields: { type: 'object', description: 'Fields to update', required: true },
    },
    returns: {
      id: { type: 'string', description: 'Task ID', required: true },
    },
    side_effects: 'write_canonical',
    risk: 'low',
  },
  {
    name: 'groovy.task.delete',
    description: 'Deletes a task',
    args: {
      id: { type: 'string', description: 'Task ID', required: true },
      soft_delete: { type: 'boolean', description: 'Soft delete', required: false },
    },
    returns: {
      success: { type: 'boolean', description: 'Success', required: true },
    },
    side_effects: 'write_canonical',
    risk: 'medium',
  },
  {
    name: 'groovy.entity.create',
    description: 'Creates a generic entity',
    args: {
      entity_type: { type: 'string', description: 'Entity type', required: true },
    },
    returns: {
      id: { type: 'string', description: 'Entity ID', required: true },
    },
    side_effects: 'write_canonical',
    risk: 'low',
  },
  {
    name: 'groovy.entity.update',
    description: 'Updates a generic entity',
    args: {
      id: { type: 'string', description: 'Entity ID', required: true },
      fields: { type: 'object', description: 'Fields to update', required: true },
    },
    returns: {
      id: { type: 'string', description: 'Entity ID', required: true },
    },
    side_effects: 'write_canonical',
    risk: 'low',
  },
  {
    name: 'groovy.entity.delete',
    description: 'Deletes a generic entity',
    args: {
      id: { type: 'string', description: 'Entity ID', required: true },
      soft_delete: { type: 'boolean', description: 'Soft delete', required: false },
    },
    returns: {
      success: { type: 'boolean', description: 'Success', required: true },
    },
    side_effects: 'write_canonical',
    risk: 'medium',
  },
  {
    name: 'groovy.entity.link',
    description: 'Links two entities',
    args: {
      from_id: { type: 'string', description: 'Source entity ID', required: true },
      to_id: { type: 'string', description: 'Target entity ID', required: true },
      relation_type: { type: 'string', description: 'Relation type', required: true },
      relation_data: { type: 'object', description: 'Relation metadata', required: false },
    },
    returns: {
      success: { type: 'boolean', description: 'Success', required: true },
    },
    side_effects: 'write_canonical',
    risk: 'low',
  },
];

// Helper to create a minimal ExpectedStateDiff
function createDiff(operations: ExpectedStateDiff['operations']): ExpectedStateDiff {
  return {
    version: 'v1',
    diff_id: `diff_${Date.now()}`,
    created_at: new Date().toISOString(),
    operations,
    assumptions: [],
    open_questions: [],
    confidence: 0.9,
    needs_approval: false,
    summary: `${operations.length} operation(s)`,
  };
}

describe('compileDiff', () => {
  describe('create_entity operations', () => {
    it('should compile create_entity to appropriate tool call', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          temp_ref: 'new_task_1',
          fields: [
            { field: 'name', value: 'Test task' },
            { field: 'description', value: 'A test task' },
          ],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.success).toBe(true);
      expect(result.tool_calls).toHaveLength(1);
      expect(result.tool_calls[0].tool_name).toBe('groovy.task.create');
      expect(result.tool_calls[0].parameters.entity_type).toBe('task');
      expect(result.tool_calls[0].parameters.name).toBe('Test task');
      expect(result.tool_calls[0].source_operation_id).toBe('op_1');
    });

    it('should use generic entity.create for non-task entities', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'custom_entity',
          temp_ref: 'new_entity_1',
          fields: [{ field: 'name', value: 'Custom' }],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      // Should use the generic fallback tool
      expect(result.tool_calls).toHaveLength(1);
      expect(result.tool_calls[0].tool_name).toBe('groovy.entity.create');
      expect(result.coverage.compiled_operations).toBe(1);
    });

    it('should map temp_ref to call_id for subsequent references', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          temp_ref: 'new_task_1',
          fields: [{ field: 'name', value: 'Task 1' }],
        } as CreateEntityOp,
        {
          type: 'update_entity',
          operation_id: 'op_2',
          entity_type: 'task',
          id_ref: { type: 'temp_ref', value: 'new_task_1' },
          patch: [{ field: 'status', value: 'active' }],
        } as UpdateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.success).toBe(true);
      expect(result.tool_calls).toHaveLength(2);
      // The update should depend on the create
      expect(result.tool_calls[1].depends_on).toContain(result.tool_calls[0].call_id);
    });
  });

  describe('update_entity operations', () => {
    it('should compile update_entity with id reference', () => {
      const diff = createDiff([
        {
          type: 'update_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          id_ref: { type: 'id', value: 'task_123' },
          patch: [
            { field: 'status', value: 'completed' },
            { field: 'priority', value: 'high' },
          ],
        } as UpdateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.success).toBe(true);
      expect(result.tool_calls[0].tool_name).toBe('groovy.task.update');
      expect(result.tool_calls[0].parameters.id).toBe('task_123');
      expect(result.tool_calls[0].parameters.fields).toEqual({
        status: 'completed',
        priority: 'high',
      });
    });

    it('should handle lookup references', () => {
      const diff = createDiff([
        {
          type: 'update_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          id_ref: { type: 'lookup', field: 'name', value: 'My Task' },
          patch: [{ field: 'status', value: 'done' }],
        } as UpdateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.success).toBe(true);
      expect(result.tool_calls[0].parameters.id).toBe('$lookup:name:My Task');
      expect(result.tool_calls[0].unresolved_refs).toHaveLength(1);
      expect(result.tool_calls[0].unresolved_refs[0].ref_type).toBe('lookup');
    });
  });

  describe('delete_entity operations', () => {
    it('should compile soft delete', () => {
      const diff = createDiff([
        {
          type: 'delete_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          id_ref: { type: 'id', value: 'task_123' },
          soft_delete: true,
        } as DeleteEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.success).toBe(true);
      expect(result.tool_calls[0].tool_name).toBe('groovy.task.delete');
      expect(result.tool_calls[0].parameters.soft_delete).toBe(true);
      expect(result.tool_calls[0].needs_approval).toBe(false);
    });

    it('should flag hard delete as needing approval', () => {
      const diff = createDiff([
        {
          type: 'delete_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          id_ref: { type: 'id', value: 'task_123' },
          soft_delete: false,
        } as DeleteEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.success).toBe(true);
      expect(result.tool_calls[0].needs_approval).toBe(true);
    });
  });

  describe('link_entities operations', () => {
    it('should compile link_entities operation', () => {
      const diff = createDiff([
        {
          type: 'link_entities',
          operation_id: 'op_1',
          from_ref: { type: 'id', value: 'task_1' },
          to_ref: { type: 'id', value: 'task_2' },
          relation_type: 'blocks',
        } as LinkEntitiesOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.success).toBe(true);
      expect(result.tool_calls[0].tool_name).toBe('groovy.entity.link');
      expect(result.tool_calls[0].parameters.from_id).toBe('task_1');
      expect(result.tool_calls[0].parameters.to_id).toBe('task_2');
      expect(result.tool_calls[0].parameters.relation_type).toBe('blocks');
    });

    it('should handle relation_fields', () => {
      const diff = createDiff([
        {
          type: 'link_entities',
          operation_id: 'op_1',
          from_ref: { type: 'id', value: 'task_1' },
          to_ref: { type: 'id', value: 'task_2' },
          relation_type: 'dependency',
          relation_fields: [
            { field: 'priority', value: 'high' },
          ],
        } as LinkEntitiesOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.success).toBe(true);
      expect(result.tool_calls[0].parameters.relation_data).toEqual({ priority: 'high' });
    });
  });

  describe('coverage calculation', () => {
    it('should report 100% coverage when all operations compile', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          temp_ref: 't1',
          fields: [],
        } as CreateEntityOp,
        {
          type: 'create_entity',
          operation_id: 'op_2',
          entity_type: 'task',
          temp_ref: 't2',
          fields: [],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.coverage.total_operations).toBe(2);
      expect(result.coverage.compiled_operations).toBe(2);
      expect(result.coverage.coverage_percentage).toBe(100);
      expect(result.coverage.uncompilable_operations).toHaveLength(0);
    });

    it('should track uncompilable operations', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'unknown_type',
          temp_ref: 't1',
          fields: [],
        } as CreateEntityOp,
      ]);

      // Use empty toolset to force failure
      const result = compileDiff(diff, []);

      expect(result.success).toBe(false);
      expect(result.coverage.compiled_operations).toBe(0);
      expect(result.coverage.uncompilable_operations).toContain('op_1');
    });
  });

  describe('tool call validation', () => {
    it('should validate compiled tool calls by default', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          temp_ref: 't1',
          fields: [{ field: 'name', value: 'Test' }],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.validation).toBeDefined();
      expect(result.validation?.valid).toBe(true);
    });

    it('should skip validation when disabled', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          temp_ref: 't1',
          fields: [],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools, { validateCalls: false });

      expect(result.validation).toBeUndefined();
    });

    it('compiled tool calls should pass validateToolCall', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          temp_ref: 't1',
          fields: [{ field: 'name', value: 'Valid Task' }],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      // Manually validate each tool call
      for (const call of result.tool_calls) {
        const validation = validateToolCall(call, sampleTools);
        expect(validation.valid).toBe(true);
      }
    });
  });

  describe('sequence and dependencies', () => {
    it('should assign sequential sequence numbers', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          temp_ref: 't1',
          fields: [],
        } as CreateEntityOp,
        {
          type: 'create_entity',
          operation_id: 'op_2',
          entity_type: 'task',
          temp_ref: 't2',
          fields: [],
        } as CreateEntityOp,
        {
          type: 'create_entity',
          operation_id: 'op_3',
          entity_type: 'task',
          temp_ref: 't3',
          fields: [],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      expect(result.tool_calls[0].sequence).toBe(1);
      expect(result.tool_calls[1].sequence).toBe(2);
      expect(result.tool_calls[2].sequence).toBe(3);
    });

    it('should track dependencies for temp_ref references', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          temp_ref: 'parent_task',
          fields: [],
        } as CreateEntityOp,
        {
          type: 'create_entity',
          operation_id: 'op_2',
          entity_type: 'task',
          temp_ref: 'child_task',
          fields: [],
          parent_ref: { type: 'temp_ref', value: 'parent_task' },
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, sampleTools);

      const parentCallId = result.tool_calls[0].call_id;
      expect(result.tool_calls[1].depends_on).toContain(parentCallId);
    });
  });

  describe('diagnostics', () => {
    it('should report error when no tool mapping found', () => {
      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'nonexistent_type',
          temp_ref: 't1',
          fields: [],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, []);

      expect(result.success).toBe(false);
      expect(result.diagnostics.some(d =>
        d.level === 'error' && d.code === 'NO_TOOL_MAPPING'
      )).toBe(true);
    });

    it('should continue on error when continueOnError is true', () => {
      // Use a minimal toolset that only has task.create (no generic fallback)
      const minimalTools: CompactTool[] = [
        {
          name: 'groovy.task.create',
          description: 'Creates a task',
          args: { entity_type: { type: 'string', description: 'Type', required: true } },
          returns: { id: { type: 'string', description: 'ID', required: true } },
          side_effects: 'write_canonical',
          risk: 'low',
        },
      ];

      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'workflow', // No tool for workflow, will fail
          temp_ref: 't1',
          fields: [],
        } as CreateEntityOp,
        {
          type: 'create_entity',
          operation_id: 'op_2',
          entity_type: 'task', // Has tool, will succeed
          temp_ref: 't2',
          fields: [],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, minimalTools, { continueOnError: true });

      // First should fail, second should succeed
      expect(result.coverage.compiled_operations).toBe(1);
      expect(result.tool_calls).toHaveLength(1);
      expect(result.coverage.uncompilable_operations).toContain('op_1');
    });

    it('should stop on first error when continueOnError is false', () => {
      // Use a minimal toolset that only has task.create (no generic fallback)
      const minimalTools: CompactTool[] = [
        {
          name: 'groovy.task.create',
          description: 'Creates a task',
          args: { entity_type: { type: 'string', description: 'Type', required: true } },
          returns: { id: { type: 'string', description: 'ID', required: true } },
          side_effects: 'write_canonical',
          risk: 'low',
        },
      ];

      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'workflow', // No tool for workflow, will fail
          temp_ref: 't1',
          fields: [],
        } as CreateEntityOp,
        {
          type: 'create_entity',
          operation_id: 'op_2',
          entity_type: 'task',
          temp_ref: 't2',
          fields: [],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, minimalTools, { continueOnError: false });

      // Should stop after first failure - only one result
      expect(result.operation_results).toHaveLength(1);
      expect(result.tool_calls).toHaveLength(0);
    });
  });

  describe('custom tool mappings', () => {
    it('should use custom tool mappings when provided', () => {
      const customMappings: OperationToolMapping[] = [
        {
          operation_type: 'create_entity',
          entity_type: 'task',
          tool_name: 'custom.task.create',
          priority: 1,
        },
      ];

      const customTools: CompactTool[] = [
        {
          name: 'custom.task.create',
          description: 'Custom task creator',
          args: {
            entity_type: { type: 'string', description: 'Type', required: true },
          },
          returns: {
            id: { type: 'string', description: 'ID', required: true },
          },
          side_effects: 'write_canonical',
          risk: 'low',
        },
      ];

      const diff = createDiff([
        {
          type: 'create_entity',
          operation_id: 'op_1',
          entity_type: 'task',
          temp_ref: 't1',
          fields: [],
        } as CreateEntityOp,
      ]);

      const result = compileDiff(diff, customTools, { toolMappings: customMappings });

      expect(result.success).toBe(true);
      expect(result.tool_calls[0].tool_name).toBe('custom.task.create');
    });
  });
});
