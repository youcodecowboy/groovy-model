import { describe, it, expect } from 'vitest';
import {
  validateToolCall,
  validatePlanToolCalls,
  validateWithBundle,
  allToolsInBundle,
  getUnknownTools,
  type ToolCall,
} from '../toolValidator';
import type { ToolDefinition, CompactTool, ToolInjectionBundle } from '../types';

// Sample tool definition
const sampleTool: ToolDefinition = {
  tool_name: 'groovy.task.create',
  title: 'Create Task',
  description: 'Creates a new task',
  args_schema_json: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Task name' },
      assignee: { type: 'string', description: 'Assignee' },
      priority: { type: 'string', enum: ['low', 'medium', 'high'] },
    },
    required: ['name'],
  },
  returns_schema_json: {
    type: 'object',
    properties: {
      task_id: { type: 'string' },
    },
  },
  side_effects: 'write_canonical',
  risk_level: 'low',
  required_permissions: ['task:create'],
  tags: ['task', 'create'],
  examples: [],
  version: 'v1',
  is_active: true,
};

const highRiskTool: ToolDefinition = {
  ...sampleTool,
  tool_name: 'groovy.task.delete',
  title: 'Delete Task',
  risk_level: 'high',
};

const inactiveTool: ToolDefinition = {
  ...sampleTool,
  tool_name: 'groovy.task.deprecated',
  title: 'Deprecated Task',
  is_active: false,
};

const sampleCompactTool: CompactTool = {
  name: 'groovy.task.create',
  description: 'Creates a new task',
  args: {
    name: { type: 'string', required: true, description: 'Task name' },
    assignee: { type: 'string', description: 'Assignee' },
    priority: { type: 'string', enum: ['low', 'medium', 'high'] },
  },
  returns: {
    task_id: { type: 'string' },
  },
  side_effects: 'write_canonical',
  risk: 'low',
};

const sampleBundle: ToolInjectionBundle = {
  toolset_id: 'toolset_test',
  toolset_name: 'Test Toolset',
  tools: [sampleCompactTool],
  prompt_text: '## Available Tools\n...',
  token_estimate: 100,
};

describe('validateToolCall', () => {
  it('validates a valid tool call', () => {
    const toolCall: ToolCall = {
      call_id: 'call_1',
      tool_name: 'groovy.task.create',
      parameters: { name: 'My Task', assignee: 'user123' },
      sequence: 1,
      depends_on: [],
      idempotent: false,
      max_retries: 1,
    };

    const result = validateToolCall(toolCall, [sampleTool]);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('detects unknown tool', () => {
    const toolCall: ToolCall = {
      call_id: 'call_1',
      tool_name: 'groovy.unknown.tool',
      parameters: {},
      sequence: 1,
      depends_on: [],
      idempotent: false,
      max_retries: 1,
    };

    const result = validateToolCall(toolCall, [sampleTool]);

    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.type === 'unknown_tool')).toBe(true);
  });

  it('detects missing required argument', () => {
    const toolCall: ToolCall = {
      call_id: 'call_1',
      tool_name: 'groovy.task.create',
      parameters: { assignee: 'user123' }, // missing 'name'
      sequence: 1,
      depends_on: [],
      idempotent: false,
      max_retries: 1,
    };

    const result = validateToolCall(toolCall, [sampleTool]);

    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.type === 'missing_arg' && e.field === 'name')).toBe(true);
  });

  it('detects extra argument', () => {
    const toolCall: ToolCall = {
      call_id: 'call_1',
      tool_name: 'groovy.task.create',
      parameters: { name: 'Task', unknown_field: 'value' },
      sequence: 1,
      depends_on: [],
      idempotent: false,
      max_retries: 1,
    };

    const result = validateToolCall(toolCall, [sampleTool]);

    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.type === 'extra_arg' && e.field === 'unknown_field')).toBe(true);
  });

  it('detects invalid enum value', () => {
    const toolCall: ToolCall = {
      call_id: 'call_1',
      tool_name: 'groovy.task.create',
      parameters: { name: 'Task', priority: 'ultra' }, // invalid enum value
      sequence: 1,
      depends_on: [],
      idempotent: false,
      max_retries: 1,
    };

    const result = validateToolCall(toolCall, [sampleTool]);

    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.type === 'invalid_arg_type' && e.field === 'priority')).toBe(true);
  });

  it('warns on high-risk tool', () => {
    const toolCall: ToolCall = {
      call_id: 'call_1',
      tool_name: 'groovy.task.delete',
      parameters: {},
      sequence: 1,
      depends_on: [],
      idempotent: false,
      max_retries: 1,
    };

    const result = validateToolCall(toolCall, [highRiskTool], { warnOnHighRisk: true });

    expect(result.warnings.some(w => w.type === 'risk')).toBe(true);
  });

  it('warns on deprecated/inactive tool', () => {
    const toolCall: ToolCall = {
      call_id: 'call_1',
      tool_name: 'groovy.task.deprecated',
      parameters: {},
      sequence: 1,
      depends_on: [],
      idempotent: false,
      max_retries: 1,
    };

    const result = validateToolCall(toolCall, [inactiveTool], { checkDeprecated: true });

    expect(result.warnings.some(w => w.type === 'deprecated')).toBe(true);
  });

  it('works with CompactTool format', () => {
    const toolCall: ToolCall = {
      call_id: 'call_1',
      tool_name: 'groovy.task.create',
      parameters: { name: 'My Task' },
      sequence: 1,
      depends_on: [],
      idempotent: false,
      max_retries: 1,
    };

    const result = validateToolCall(toolCall, [sampleCompactTool]);

    expect(result.valid).toBe(true);
  });
});

