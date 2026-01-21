'use client';

import { useState } from 'react';

interface ToolInjectionInfoProps {
  toolsetId?: string;
  toolsetName?: string;
  toolNames?: string[];
  tokenEstimate?: number;
  promptText?: string;
}

export function ToolInjectionInfo({
  toolsetId,
  toolsetName,
  toolNames,
  tokenEstimate,
  promptText,
}: ToolInjectionInfoProps) {
  const [showToolsList, setShowToolsList] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);

  if (!toolsetId && !toolNames?.length) {
    return null;
  }

  const filteredTools = toolNames?.filter(name =>
    name.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const handleCopyPrompt = async () => {
    if (promptText) {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Group tools by prefix
  const groupedTools = filteredTools.reduce((acc, tool) => {
    const prefix = tool.split('.')[1] || 'other';
    if (!acc[prefix]) acc[prefix] = [];
    acc[prefix].push(tool);
    return acc;
  }, {} as Record<string, string[]>);

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <h3 className="text-sm font-semibold text-zinc-100">Injected Tools</h3>
        </div>
        <div className="flex items-center gap-3 text-xs text-zinc-400">
          {toolsetName && (
            <span className="px-2 py-0.5 bg-purple-900/30 text-purple-300 rounded">
              {toolsetName}
            </span>
          )}
          {toolNames && (
            <span>{toolNames.length} tools</span>
          )}
          {tokenEstimate && (
            <span>~{tokenEstimate} tokens</span>
          )}
        </div>
      </div>

      {/* Quick summary */}
      {toolsetId && (
        <p className="text-xs text-zinc-500 mb-3">
          Toolset ID: <code className="text-zinc-400">{toolsetId}</code>
        </p>
      )}

      {/* Expandable sections */}
      <div className="space-y-2">
        {/* Tools List */}
        {toolNames && toolNames.length > 0 && (
          <div className="border border-zinc-800 rounded">
            <button
              onClick={() => setShowToolsList(!showToolsList)}
              className="w-full flex items-center justify-between px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800/50"
            >
              <span>View tools list ({toolNames.length})</span>
              <svg
                className={`w-3 h-3 transition-transform ${showToolsList ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {showToolsList && (
              <div className="px-3 py-2 border-t border-zinc-800 bg-zinc-900/50">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tools..."
                  className="w-full px-2 py-1 mb-2 text-xs bg-zinc-800 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:border-zinc-500"
                />
                <div className="max-h-48 overflow-y-auto space-y-2">
                  {Object.entries(groupedTools).map(([prefix, tools]) => (
                    <div key={prefix}>
                      <div className="text-[10px] font-medium text-zinc-500 uppercase mb-1">{prefix}</div>
                      <div className="flex flex-wrap gap-1">
                        {tools.map((tool) => (
                          <span
                            key={tool}
                            className="px-1.5 py-0.5 text-[10px] bg-zinc-800 text-zinc-300 rounded"
                          >
                            {tool}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Prompt Text */}
        {promptText && (
          <div className="border border-zinc-800 rounded">
            <button
              onClick={() => setShowPrompt(!showPrompt)}
              className="w-full flex items-center justify-between px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800/50"
            >
              <span>View injected tool prompt</span>
              <svg
                className={`w-3 h-3 transition-transform ${showPrompt ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {showPrompt && (
              <div className="border-t border-zinc-800 bg-zinc-900/50">
                <div className="flex items-center justify-between px-3 py-1.5 border-b border-zinc-800">
                  <span className="text-[10px] text-zinc-500">Tool injection prompt</span>
                  <button
                    onClick={handleCopyPrompt}
                    className="px-2 py-0.5 text-[10px] bg-zinc-800 text-zinc-300 rounded hover:bg-zinc-700"
                  >
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <pre className="p-3 text-xs text-zinc-300 max-h-64 overflow-auto whitespace-pre-wrap break-words">
                  {promptText}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
