import { describe, it, expect } from 'vitest';
import {
  toCompactTool,
  createToolInjectionBundle,
  createMinimalToolInjection,
  getToolNamesFromBundle,
  isToolInBundle,
  getToolFromBundle,
} from '../toolInjection';
import type { ToolDefinition, ToolsetDefinition } from '../types';

// Sample tool definitions for testing
const sampleTools: ToolDefinition[] = [
  {
    tool_name: 'groovy.task.create',
    title: 'Create Task',
    description: 'Creates a new task in the system',
    args_schema_json: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Task name' },
        assignee: { type: 'string', description: 'User to assign' },
        priority: { type: 'string', enum: ['low', 'medium', 'high'] },
      },
      required: ['name'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        task_id: { type: 'string' },
        status: { type: 'string' },
      },
      required: ['task_id'],
    },
    side_effects: 'write_canonical',
    risk_level: 'low',
    required_permissions: ['task:create'],
    tags: ['task', 'create', 'core'],
    examples: [
      {
        description: 'Create simple task',
        args: { name: 'Review PR', assignee: 'user123' },
        returns: { task_id: 'task_abc', status: 'pending' },
      },
    ],
    version: 'v1',
    is_active: true,
  },
  {
    tool_name: 'groovy.task.delete',
    title: 'Delete Task',
    description: 'Deletes an existing task',
    args_schema_json: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: 'Task to delete' },
      },
      required: ['task_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
      },
    },
    side_effects: 'write_canonical',
    risk_level: 'high',
    required_permissions: ['task:delete'],
    tags: ['task', 'delete', 'destructive'],
    examples: [],
    version: 'v1',
    is_active: true,
  },
  {
    tool_name: 'groovy.task.deprecated',
    title: 'Old Task Tool',
    description: 'Deprecated task tool',
    args_schema_json: { type: 'object', properties: {} },
    returns_schema_json: { type: 'object', properties: {} },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: [],
    tags: ['task', 'deprecated'],
    examples: [],
    version: 'v0',
    is_active: false,
  },
];

const sampleToolset: ToolsetDefinition = {
  toolset_id: 'toolset_test_v1',
  name: 'Test Toolset V1',
  description: 'A test toolset',
  tool_names: ['groovy.task.create', 'groovy.task.delete'],
  is_default: true,
  domain: undefined,
};

describe('toCompactTool', () => {
  it('converts ToolDefinition to CompactTool', () => {
    const compact = toCompactTool(sampleTools[0]);

    expect(compact.name).toBe('groovy.task.create');
    expect(compact.description).toBe('Creates a new task in the system');
    expect(compact.side_effects).toBe('write_canonical');
    expect(compact.risk).toBe('low');
  });

  it('extracts args from schema', () => {
    const compact = toCompactTool(sampleTools[0]);

    expect(compact.args).toHaveProperty('name');
    expect(compact.args.name.type).toBe('string');
    expect(compact.args.name.required).toBe(true);
    expect(compact.args.assignee.required).toBeUndefined();
  });

  it('extracts enum values', () => {
    const compact = toCompactTool(sampleTools[0]);

    expect(compact.args.priority.enum).toEqual(['low', 'medium', 'high']);
  });

  it('extracts returns schema', () => {
    const compact = toCompactTool(sampleTools[0]);

    expect(compact.returns).toHaveProperty('task_id');
    expect(compact.returns.task_id.type).toBe('string');
  });
});

describe('createToolInjectionBundle', () => {
  it('creates bundle with tools from toolset', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset);

    expect(bundle.toolset_id).toBe('toolset_test_v1');
    expect(bundle.toolset_name).toBe('Test Toolset V1');
    expect(bundle.tools).toHaveLength(2); // Only active tools in toolset
    expect(bundle.tools.map(t => t.name)).toContain('groovy.task.create');
    expect(bundle.tools.map(t => t.name)).toContain('groovy.task.delete');
  });

  it('excludes inactive tools', () => {
    const toolsetWithDeprecated: ToolsetDefinition = {
      ...sampleToolset,
      tool_names: ['groovy.task.create', 'groovy.task.deprecated'],
    };

    const bundle = createToolInjectionBundle(sampleTools, toolsetWithDeprecated);

    expect(bundle.tools).toHaveLength(1);
    expect(bundle.tools[0].name).toBe('groovy.task.create');
  });

  it('generates prompt text', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset);

    expect(bundle.prompt_text).toContain('Available Tools');
    expect(bundle.prompt_text).toContain('groovy.task.create');
    expect(bundle.prompt_text).toContain('Creates a new task');
    expect(bundle.prompt_text).toContain('**Arguments:**');
    expect(bundle.prompt_text).toContain('**Returns:**');
  });

  it('includes examples when requested', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset, {
      includeExamples: true,
    });

    expect(bundle.prompt_text).toContain('Example');
    expect(bundle.prompt_text).toContain('Review PR');
  });

  it('filters by tags', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset, {
      filterTags: ['destructive'],
    });

    expect(bundle.tools).toHaveLength(1);
    expect(bundle.tools[0].name).toBe('groovy.task.delete');
  });

  it('excludes by tags', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset, {
      excludeTags: ['destructive'],
    });

    expect(bundle.tools).toHaveLength(1);
    expect(bundle.tools[0].name).toBe('groovy.task.create');
  });

  it('estimates token count', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset);

    expect(bundle.token_estimate).toBeGreaterThan(0);
    // Token estimate should be roughly prompt_text length / 4
    expect(bundle.token_estimate).toBeCloseTo(bundle.prompt_text.length / 4, -1);
  });
});

describe('createMinimalToolInjection', () => {
  it('creates minimal prompt', () => {
    const prompt = createMinimalToolInjection(sampleTools, sampleToolset);

    expect(prompt).toContain('Available Tools');
    expect(prompt).toContain('groovy.task.create');
    expect(prompt).toContain('Create Task');
    expect(prompt).toContain('Required: name');
  });

  it('excludes inactive tools', () => {
    const toolsetWithDeprecated: ToolsetDefinition = {
      ...sampleToolset,
      tool_names: ['groovy.task.create', 'groovy.task.deprecated'],
    };

    const prompt = createMinimalToolInjection(sampleTools, toolsetWithDeprecated);

    expect(prompt).toContain('groovy.task.create');
    expect(prompt).not.toContain('groovy.task.deprecated');
  });
});

describe('getToolNamesFromBundle', () => {
  it('returns all tool names', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset);
    const names = getToolNamesFromBundle(bundle);

    expect(names).toHaveLength(2);
    expect(names).toContain('groovy.task.create');
    expect(names).toContain('groovy.task.delete');
  });
});

describe('isToolInBundle', () => {
  it('returns true for tool in bundle', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset);

    expect(isToolInBundle('groovy.task.create', bundle)).toBe(true);
  });

  it('returns false for tool not in bundle', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset);

    expect(isToolInBundle('groovy.unknown', bundle)).toBe(false);
  });
});

describe('getToolFromBundle', () => {
  it('returns tool if found', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset);
    const tool = getToolFromBundle('groovy.task.create', bundle);

    expect(tool).toBeDefined();
    expect(tool?.name).toBe('groovy.task.create');
    expect(tool?.description).toBe('Creates a new task in the system');
  });

  it('returns undefined if not found', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset);
    const tool = getToolFromBundle('groovy.unknown', bundle);

    expect(tool).toBeUndefined();
  });
});