describe('validatePlanToolCalls', () => {
  it('validates multiple tool calls', () => {
    const toolCalls: ToolCall[] = [
      {
        call_id: 'call_1',
        tool_name: 'groovy.task.create',
        parameters: { name: 'Task 1' },
        sequence: 1,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
      {
        call_id: 'call_2',
        tool_name: 'groovy.task.create',
        parameters: { name: 'Task 2' },
        sequence: 2,
        depends_on: ['call_1'],
        idempotent: false,
        max_retries: 1,
      },
    ];

    const result = validatePlanToolCalls(toolCalls, [sampleTool]);

    expect(result.valid).toBe(true);
    expect(result.totalCalls).toBe(2);
    expect(result.validCalls).toBe(2);
    expect(result.invalidCalls).toBe(0);
  });

  it('reports invalid calls', () => {
    const toolCalls: ToolCall[] = [
      {
        call_id: 'call_1',
        tool_name: 'groovy.task.create',
        parameters: { name: 'Valid' },
        sequence: 1,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
      {
        call_id: 'call_2',
        tool_name: 'groovy.unknown',
        parameters: {},
        sequence: 2,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
    ];

    const result = validatePlanToolCalls(toolCalls, [sampleTool]);

    expect(result.valid).toBe(false);
    expect(result.validCalls).toBe(1);
    expect(result.invalidCalls).toBe(1);
    expect(result.unknownTools).toContain('groovy.unknown');
  });

  it('collects missing required args', () => {
    const toolCalls: ToolCall[] = [
      {
        call_id: 'call_1',
        tool_name: 'groovy.task.create',
        parameters: {}, // missing 'name'
        sequence: 1,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
    ];

    const result = validatePlanToolCalls(toolCalls, [sampleTool]);

    expect(result.valid).toBe(false);
    expect(result.missingRequiredArgs).toHaveLength(1);
    expect(result.missingRequiredArgs[0].tool).toBe('groovy.task.create');
    expect(result.missingRequiredArgs[0].args).toContain('name');
  });

  it('generates meaningful summary', () => {
    const toolCalls: ToolCall[] = [
      {
        call_id: 'call_1',
        tool_name: 'groovy.unknown',
        parameters: {},
        sequence: 1,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
    ];

    const result = validatePlanToolCalls(toolCalls, [sampleTool]);

    expect(result.summary).toContain('invalid');
    expect(result.summary).toContain('Unknown tools');
  });
});

describe('validateWithBundle', () => {
  it('validates against bundle', () => {
    const toolCalls: ToolCall[] = [
      {
        call_id: 'call_1',
        tool_name: 'groovy.task.create',
        parameters: { name: 'Test' },
        sequence: 1,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
    ];

    const result = validateWithBundle(toolCalls, sampleBundle);

    expect(result.valid).toBe(true);
  });

  it('detects tool not in bundle', () => {
    const toolCalls: ToolCall[] = [
      {
        call_id: 'call_1',
        tool_name: 'groovy.other.tool',
        parameters: {},
        sequence: 1,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
    ];

    const result = validateWithBundle(toolCalls, sampleBundle);

    expect(result.valid).toBe(false);
    expect(result.unknownTools).toContain('groovy.other.tool');
  });
});

describe('allToolsInBundle', () => {
  it('returns true when all tools in bundle', () => {
    const toolCalls: ToolCall[] = [
      {
        call_id: 'call_1',
        tool_name: 'groovy.task.create',
        parameters: {},
        sequence: 1,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
    ];

    expect(allToolsInBundle(toolCalls, sampleBundle)).toBe(true);
  });

  it('returns false when tool not in bundle', () => {
    const toolCalls: ToolCall[] = [
      {
        call_id: 'call_1',
        tool_name: 'groovy.other.tool',
        parameters: {},
        sequence: 1,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
    ];

    expect(allToolsInBundle(toolCalls, sampleBundle)).toBe(false);
  });
});

describe('getUnknownTools', () => {
  it('returns unknown tools', () => {
    const toolCalls: ToolCall[] = [
      {
        call_id: 'call_1',
        tool_name: 'groovy.task.create',
        parameters: {},
        sequence: 1,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
      {
        call_id: 'call_2',
        tool_name: 'groovy.unknown.a',
        parameters: {},
        sequence: 2,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
      {
        call_id: 'call_3',
        tool_name: 'groovy.unknown.b',
        parameters: {},
        sequence: 3,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
    ];

    const unknown = getUnknownTools(toolCalls, sampleBundle);

    expect(unknown).toHaveLength(2);
    expect(unknown).toContain('groovy.unknown.a');
    expect(unknown).toContain('groovy.unknown.b');
  });

  it('returns empty array when all known', () => {
    const toolCalls: ToolCall[] = [
      {
        call_id: 'call_1',
        tool_name: 'groovy.task.create',
        parameters: {},
        sequence: 1,
        depends_on: [],
        idempotent: false,
        max_retries: 1,
      },
    ];

    const unknown = getUnknownTools(toolCalls, sampleBundle);

    expect(unknown).toHaveLength(0);
  });
});
