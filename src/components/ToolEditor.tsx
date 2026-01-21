'use client';

import { useState } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { ToolExampleValidation, ExampleValidationBadge } from './ToolExampleValidation';
import type { ToolDefinition, SideEffect, RiskLevel } from '@/lib/tools';

const RISK_LEVELS = ['low', 'medium', 'high'] as const;
const SIDE_EFFECTS = ['none', 'write_canonical', 'write_external'] as const;
const COMMON_TAGS = ['task', 'workflow', 'entity', 'user', 'notification', 'batch', 'read', 'create', 'update', 'delete', 'core', 'destructive'];

type ToolData = {
  _id: string;
  tool_name: string;
  title: string;
  description: string;
  args_schema_json: object;
  returns_schema_json: object;
  side_effects: string;
  risk_level: string;
  required_permissions: string[];
  tags: string[];
  examples: Array<{ args: object; returns: object; description?: string }>;
  version: string;
  is_active: boolean;
  notes?: string;
};

export function ToolEditor() {
  const [selectedTool, setSelectedTool] = useState<string | null>(null);
  const [filterTag, setFilterTag] = useState<string>('');
  const [filterRisk, setFilterRisk] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editedTool, setEditedTool] = useState<Partial<ToolData>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [activeTab, setActiveTab] = useState<'tools' | 'toolsets'>('tools');

  // Queries
  const tools = useQuery(api.tools.listTools, { activeOnly: false });
  const toolsets = useQuery(api.tools.listToolsets, {});
  const selectedToolData = useQuery(
    api.tools.getToolByName,
    selectedTool ? { tool_name: selectedTool } : 'skip'
  ) as ToolData | null;

  // Mutations
  const updateTool = useMutation(api.tools.updateTool);
  const setToolActive = useMutation(api.tools.setToolActive);
  const seedTools = useMutation(api.seedTools.seedDefaultToolsV0);
  const createToolset = useMutation(api.tools.createToolset);
  const updateToolset = useMutation(api.tools.updateToolset);

  // Filter tools
  const filteredTools = tools?.filter(tool => {
    if (filterTag && !tool.tags.includes(filterTag)) return false;
    if (filterRisk && tool.risk_level !== filterRisk) return false;
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        tool.tool_name.toLowerCase().includes(query) ||
        tool.title.toLowerCase().includes(query) ||
        tool.description.toLowerCase().includes(query)
      );
    }
    return true;
  });

  // Get unique tags from all tools
  const allTags = [...new Set(tools?.flatMap(t => t.tags) || [])].sort();

  const handleSeed = async () => {
    setIsSeeding(true);
    try {
      const result = await seedTools({ force: false });
      console.log('Seed result:', result);
    } catch (error) {
      console.error('Failed to seed tools:', error);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleStartEdit = () => {
    if (selectedToolData) {
      setEditedTool({
        title: selectedToolData.title,
        description: selectedToolData.description,
        tags: [...selectedToolData.tags],
        risk_level: selectedToolData.risk_level,
        side_effects: selectedToolData.side_effects,
        required_permissions: [...selectedToolData.required_permissions],
        notes: selectedToolData.notes,
      });
      setIsEditing(true);
    }
  };

  const handleSaveEdit = async () => {
    if (!selectedToolData) return;
    setIsSaving(true);
    try {
      await updateTool({
        id: selectedToolData._id as any,
        ...editedTool,
      });
      setIsEditing(false);
    } catch (error) {
      console.error('Failed to update tool:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (tool: ToolData) => {
    try {
      await setToolActive({
        id: tool._id as any,
        is_active: !tool.is_active,
      });
    } catch (error) {
      console.error('Failed to toggle tool active state:', error);
    }
  };

  const getRiskBadgeColor = (risk: string) => {
    switch (risk) {
      case 'low': return 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300';
      case 'medium': return 'bg-yellow-100 dark:bg-yellow-900 text-yellow-700 dark:text-yellow-300';
      case 'high': return 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300';
      default: return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300';
    }
  };

  const getSideEffectsBadgeColor = (effects: string) => {
    switch (effects) {
      case 'none': return 'bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300';
      case 'write_canonical': return 'bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300';
      case 'write_external': return 'bg-orange-100 dark:bg-orange-900 text-orange-700 dark:text-orange-300';
      default: return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300';
    }
  };

  return (
    <div>
      {/* Tab Selector */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setActiveTab('tools')}
          className={`px-4 py-2 text-sm font-medium rounded-t ${
            activeTab === 'tools'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-b-0 border-zinc-200 dark:border-zinc-800'
              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
          }`}
        >
          Tools ({tools?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('toolsets')}
          className={`px-4 py-2 text-sm font-medium rounded-t ${
            activeTab === 'toolsets'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-b-0 border-zinc-200 dark:border-zinc-800'
              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
          }`}
        >
          Toolsets ({toolsets?.length || 0})
        </button>
      </div>

      {activeTab === 'tools' ? (
        <div className="grid grid-cols-4 gap-6">
          {/* Tool List Sidebar */}
          <div className="col-span-1">
            <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Tools
                </h3>
                <button
                  onClick={handleSeed}
                  disabled={isSeeding}
                  className="px-2 py-1 text-xs bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50"
                >
                  {isSeeding ? 'Seeding...' : 'Seed V0'}
                </button>
              </div>

              {/* Search */}
              <input
                type="text"
                placeholder="Search tools..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full mb-3 px-2 py-1.5 text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              />

              {/* Filters */}
              <div className="flex gap-2 mb-3">
                <select
                  value={filterTag}
                  onChange={(e) => setFilterTag(e.target.value)}
                  className="flex-1 px-2 py-1 text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded"
                >
                  <option value="">All Tags</option>
                  {allTags.map(tag => (
                    <option key={tag} value={tag}>{tag}</option>
                  ))}
                </select>
                <select
                  value={filterRisk}
                  onChange={(e) => setFilterRisk(e.target.value)}
                  className="flex-1 px-2 py-1 text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded"
                >
                  <option value="">All Risk</option>
                  {RISK_LEVELS.map(risk => (
                    <option key={risk} value={risk}>{risk}</option>
                  ))}
                </select>
              </div>

              {/* Tool List */}
              <div className="space-y-1 max-h-[500px] overflow-y-auto">
                {!tools && (
                  <p className="text-xs text-zinc-500 text-center py-4">Loading...</p>
                )}
                {tools && filteredTools?.length === 0 && (
                  <p className="text-xs text-zinc-500 text-center py-4">
                    {tools.length === 0 ? 'No tools. Click "Seed V0" to add defaults.' : 'No matching tools'}
                  </p>
                )}
                {filteredTools?.map((tool) => (
                  <button
                    key={tool._id}
                    onClick={() => {
                      setSelectedTool(tool.tool_name);
                      setIsEditing(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded text-sm ${
                      selectedTool === tool.tool_name
                        ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                        : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    } ${!tool.is_active ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs truncate">{tool.tool_name}</span>
                      <div className="flex items-center gap-1">
                        <ExampleValidationBadge tool={tool as unknown as ToolDefinition} />
                        <span className={`px-1.5 py-0.5 text-[10px] rounded ${getRiskBadgeColor(tool.risk_level)}`}>
                          {tool.risk_level}
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {tool.title}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="col-span-3 space-y-4">
            {!selectedTool && (
              <div className="bg-zinc-50 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-8 text-center">
                <p className="text-zinc-500 dark:text-zinc-400">
                  Select a tool from the list to view details
                </p>
              </div>
            )}

            {selectedToolData && (
              <>
                {/* Tool Header */}
                <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                          {selectedToolData.title}
                        </h2>
                        {!selectedToolData.is_active && (
                          <span className="px-2 py-0.5 text-xs bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300 rounded">
                            Inactive
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 font-mono mt-1">{selectedToolData.tool_name}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleActive(selectedToolData)}
                        className={`px-3 py-1.5 text-sm rounded ${
                          selectedToolData.is_active
                            ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 hover:bg-red-200'
                            : 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 hover:bg-green-200'
                        }`}
                      >
                        {selectedToolData.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      {!isEditing && (
                        <button
                          onClick={handleStartEdit}
                          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tool Details */}
                <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                    Description
                  </h3>
                  {isEditing ? (
                    <textarea
                      value={editedTool.description || ''}
                      onChange={(e) => setEditedTool(prev => ({ ...prev, description: e.target.value }))}
                      className="w-full h-24 p-3 text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  ) : (
                    <p className="text-sm text-zinc-700 dark:text-zinc-300">
                      {selectedToolData.description}
                    </p>
                  )}
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Risk & Side Effects */}
                  <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                      Behavior
                    </h3>
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs text-zinc-500 dark:text-zinc-400">Risk Level</label>
                        {isEditing ? (
                          <select
                            value={editedTool.risk_level || 'low'}
                            onChange={(e) => setEditedTool(prev => ({ ...prev, risk_level: e.target.value }))}
                            className="w-full mt-1 px-2 py-1.5 text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded"
                          >
                            {RISK_LEVELS.map(level => (
                              <option key={level} value={level}>{level}</option>
                            ))}
                          </select>
                        ) : (
                          <p className="mt-1">
                            <span className={`px-2 py-0.5 text-xs rounded ${getRiskBadgeColor(selectedToolData.risk_level)}`}>
                              {selectedToolData.risk_level}
                            </span>
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-zinc-500 dark:text-zinc-400">Side Effects</label>
                        {isEditing ? (
                          <select
                            value={editedTool.side_effects || 'none'}
                            onChange={(e) => setEditedTool(prev => ({ ...prev, side_effects: e.target.value }))}
                            className="w-full mt-1 px-2 py-1.5 text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded"
                          >
                            {SIDE_EFFECTS.map(effect => (
                              <option key={effect} value={effect}>{effect}</option>
                            ))}
                          </select>
                        ) : (
                          <p className="mt-1">
                            <span className={`px-2 py-0.5 text-xs rounded ${getSideEffectsBadgeColor(selectedToolData.side_effects)}`}>
                              {selectedToolData.side_effects}
                            </span>
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-zinc-500 dark:text-zinc-400">Version</label>
                        <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">{selectedToolData.version}</p>
                      </div>
                    </div>
                  </div>

                  {/* Tags & Permissions */}
                  <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                      Tags & Permissions
                    </h3>
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs text-zinc-500 dark:text-zinc-400">Tags</label>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(isEditing ? editedTool.tags : selectedToolData.tags)?.map(tag => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 text-xs bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded"
                            >
                              {tag}
                              {isEditing && (
                                <button
                                  onClick={() => setEditedTool(prev => ({
                                    ...prev,
                                    tags: prev.tags?.filter(t => t !== tag)
                                  }))}
                                  className="ml-1 text-zinc-400 hover:text-zinc-600"
                                >
                                  x
                                </button>
                              )}
                            </span>
                          ))}
                          {isEditing && (
                            <select
                              onChange={(e) => {
                                if (e.target.value && !editedTool.tags?.includes(e.target.value)) {
                                  setEditedTool(prev => ({
                                    ...prev,
                                    tags: [...(prev.tags || []), e.target.value]
                                  }));
                                }
                                e.target.value = '';
                              }}
                              className="px-2 py-0.5 text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded"
                            >
                              <option value="">+ Add tag</option>
                              {COMMON_TAGS.filter(t => !editedTool.tags?.includes(t)).map(tag => (
                                <option key={tag} value={tag}>{tag}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="text-xs text-zinc-500 dark:text-zinc-400">Required Permissions</label>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {selectedToolData.required_permissions.map(perm => (
                            <span
                              key={perm}
                              className="px-2 py-0.5 text-xs bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 rounded font-mono"
                            >
                              {perm}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Args Schema */}
                <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                    Arguments Schema
                  </h3>
                  <pre className="p-3 text-xs font-mono bg-zinc-50 dark:bg-zinc-800 rounded overflow-x-auto max-h-60">
                    {JSON.stringify(selectedToolData.args_schema_json, null, 2)}
                  </pre>
                </div>

                {/* Returns Schema */}
                <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                    Returns Schema
                  </h3>
                  <pre className="p-3 text-xs font-mono bg-zinc-50 dark:bg-zinc-800 rounded overflow-x-auto max-h-60">
                    {JSON.stringify(selectedToolData.returns_schema_json, null, 2)}
                  </pre>
                </div>

                {/* Examples with Validation */}
                <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                    Examples & Validation
                  </h3>
                  <ToolExampleValidation
                    tool={selectedToolData as unknown as ToolDefinition}
                    showDetails={true}
                  />
                </div>

                {/* Edit Actions */}
                {isEditing && (
                  <div className="flex gap-2 justify-end">
                    <button
                      onClick={() => setIsEditing(false)}
                      className="px-4 py-2 text-sm border border-zinc-300 dark:border-zinc-600 text-zinc-700 dark:text-zinc-300 rounded hover:bg-zinc-50 dark:hover:bg-zinc-800"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      disabled={isSaving}
                      className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                    >
                      {isSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        /* Toolsets Tab */
        <ToolsetsView toolsets={toolsets || []} tools={tools || []} />
      )}
    </div>
  );
}

// Toolsets sub-view component
function ToolsetsView({
  toolsets,
  tools
}: {
  toolsets: Array<{
    _id: string;
    toolset_id: string;
    name: string;
    description?: string;
    tool_names: string[];
    is_default: boolean;
    domain?: string;
  }>;
  tools: ToolData[];
}) {
  const [selectedToolset, setSelectedToolset] = useState<string | null>(null);
  const updateToolset = useMutation(api.tools.updateToolset);
  const createToolset = useMutation(api.tools.createToolset);

  const selectedToolsetData = toolsets.find(ts => ts.toolset_id === selectedToolset);
  const toolsetTools = selectedToolsetData
    ? tools.filter(t => selectedToolsetData.tool_names.includes(t.tool_name))
    : [];

  const handleCreateToolset = async () => {
    const id = `toolset_custom_${Date.now()}`;
    await createToolset({
      toolset_id: id,
      name: 'New Toolset',
      description: 'Custom toolset',
      tool_names: [],
      is_default: false,
    });
    setSelectedToolset(id);
  };

  const handleToggleTool = async (toolName: string) => {
    if (!selectedToolsetData) return;
    const newToolNames = selectedToolsetData.tool_names.includes(toolName)
      ? selectedToolsetData.tool_names.filter(n => n !== toolName)
      : [...selectedToolsetData.tool_names, toolName];

    await updateToolset({
      id: selectedToolsetData._id as any,
      tool_names: newToolNames,
    });
  };

  return (
    <div className="grid grid-cols-4 gap-6">
      {/* Toolset List */}
      <div className="col-span-1">
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Toolsets
            </h3>
            <button
              onClick={handleCreateToolset}
              className="px-2 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700"
            >
              + New
            </button>
          </div>
          <div className="space-y-1">
            {toolsets.length === 0 && (
              <p className="text-xs text-zinc-500 text-center py-4">
                No toolsets. Seed tools first.
              </p>
            )}
            {toolsets.map(ts => (
              <button
                key={ts._id}
                onClick={() => setSelectedToolset(ts.toolset_id)}
                className={`w-full text-left px-3 py-2 rounded text-sm ${
                  selectedToolset === ts.toolset_id
                    ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                    : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>{ts.name}</span>
                  {ts.is_default && (
                    <span className="px-1.5 py-0.5 text-[10px] bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded">
                      Default
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  {ts.tool_names.length} tools
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Toolset Detail */}
      <div className="col-span-3 space-y-4">
        {!selectedToolsetData && (
          <div className="bg-zinc-50 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-8 text-center">
            <p className="text-zinc-500 dark:text-zinc-400">
              Select a toolset from the list to view and edit
            </p>
          </div>
        )}

        {selectedToolsetData && (
          <>
            {/* Header */}
            <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    {selectedToolsetData.name}
                  </h2>
                  <p className="text-xs text-zinc-500 font-mono">{selectedToolsetData.toolset_id}</p>
                  {selectedToolsetData.description && (
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                      {selectedToolsetData.description}
                    </p>
                  )}
                </div>
                {selectedToolsetData.is_default && (
                  <span className="px-2 py-1 text-xs bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded">
                    Default Toolset
                  </span>
                )}
              </div>
            </div>

            {/* Tools in Toolset */}
            <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                Tools in Toolset ({toolsetTools.length})
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {tools.map(tool => {
                  const isIncluded = selectedToolsetData.tool_names.includes(tool.tool_name);
                  return (
                    <button
                      key={tool._id}
                      onClick={() => handleToggleTool(tool.tool_name)}
                      className={`p-2 rounded border text-left text-sm ${
                        isIncluded
                          ? 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20'
                          : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 opacity-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs">{tool.tool_name}</span>
                        <span className={`w-4 h-4 rounded ${isIncluded ? 'bg-blue-600' : 'bg-zinc-300'}`}>
                          {isIncluded && (
                            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-500 mt-0.5">{tool.title}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
