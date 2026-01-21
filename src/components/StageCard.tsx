'use client';

import { useState, useMemo } from 'react';

export type StageStatus = 'pending' | 'running' | 'passed' | 'passed_with_gaps' | 'failed' | 'skipped' | 'needs_input' | 'needs_approval';

export interface StageMetrics {
  durationMs?: number;
  tokenCount?: number;
  modelId?: string;
  decisionReason?: string;
}

export interface StageCardProps {
  name: string;
  icon: string;
  stage: string;
  inputContract: string;
  outputContract: string;
  status: StageStatus;
  metrics?: StageMetrics;
  input?: unknown;
  output?: unknown;
}

// Extract reasoning from output if present
function extractReasoning(output: unknown): string | null {
  if (!output || typeof output !== 'object') return null;
  const obj = output as Record<string, unknown>;

  // Check common reasoning fields
  if (typeof obj.reasoning === 'string') return obj.reasoning;
  if (typeof obj.decision_reason === 'string') return obj.decision_reason;
  if (typeof obj.summary === 'string') return obj.summary;

  return null;
}

// Extract tool calls from output if present
function extractToolCalls(output: unknown): Array<{ id: string; tool: string; args?: Record<string, unknown>; description?: string }> | null {
  if (!output || typeof output !== 'object') return null;
  const obj = output as Record<string, unknown>;

  if (Array.isArray(obj.tool_calls) && obj.tool_calls.length > 0) {
    return obj.tool_calls;
  }

  return null;
}

const STATUS_STYLES: Record<StageStatus, { bg: string; text: string; icon: string }> = {
  pending: { bg: 'bg-zinc-100 dark:bg-zinc-800', text: 'text-zinc-500', icon: 'o' },
  running: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-600', icon: '...' },
  passed: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-600', icon: 'v' },
  passed_with_gaps: { bg: 'bg-yellow-100 dark:bg-yellow-900/30', text: 'text-yellow-600', icon: '~' },
  failed: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-600', icon: 'x' },
  skipped: { bg: 'bg-zinc-100 dark:bg-zinc-800', text: 'text-zinc-400', icon: '-' },
  needs_input: { bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-600', icon: '?' },
  needs_approval: { bg: 'bg-purple-100 dark:bg-purple-900/30', text: 'text-purple-600', icon: '!' },
};

export function StageCard({ name, icon, inputContract, outputContract, status, metrics, input, output }: StageCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'reasoning' | 'input' | 'output' | 'tools'>('reasoning');
  const statusStyle = STATUS_STYLES[status];

  const formatDuration = (ms?: number) => ms ? (ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`) : '--';
  const formatTokens = (count?: number) => count ? (count < 1000 ? count.toString() : `${(count / 1000).toFixed(1)}k`) : '--';

  // Extract reasoning and tool calls
  const reasoning = useMemo(() => extractReasoning(output) || metrics?.decisionReason, [output, metrics?.decisionReason]);
  const toolCalls = useMemo(() => extractToolCalls(output), [output]);

  // Show tools tab only if there are tool calls
  const showToolsTab = toolCalls && toolCalls.length > 0;
  const hasReasoning = !!reasoning;

  return (
    <div className={`border rounded-lg overflow-hidden ${statusStyle.bg} border-zinc-200 dark:border-zinc-700`}>
      <div className="flex items-center justify-between p-3 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5" onClick={() => setExpanded(!expanded)}>
        <div className="flex items-center gap-3">
          <span className="text-lg">{icon}</span>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">{name}</span>
              <span className={`text-xs px-1.5 py-0.5 rounded ${statusStyle.bg} ${statusStyle.text}`}>
                {statusStyle.icon} {status}
              </span>
              {showToolsTab && (
                <span className="text-xs px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/30 text-purple-600">
                  {toolCalls.length} tool{toolCalls.length > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <div className="text-xs text-zinc-500">{inputContract} → {outputContract}</div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 text-xs text-zinc-500">
            <span>{formatDuration(metrics?.durationMs)}</span>
            <span>{formatTokens(metrics?.tokenCount)} tok</span>
          </div>
          <span className="text-zinc-400">{expanded ? 'v' : '>'}</span>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900">
          <div className="flex border-b border-zinc-200 dark:border-zinc-700">
            {hasReasoning && (
              <button onClick={() => setActiveTab('reasoning')} className={`flex-1 px-3 py-2 text-xs font-medium ${activeTab === 'reasoning' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-zinc-500'}`}>Reasoning</button>
            )}
            {showToolsTab && (
              <button onClick={() => setActiveTab('tools')} className={`flex-1 px-3 py-2 text-xs font-medium ${activeTab === 'tools' ? 'text-purple-600 border-b-2 border-purple-600' : 'text-zinc-500'}`}>Tools</button>
            )}
            <button onClick={() => setActiveTab('input')} className={`flex-1 px-3 py-2 text-xs font-medium ${activeTab === 'input' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-zinc-500'}`}>Input</button>
            <button onClick={() => setActiveTab('output')} className={`flex-1 px-3 py-2 text-xs font-medium ${activeTab === 'output' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-zinc-500'}`}>Output</button>
          </div>

          {activeTab === 'reasoning' && hasReasoning && (
            <div className="p-4 text-sm text-zinc-700 dark:text-zinc-300 bg-blue-50 dark:bg-blue-900/20">
              <div className="font-medium text-xs text-blue-600 dark:text-blue-400 mb-2">Stage Reasoning</div>
              <p className="whitespace-pre-wrap">{reasoning}</p>
            </div>
          )}

          {activeTab === 'tools' && showToolsTab && (
            <div className="p-4 space-y-3">
              <div className="font-medium text-xs text-purple-600 dark:text-purple-400 mb-2">Tool Calls ({toolCalls.length})</div>
              {toolCalls.map((tc, idx) => (
                <div key={tc.id || idx} className="p-3 bg-purple-50 dark:bg-purple-900/20 rounded border border-purple-200 dark:border-purple-800">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-sm font-bold text-purple-700 dark:text-purple-300">{tc.tool}</span>
                    <span className="text-xs text-zinc-500">#{tc.id}</span>
                  </div>
                  {tc.description && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mb-2">{tc.description}</p>
                  )}
                  {tc.args && Object.keys(tc.args).length > 0 && (
                    <div className="mt-2 p-2 bg-zinc-100 dark:bg-zinc-800 rounded">
                      <div className="text-[10px] text-zinc-500 mb-1">Arguments:</div>
                      <pre className="text-xs font-mono text-zinc-700 dark:text-zinc-300 overflow-x-auto">
                        {JSON.stringify(tc.args, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {activeTab === 'input' && (
            <pre className="p-3 text-xs font-mono overflow-auto max-h-80 text-zinc-800 dark:text-zinc-200 bg-zinc-50 dark:bg-zinc-800/50">
              {input ? JSON.stringify(input, null, 2) : '(no input)'}
            </pre>
          )}

          {activeTab === 'output' && (
            <pre className="p-3 text-xs font-mono overflow-auto max-h-80 text-zinc-800 dark:text-zinc-200 bg-zinc-50 dark:bg-zinc-800/50">
              {output ? JSON.stringify(output, null, 2) : '(no output)'}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
