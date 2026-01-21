'use client';

import { useState } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';

interface PromptVersion {
  _id: string;
  version: number;
  versionLabel: string;
  isActive: boolean;
  systemPrompt: string;
  createdAt: string;
  createdBy?: string;
  description?: string;
  stats?: {
    runsCount: number;
    avgScore: number;
    lastUsed: string;
  };
}

const AGENT_NAMES = [
  'context-drafter',
  'interpreter',
  'critic',
  'gap-detector',
  'user-prompter',
  'planner',
  'verifier',
];

const AGENT_LABELS: Record<string, string> = {
  'context-drafter': 'Context Drafter',
  'interpreter': 'Interpreter',
  'critic': 'Critic',
  'gap-detector': 'Gap Detector',
  'user-prompter': 'User Prompter',
  'planner': 'Planner',
  'verifier': 'Verifier',
};

export function PromptVersionManager() {
  const [selectedAgent, setSelectedAgent] = useState<string>(AGENT_NAMES[0]);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showVersions, setShowVersions] = useState(false);

  // Queries
  const agents = useQuery(api.agentPrompts.listAllAgents, {});
  const versions = useQuery(
    api.agentPrompts.getVersionHistory,
    selectedAgent ? { agentName: selectedAgent } : 'skip'
  );
  const activePrompt = useQuery(
    api.agentPrompts.getActivePrompt,
    selectedAgent ? { agentName: selectedAgent } : 'skip'
  );

  // Mutations
  const createVersion = useMutation(api.agentPrompts.createVersion);
  const setActiveVersion = useMutation(api.agentPrompts.setActiveVersion);
  const deleteVersion = useMutation(api.agentPrompts.deleteVersion);

  const handleCreateVersion = async (activateImmediately: boolean = false) => {
    if (!selectedAgent || !editContent.trim()) return;

    setIsLoading(true);
    setError(null);

    try {
      await createVersion({
        agentName: selectedAgent,
        systemPrompt: editContent,
        description: editDescription || undefined,
        activateImmediately,
      });

      setIsEditing(false);
      setEditContent('');
      setEditDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create version');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSetActive = async (version: number) => {
    if (!selectedAgent) return;

    setIsLoading(true);
    setError(null);

    try {
      await setActiveVersion({
        agentName: selectedAgent,
        version,
      });
      setShowVersions(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set active version');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (version: number) => {
    if (!selectedAgent) return;
    if (!confirm(`Delete version ${version}? This cannot be undone.`)) return;

    setIsLoading(true);
    setError(null);

    try {
      await deleteVersion({
        agentName: selectedAgent,
        version,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete version');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartEdit = () => {
    setEditContent(activePrompt?.systemPrompt || '');
    setEditDescription('');
    setIsEditing(true);
    setShowVersions(false);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditContent('');
    setEditDescription('');
  };

  const handleSelectAgent = (agent: string) => {
    setSelectedAgent(agent);
    setIsEditing(false);
    setShowVersions(false);
    setError(null);
  };

  const getAgentInfo = (agentName: string) => {
    return agents?.find((a) => a.agentName === agentName);
  };

  return (
    <div className="flex h-[calc(100vh-12rem)] bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      {/* Sidebar */}
      <div className="w-56 border-r border-zinc-200 dark:border-zinc-800 flex flex-col">
        <div className="p-3 border-b border-zinc-200 dark:border-zinc-800">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
            Agents
          </span>
        </div>
        <div className="flex-1 overflow-y-auto">
          {AGENT_NAMES.map((name) => {
            const info = getAgentInfo(name);
            const isSelected = selectedAgent === name;
            return (
              <button
                key={name}
                onClick={() => handleSelectAgent(name)}
                className={`w-full px-3 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'bg-zinc-100 dark:bg-zinc-800 border-l-2 border-blue-500'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50 border-l-2 border-transparent'
                }`}
              >
                <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {AGENT_LABELS[name]}
                </div>
                <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {info ? `v${info.activeVersion}` : 'No versions'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {AGENT_LABELS[selectedAgent]}
            </h2>
            {activePrompt && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {activePrompt.versionLabel}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!isEditing && (
              <>
                <button
                  onClick={() => setShowVersions(!showVersions)}
                  className="px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                >
                  {showVersions ? 'Hide History' : 'History'}
                </button>
                <button
                  onClick={handleStartEdit}
                  className="px-3 py-1.5 text-xs bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
                >
                  New Version
                </button>
              </>
            )}
            {isEditing && (
              <>
                <button
                  onClick={handleCancelEdit}
                  className="px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleCreateVersion(false)}
                  disabled={isLoading || !editContent.trim()}
                  className="px-3 py-1.5 text-xs bg-zinc-200 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 rounded hover:bg-zinc-300 dark:hover:bg-zinc-600 disabled:opacity-50 transition-colors"
                >
                  Save Draft
                </button>
                <button
                  onClick={() => handleCreateVersion(true)}
                  disabled={isLoading || !editContent.trim()}
                  className="px-3 py-1.5 text-xs bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors"
                >
                  {isLoading ? 'Saving...' : 'Save & Activate'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mx-4 mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-hidden flex">
          {/* Main Panel */}
          <div className="flex-1 flex flex-col min-w-0">
            {isEditing ? (
              /* Edit Mode */
              <div className="flex-1 flex flex-col p-4 gap-3">
                <input
                  type="text"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Version description (optional)"
                  className="w-full text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded px-3 py-2 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:focus:ring-zinc-500"
                />
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="flex-1 w-full text-xs font-mono bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded px-3 py-3 resize-none focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:focus:ring-zinc-500 text-zinc-900 dark:text-zinc-100"
                  placeholder="Enter the system prompt..."
                />
              </div>
            ) : activePrompt ? (
              /* View Mode */
              <div className="flex-1 overflow-auto p-4">
                <pre className="text-xs font-mono text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                  {activePrompt.systemPrompt}
                </pre>
              </div>
            ) : (
              /* No Prompt */
              <div className="flex-1 flex items-center justify-center text-sm text-zinc-400">
                No prompt versions yet
              </div>
            )}
          </div>

          {/* Version History Panel */}
          {showVersions && versions && versions.length > 0 && (
            <div className="w-64 border-l border-zinc-200 dark:border-zinc-800 flex flex-col">
              <div className="p-3 border-b border-zinc-200 dark:border-zinc-800">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Version History
                </span>
              </div>
              <div className="flex-1 overflow-y-auto">
                {versions.map((version) => (
                  <div
                    key={version._id}
                    className={`p-3 border-b border-zinc-100 dark:border-zinc-800 ${
                      version.isActive ? 'bg-zinc-50 dark:bg-zinc-800/50' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {version.versionLabel}
                      </span>
                      {version.isActive && (
                        <span className="text-[9px] px-1.5 py-0.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded">
                          Active
                        </span>
                      )}
                    </div>
                    {version.description && (
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mb-2 line-clamp-2">
                        {version.description}
                      </p>
                    )}
                    <div className="text-[10px] text-zinc-400 dark:text-zinc-500 mb-2">
                      {new Date(version.createdAt).toLocaleDateString()}
                    </div>
                    {!version.isActive && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleSetActive(version.version)}
                          disabled={isLoading}
                          className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
                        >
                          Activate
                        </button>
                        <button
                          onClick={() => handleDelete(version.version)}
                          disabled={isLoading}
                          className="text-[10px] text-red-500 dark:text-red-400 hover:underline disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
