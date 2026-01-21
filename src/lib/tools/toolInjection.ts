/**
 * Tool Injection Module
 *
 * Formats tool definitions for injection into the Planner's prompt.
 * Provides compact representations optimized for LLM consumption.
 */

import type {
  ToolDefinition,
  ToolsetDefinition,
  CompactTool,
  ArgSchema,
  ToolInjectionBundle,
  ToolInjectionOptions,
} from './types';

const DEFAULT_OPTIONS: Required<ToolInjectionOptions> = {
  includeExamples: false,
  maxExamplesPerTool: 1,
  includeFullSchemas: false,
  filterTags: [],
  excludeTags: [],
  maxTokens: 4000,
};

/**
 * Estimate token count for a string (roughly 4 chars per token)
 */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Convert a JSON Schema property to a compact ArgSchema
 */
function schemaPropertyToArg(
  name: string,
  prop: Record<string, unknown>,
  required: string[] = []
): ArgSchema {
  const arg: ArgSchema = {
    type: (prop.type as string) || 'any',
  };

  if (prop.description) {
    arg.description = prop.description as string;
  }

  if (required.includes(name)) {
    arg.required = true;
  }

  if (prop.enum) {
    arg.enum = prop.enum as string[];
  }

  if (prop.default !== undefined) {
    arg.default = prop.default;
  }

  return arg;
}

/**
 * Convert a full JSON Schema to compact arg map
 */
function jsonSchemaToArgMap(schema: Record<string, unknown>): Record<string, ArgSchema> {
  const properties = (schema.properties || {}) as Record<string, Record<string, unknown>>;
  const required = (schema.required || []) as string[];
  const result: Record<string, ArgSchema> = {};

  for (const [name, prop] of Object.entries(properties)) {
    result[name] = schemaPropertyToArg(name, prop, required);
  }

  return result;
}

/**
 * Convert a ToolDefinition to CompactTool format
 */
export function toCompactTool(tool: ToolDefinition): CompactTool {
  return {
    name: tool.tool_name,
    description: tool.description,
    args: jsonSchemaToArgMap(tool.args_schema_json as Record<string, unknown>),
    returns: jsonSchemaToArgMap(tool.returns_schema_json as Record<string, unknown>),
    side_effects: tool.side_effects as CompactTool['side_effects'],
    risk: tool.risk_level as CompactTool['risk'],
  };
}

/**
 * Filter tools based on options
 */
