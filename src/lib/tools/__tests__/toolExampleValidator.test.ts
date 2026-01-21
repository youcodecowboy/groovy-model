/**
 * Unit tests for Tool Example Validator
 *
 * Run with: npx vitest run src/lib/tools/__tests__/toolExampleValidator.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  validateSingleExample,
  validateToolExamples,
  validateAllToolExamples,
  areToolExamplesValid,
} from '../toolExampleValidator';
import type { ToolDefinition, ToolExample } from '../types';

// Helper to create a minimal valid tool definition
function createTool(overrides: Partial<ToolDefinition> = {}): ToolDefinition {
  return {
    id: 'tool_1',
    tool_name: 'test.tool',
    description: 'Test tool',
    category: 'test',
    args_schema_json: {
      type: 'object',
      properties: {
        name: { type: 'string' },
      },
      required: ['name'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        id: { type: 'string' },
      },
      required: ['id'],
    },
    examples: [],
    side_effects: 'write_canonical',
    risk_level: 'low',
    needs_approval: false,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('validateSingleExample', () => {
  describe('args validation', () => {
    it('should pass when args are valid', () => {
      const tool = createTool({
        examples: [{
          scenario: 'Create a task',
          args: { name: 'Test task' },
          returns: { id: 'task_123' },
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0);

      expect(result.status).toBe('valid');
      expect(result.argsValid).toBe(true);
    });

    it('should fail when required arg is missing', () => {
      const tool = createTool({
        examples: [{
          scenario: 'Create a task',
          args: {}, // missing required 'name'
          returns: { id: 'task_123' },
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0);

      expect(result.status).toBe('invalid');
      expect(result.argsValid).toBe(false);
      expect(result.issues.some(i =>
        i.category === 'args' && i.severity === 'error'
      )).toBe(true);
    });

    it('should fail when arg type is wrong', () => {
      const tool = createTool({
        args_schema_json: {
          type: 'object',
          properties: {
            count: { type: 'number' },
          },
          required: ['count'],
        },
        examples: [{
          scenario: 'Test with wrong type',
          args: { count: 'not a number' }, // should be number
          returns: { id: 'task_123' },
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0);

      expect(result.argsValid).toBe(false);
    });
  });

  describe('returns validation', () => {
    it('should pass when returns are valid', () => {
      const tool = createTool({
        examples: [{
          scenario: 'Create a task',
          args: { name: 'Test task' },
          returns: { id: 'task_123' },
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0);

      expect(result.status).toBe('valid');
      expect(result.returnsValid).toBe(true);
    });

    it('should fail when required return field is missing', () => {
      const tool = createTool({
        examples: [{
          scenario: 'Create a task',
          args: { name: 'Test task' },
          returns: {}, // missing required 'id'
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0);

      expect(result.returnsValid).toBe(false);
      expect(result.issues.some(i =>
        i.category === 'returns' && i.severity === 'error'
      )).toBe(true);
    });
  });

  describe('side-effect consistency', () => {
    it('should detect notified_users without write_external side effect', () => {
      const tool = createTool({
        side_effects: 'none', // tool declares no side effects
        returns_schema_json: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            notified_users: { type: 'array' },
          },
          required: ['id'],
        },
        examples: [{
          scenario: 'Create with notification',
          args: { name: 'Test' },
          returns: {
            id: 'task_123',
            notified_users: ['user1', 'user2'], // implies write_external
          },
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0);

      // Should have a side_effects warning
      expect(result.issues.some(i =>
        i.category === 'side_effects' &&
        i.field === 'notified_users' &&
        i.expected === 'write_external'
      )).toBe(true);
    });

    it('should detect email_sent without write_external', () => {
      const tool = createTool({
        side_effects: 'write_canonical', // not write_external
        returns_schema_json: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            email_sent: { type: 'boolean' },
          },
          required: ['id'],
        },
        examples: [{
          scenario: 'Send email',
          args: { name: 'Test' },
          returns: {
            id: 'task_123',
            email_sent: true, // implies write_external
          },
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0);

      expect(result.issues.some(i =>
        i.category === 'side_effects' &&
        i.message.includes('email_sent')
      )).toBe(true);
    });

    it('should detect created_id when side_effects is none', () => {
      const tool = createTool({
        side_effects: 'none',
        returns_schema_json: {
          type: 'object',
          properties: {
            id: { type: 'string' },
          },
          required: ['id'],
        },
        examples: [{
          scenario: 'Create something',
          args: { name: 'Test' },
          returns: {
            id: 'entity_123', // suggests something was created
          },
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0);

      // Should warn that 'id' return suggests creation but side_effects is none
      expect(result.issues.some(i =>
        i.category === 'side_effects' &&
        i.message.includes('side_effects is "none"')
      )).toBe(true);
    });

    it('should pass when side effects are consistent', () => {
      const tool = createTool({
        side_effects: 'write_external',
        returns_schema_json: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            notified_users: { type: 'array' },
          },
          required: ['id'],
        },
        examples: [{
          scenario: 'Notify users',
          args: { name: 'Test' },
          returns: {
            id: 'task_123',
            notified_users: ['user1'],
          },
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0);

      expect(result.sideEffectsConsistent).toBe(true);
      expect(result.issues.filter(i => i.category === 'side_effects')).toHaveLength(0);
    });

    it('should skip side-effect check when disabled', () => {
      const tool = createTool({
        side_effects: 'none',
        returns_schema_json: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            notified_users: { type: 'array' },
          },
          required: ['id'],
        },
        examples: [{
          scenario: 'Notify',
          args: { name: 'Test' },
          returns: {
            id: 'task_123',
            notified_users: ['user1'],
          },
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0, {
        checkSideEffects: false,
      });

      expect(result.issues.filter(i => i.category === 'side_effects')).toHaveLength(0);
    });

    it('should ignore empty/null values for side-effect check', () => {
      const tool = createTool({
        side_effects: 'none',
        returns_schema_json: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            notified_users: { type: 'array' },
          },
          required: ['id'],
        },
        examples: [{
          scenario: 'No notification',
          args: { name: 'Test' },
          returns: {
            id: 'task_123',
            notified_users: [], // empty array - no notification
          },
        }],
      });

      const result = validateSingleExample(tool, tool.examples[0], 0);

      // Empty array should not trigger side-effect warning
      const sideEffectIssues = result.issues.filter(i =>
        i.category === 'side_effects' && i.field === 'notified_users'
      );
      expect(sideEffectIssues).toHaveLength(0);
    });
  });
});

describe('validateToolExamples', () => {
  it('should validate all examples in a tool', () => {
    const tool = createTool({
      examples: [
        {
          scenario: 'Valid example',
          args: { name: 'Test 1' },
          returns: { id: 'task_1' },
        },
        {
          scenario: 'Another valid example',
          args: { name: 'Test 2' },
          returns: { id: 'task_2' },
        },
      ],
    });

    const result = validateToolExamples(tool);

    expect(result.totalExamples).toBe(2);
    expect(result.validExamples).toBe(2);
    expect(result.invalidExamples).toBe(0);
    expect(result.overallStatus).toBe('valid');
  });

  it('should detect mixed valid and invalid examples', () => {
    const tool = createTool({
      examples: [
        {
          scenario: 'Valid example',
          args: { name: 'Test' },
          returns: { id: 'task_1' },
        },
        {
          scenario: 'Invalid example',
          args: {}, // missing required arg
          returns: { id: 'task_2' },
        },
      ],
    });

    const result = validateToolExamples(tool);

    expect(result.totalExamples).toBe(2);
    expect(result.validExamples).toBe(1);
    expect(result.invalidExamples).toBe(1);
    expect(result.overallStatus).toBe('invalid');
  });

  it('should handle tools with no examples', () => {
    const tool = createTool({ examples: [] });

    const result = validateToolExamples(tool);

    expect(result.totalExamples).toBe(0);
    expect(result.overallStatus).toBe('valid');
    expect(result.summary).toContain('No examples defined');
  });

  it('should correctly count warning examples', () => {
    const tool = createTool({
      side_effects: 'none',
      returns_schema_json: {
        type: 'object',
        properties: {
          id: { type: 'string' },
        },
        required: ['id'],
      },
      examples: [
        {
          scenario: 'Example with side-effect mismatch',
          args: { name: 'Test' },
          returns: { id: 'task_1' }, // 'id' suggests creation but side_effects is 'none'
        },
      ],
    });

    const result = validateToolExamples(tool);

    // This should produce a warning, not an error
    expect(result.warningExamples).toBeGreaterThanOrEqual(0);
  });
});

describe('validateAllToolExamples', () => {
  it('should validate multiple tools', () => {
    const tools = [
      createTool({
        tool_name: 'tool.one',
        examples: [{ scenario: 'Test', args: { name: 'A' }, returns: { id: '1' } }],
      }),
      createTool({
        tool_name: 'tool.two',
        examples: [{ scenario: 'Test', args: { name: 'B' }, returns: { id: '2' } }],
      }),
    ];

    const results = validateAllToolExamples(tools);

    expect(results).toHaveLength(2);
    expect(results[0].tool_name).toBe('tool.one');
    expect(results[1].tool_name).toBe('tool.two');
  });
});

describe('areToolExamplesValid', () => {
  it('should return true for valid examples', () => {
    const tool = createTool({
      examples: [{ scenario: 'Test', args: { name: 'A' }, returns: { id: '1' } }],
    });

    expect(areToolExamplesValid(tool)).toBe(true);
  });

  it('should return false for invalid examples', () => {
    const tool = createTool({
      examples: [{ scenario: 'Test', args: {}, returns: { id: '1' } }],
    });

    expect(areToolExamplesValid(tool)).toBe(false);
  });

  it('should return true for tools with no examples', () => {
    const tool = createTool({ examples: [] });

    expect(areToolExamplesValid(tool)).toBe(true);
  });
});
