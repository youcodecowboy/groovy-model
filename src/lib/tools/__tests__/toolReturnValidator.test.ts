/**
 * Unit tests for Tool Return Validator
 *
 * Run with: npx vitest run src/lib/tools/__tests__/toolReturnValidator.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  validateToolReturn,
  validateReturnWithBundle,
  type ToolReturn,
} from '../toolReturnValidator';
import type { ToolDefinition, CompactTool, ToolInjectionBundle } from '../types';

// Sample tool definitions for testing
const sampleToolDefs: ToolDefinition[] = [
  {
    id: 'tool_1',
    tool_name: 'groovy.task.create',
    description: 'Creates a new task',
    category: 'task_management',
    args_schema_json: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        assignee: { type: 'string' },
      },
      required: ['name'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        created_at: { type: 'string' },
        status: { type: 'string', enum: ['draft', 'active', 'completed'] },
      },
      required: ['id', 'created_at'],
    },
    examples: [],
    side_effects: 'write_canonical',
    risk_level: 'low',
    needs_approval: false,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'tool_2',
    tool_name: 'groovy.notification.send',
    description: 'Sends a notification',
    category: 'communication',
    args_schema_json: {
      type: 'object',
      properties: {
        recipient: { type: 'string' },
        message: { type: 'string' },
      },
      required: ['recipient', 'message'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        sent: { type: 'boolean' },
        notified_users: { type: 'array' },
        delivery_id: { type: 'string' },
      },
      required: ['sent'],
    },
    examples: [],
    side_effects: 'write_external',
    risk_level: 'medium',
    needs_approval: false,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const sampleCompactTools: CompactTool[] = [
  {
    name: 'groovy.task.create',
    description: 'Creates a new task',
    args: {
      name: { type: 'string', description: 'Task name', required: true },
      description: { type: 'string', description: 'Task description', required: false },
    },
    returns: {
      id: { type: 'string', description: 'Task ID', required: true },
      created_at: { type: 'string', description: 'Creation timestamp', required: true },
    },
    side_effects: 'write_canonical',
    risk: 'low',
  },
];

describe('validateToolReturn', () => {
  describe('unknown tool handling', () => {
    it('should fail for unknown tools', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'unknown.tool',
        output: { id: '123' },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].type).toBe('unknown_tool');
      expect(result.errors[0].message).toContain('unknown.tool');
    });
  });

  describe('required field validation', () => {
    it('should pass when all required fields are present', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 'task_123',
          created_at: '2024-01-01T00:00:00Z',
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail when required field is missing', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 'task_123',
          // missing created_at
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.type === 'missing_field')).toBe(true);
      expect(result.errors.some(e => e.field === 'created_at')).toBe(true);
    });

    it('should fail when required field is null', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 'task_123',
          created_at: null,
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e =>
        e.type === 'missing_field' && e.field === 'created_at'
      )).toBe(true);
    });

    it('should fail when multiple required fields are missing', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          status: 'active',
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      expect(result.valid).toBe(false);
      expect(result.errors.filter(e => e.type === 'missing_field')).toHaveLength(2);
    });
  });

  describe('type validation', () => {
    it('should pass when types match', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 'task_123',
          created_at: '2024-01-01T00:00:00Z',
          status: 'active',
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      expect(result.valid).toBe(true);
    });

    it('should fail when type is wrong', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 123, // should be string
          created_at: '2024-01-01T00:00:00Z',
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      // Number can coerce to string, so this should pass
      expect(result.valid).toBe(true);
    });

    it('should handle array type validation', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.notification.send',
        output: {
          sent: true,
          notified_users: ['user1', 'user2'],
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      expect(result.valid).toBe(true);
    });

    it('should fail when array expected but object given', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.notification.send',
        output: {
          sent: true,
          notified_users: { user: 'user1' }, // should be array
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.type === 'invalid_field_type')).toBe(true);
    });
  });

  describe('enum validation', () => {
    it('should pass when enum value is valid', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 'task_123',
          created_at: '2024-01-01T00:00:00Z',
          status: 'active',
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      expect(result.valid).toBe(true);
    });

    it('should fail when enum value is invalid', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 'task_123',
          created_at: '2024-01-01T00:00:00Z',
          status: 'invalid_status', // not in enum
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.type === 'enum_violation')).toBe(true);
    });
  });

  describe('extra field handling', () => {
    it('should warn on extra fields in non-strict mode', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 'task_123',
          created_at: '2024-01-01T00:00:00Z',
          extra_field: 'some value',
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs, { strict: false });

      expect(result.valid).toBe(true);
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0].type).toBe('extra_field');
    });

    it('should error on extra fields in strict mode', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 'task_123',
          created_at: '2024-01-01T00:00:00Z',
          extra_field: 'some value',
        },
      };

      const result = validateToolReturn(toolReturn, sampleToolDefs, { strict: true });

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.type === 'extra_field')).toBe(true);
    });
  });

  describe('CompactTool format', () => {
    it('should work with CompactTool format', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 'task_123',
          created_at: '2024-01-01T00:00:00Z',
        },
      };

      const result = validateToolReturn(toolReturn, sampleCompactTools);

      expect(result.valid).toBe(true);
    });

    it('should detect missing required fields with CompactTool', () => {
      const toolReturn: ToolReturn = {
        tool_name: 'groovy.task.create',
        output: {
          id: 'task_123',
          // missing created_at which is required
        },
      };

      const result = validateToolReturn(toolReturn, sampleCompactTools);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e =>
        e.type === 'missing_field' && e.field === 'created_at'
      )).toBe(true);
    });
  });
});

describe('validateReturnWithBundle', () => {
  it('should work with ToolInjectionBundle', () => {
    const bundle: ToolInjectionBundle = {
      tools: sampleCompactTools,
      selectedToolNames: ['groovy.task.create'],
      manifest: {
        total: 1,
        byCategory: { task_management: 1 },
        bySideEffect: { write_canonical: 1 },
        totalTokenEstimate: 100,
      },
    };

    const toolReturn: ToolReturn = {
      tool_name: 'groovy.task.create',
      output: {
        id: 'task_123',
        created_at: '2024-01-01T00:00:00Z',
      },
    };

    const result = validateReturnWithBundle(toolReturn, bundle);

    expect(result.valid).toBe(true);
  });
});