function filterTools(tools: ToolDefinition[], options: Required<ToolInjectionOptions>): ToolDefinition[] {
  return tools.filter(tool => {
    // Must be active
    if (!tool.is_active) return false;

    // Filter by tags (include)
    if (options.filterTags.length > 0) {
      if (!options.filterTags.some(tag => tool.tags.includes(tag))) {
        return false;
      }
    }

    // Filter by tags (exclude)
    if (options.excludeTags.length > 0) {
      if (options.excludeTags.some(tag => tool.tags.includes(tag))) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Format a compact tool for prompt injection
 */
function formatToolForPrompt(
  tool: CompactTool,
  options: Required<ToolInjectionOptions>,
  originalTool?: ToolDefinition
): string {
  const lines: string[] = [];

  lines.push(`### ${tool.name}`);
  lines.push(`${tool.description}`);
  lines.push('');

  // Args
  lines.push('**Arguments:**');
  const argEntries = Object.entries(tool.args);
  if (argEntries.length === 0) {
    lines.push('  (none)');
  } else {
    for (const [name, arg] of argEntries) {
      const reqMarker = arg.required ? ' *' : '';
      const enumStr = arg.enum ? ` [${arg.enum.join('|')}]` : '';
      const defaultStr = arg.default !== undefined ? ` (default: ${JSON.stringify(arg.default)})` : '';
      const desc = arg.description ? ` - ${arg.description}` : '';
      lines.push(`  - ${name}${reqMarker}: ${arg.type}${enumStr}${defaultStr}${desc}`);
    }
  }
  lines.push('');

  // Returns
  lines.push('**Returns:**');
  const returnEntries = Object.entries(tool.returns);
  if (returnEntries.length === 0) {
    lines.push('  (void)');
  } else {
    for (const [name, ret] of returnEntries) {
      const desc = ret.description ? ` - ${ret.description}` : '';
      lines.push(`  - ${name}: ${ret.type}${desc}`);
    }
  }
  lines.push('');

  // Metadata
  lines.push(`**Side Effects:** ${tool.side_effects} | **Risk:** ${tool.risk}`);
  lines.push('');

  // Examples
  if (options.includeExamples && originalTool?.examples && originalTool.examples.length > 0) {
    const examples = originalTool.examples.slice(0, options.maxExamplesPerTool);
    lines.push('**Example:**');
    for (const example of examples) {
      if (example.description) {
        lines.push(`  // ${example.description}`);
      }
      lines.push(`  Input: ${JSON.stringify(example.args)}`);
      lines.push(`  Output: ${JSON.stringify(example.returns)}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Create a tool injection bundle from tools and toolset
 */
export function createToolInjectionBundle(
  tools: ToolDefinition[],
  toolset: ToolsetDefinition,
  options: Partial<ToolInjectionOptions> = {}
): ToolInjectionBundle {
  const opts: Required<ToolInjectionOptions> = { ...DEFAULT_OPTIONS, ...options };

  // Filter tools to those in the toolset
  const toolsetTools = tools.filter(t => toolset.tool_names.includes(t.tool_name));

  // Apply additional filters
  const filteredTools = filterTools(toolsetTools, opts);

  // Convert to compact format
  const compactTools = filteredTools.map(toCompactTool);

  // Build prompt text
  const promptParts: string[] = [
    '## Available Tools',
    '',
    `Toolset: **${toolset.name}** (${toolset.toolset_id})`,
    '',
    'The following tools are available for generating ActionPlan tool_calls:',
    '',
    '---',
    '',
  ];

  for (let i = 0; i < compactTools.length; i++) {
    const compactTool = compactTools[i];
    const originalTool = filteredTools[i];
    promptParts.push(formatToolForPrompt(compactTool, opts, originalTool));
    promptParts.push('---');
    promptParts.push('');
  }

  promptParts.push('');
  promptParts.push('**Tool Call Format:**');
  promptParts.push('```json');
  promptParts.push('{');
  promptParts.push('  "call_id": "call_<uuid>",');
  promptParts.push('  "tool_name": "<tool_name from above>",');
  promptParts.push('  "parameters": { /* args as defined above */ },');
  promptParts.push('  "description": "<what this call does>",');
  promptParts.push('  "expected_result": "<what to expect>",');
  promptParts.push('  "sequence": <order number>,');
  promptParts.push('  "depends_on": ["<call_ids this depends on>"],');
  promptParts.push('  "idempotent": <true if safe to retry>,');
  promptParts.push('  "max_retries": <1-3>');
  promptParts.push('}');
  promptParts.push('```');
  promptParts.push('');
  promptParts.push('**Important:**');
  promptParts.push('- Only use tools from the list above');
  promptParts.push('- Required arguments (marked with *) must be provided');
  promptParts.push('- High-risk tools should have appropriate risk_flags in the plan');
  promptParts.push('');

  const promptText = promptParts.join('\n');

  return {
    toolset_id: toolset.toolset_id,
    toolset_name: toolset.name,
    tools: compactTools,
    prompt_text: promptText,
    token_estimate: estimateTokens(promptText),
  };
}

/**
 * Create a minimal tool injection (just tool names and basic info)
 * Used when token budget is tight
 */
export function createMinimalToolInjection(
  tools: ToolDefinition[],
  toolset: ToolsetDefinition
): string {
  const toolsetTools = tools.filter(t =>
    toolset.tool_names.includes(t.tool_name) && t.is_active
  );

  const lines: string[] = [
    '## Available Tools',
    '',
    `Toolset: ${toolset.name}`,
    '',
  ];

  for (const tool of toolsetTools) {
    const requiredArgs = Object.entries(
      (tool.args_schema_json as { properties?: Record<string, unknown>; required?: string[] }).properties || {}
    )
      .filter(([name]) =>
        ((tool.args_schema_json as { required?: string[] }).required || []).includes(name)
      )
      .map(([name]) => name);

    lines.push(`- **${tool.tool_name}**: ${tool.title}`);
    if (requiredArgs.length > 0) {
      lines.push(`  Required: ${requiredArgs.join(', ')}`);
    }
  }

  lines.push('');
  lines.push('Use only tools from this list. Check tool definitions for full schemas.');

  return lines.join('\n');
}

/**
 * Get tool names from a toolset
 */
export function getToolNamesFromBundle(bundle: ToolInjectionBundle): string[] {
  return bundle.tools.map(t => t.name);
}

/**
 * Check if a tool name is in a bundle
 */
export function isToolInBundle(toolName: string, bundle: ToolInjectionBundle): boolean {
  return bundle.tools.some(t => t.name === toolName);
}

/**
 * Get a specific tool from a bundle
 */
export function getToolFromBundle(
  toolName: string,
  bundle: ToolInjectionBundle
): CompactTool | undefined {
  return bundle.tools.find(t => t.name === toolName);
}
