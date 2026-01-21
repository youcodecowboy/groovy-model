import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createToolInjectionBundle } from '../toolInjection';
import type { ToolDefinition, ToolsetDefinition, ToolInjectionBundle } from '../types';

// Sample tools for testing
const sampleTools: ToolDefinition[] = [
  {
    tool_name: 'groovy.task.create',
    title: 'Create Task',
    description: 'Creates a new task',
    args_schema_json: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        assignee: { type: 'string' },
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
  },
  {
    tool_name: 'groovy.task.update',
    title: 'Update Task',
    description: 'Updates an existing task',
    args_schema_json: {
      type: 'object',
      properties: {
        task_id: { type: 'string' },
        fields: { type: 'object' },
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
    risk_level: 'low',
    required_permissions: ['task:update'],
    tags: ['task', 'update'],
    examples: [],
    version: 'v1',
    is_active: true,
  },
];

const sampleToolset: ToolsetDefinition = {
  toolset_id: 'toolset_default_v1',
  name: 'Default Toolset V1',
  description: 'Default set of tools',
  tool_names: ['groovy.task.create', 'groovy.task.update'],
  is_default: true,
  domain: undefined,
};

describe('Toolset Integration', () => {
  describe('createToolInjectionBundle', () => {
    it('creates a bundle with all tools from the toolset', () => {
      const bundle = createToolInjectionBundle(sampleTools, sampleToolset);

      expect(bundle.toolset_id).toBe('toolset_default_v1');
      expect(bundle.toolset_name).toBe('Default Toolset V1');
      expect(bundle.tools).toHaveLength(2);
    });

    it('generates prompt text with tool descriptions', () => {
      const bundle = createToolInjectionBundle(sampleTools, sampleToolset);

      expect(bundle.prompt_text).toContain('Available Tools');
      expect(bundle.prompt_text).toContain('groovy.task.create');
      expect(bundle.prompt_text).toContain('Creates a new task');
    });

    it('includes token estimate', () => {
      const bundle = createToolInjectionBundle(sampleTools, sampleToolset);

      expect(bundle.token_estimate).toBeGreaterThan(0);
      // Token estimate should be roughly prompt_text length / 4
      expect(bundle.token_estimate).toBeCloseTo(bundle.prompt_text.length / 4, -1);
    });

    it('provides tool names list for provenance', () => {
      const bundle = createToolInjectionBundle(sampleTools, sampleToolset);
      const toolNames = bundle.tools.map(t => t.name);

      expect(toolNames).toContain('groovy.task.create');
      expect(toolNames).toContain('groovy.task.update');
    });
  });

  describe('Toolset provenance', () => {
    it('bundle contains all required provenance info', () => {
      const bundle = createToolInjectionBundle(sampleTools, sampleToolset);

      // These are the fields needed for testRun.stageOutputs provenance
      expect(bundle.toolset_id).toBeDefined();
      expect(bundle.toolset_name).toBeDefined();
      expect(bundle.tools.length).toBeGreaterThan(0);
      expect(bundle.token_estimate).toBeDefined();
    });

    it('bundle can be converted to stageOutputs format', () => {
      const bundle = createToolInjectionBundle(sampleTools, sampleToolset);

      // Convert to stageOutputs format
      const stageOutputs = {
        toolset_id_used: bundle.toolset_id,
        tool_names_used: bundle.tools.map(t => t.name),
        tool_token_estimate: bundle.token_estimate,
        toolset_name: bundle.toolset_name,
      };

      expect(stageOutputs.toolset_id_used).toBe('toolset_default_v1');
      expect(stageOutputs.tool_names_used).toHaveLength(2);
      expect(stageOutputs.tool_token_estimate).toBeGreaterThan(0);
      expect(stageOutputs.toolset_name).toBe('Default Toolset V1');
    });
  });
});

describe('Tool validation in pipeline', () => {
  it('validates tool calls against toolset', () => {
    const bundle = createToolInjectionBundle(sampleTools, sampleToolset);
    const toolNames = bundle.tools.map(t => t.name);

    // Simulate checking if a tool call is valid
    const validToolCall = { tool_name: 'groovy.task.create' };
    const invalidToolCall = { tool_name: 'groovy.unknown' };

    expect(toolNames.includes(validToolCall.tool_name)).toBe(true);
    expect(toolNames.includes(invalidToolCall.tool_name)).toBe(false);
  });
});
