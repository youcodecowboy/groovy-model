'use client';

import { useState } from 'react';

interface ResolvedRef {
  draft_index: number;
  slot_name: string;
  original_ref: unknown;
  status: 'resolved' | 'ambiguous' | 'missing' | 'unchanged';
  resolved_id?: string;
  resolved_entity?: Record<string, unknown>;
  candidates?: Array<{
    id: string;
    name: string;
    score: number;
    why: string;
  }>;
  tool_calls_made: Array<{
    tool_name: string;
    args: Record<string, unknown>;
    result_count?: number;
    duration_ms?: number;
  }>;
  confidence: number;
  blocking_question?: {
    question_id: string;
    question: string;
    candidates: Array<unknown>;
  };
  rule_used?: string;
  ranking_trace?: Array<{
    candidate_id: string;
    scores: Record<string, number>;
    total_score: number;
  }>;
}

interface ResolverOutput {
  resolved_refs: ResolvedRef[];
  updated_drafts: unknown[];
  rules_matched: string[];
  total_tool_calls: number;
  total_duration_ms: number;
  all_resolved: boolean;
  blocking_questions: Array<{
    question_id: string;
    question: string;
    candidates: unknown[];
    slot_name: string;
    draft_index: number;
  }>;
}

interface ResolverStageViewerProps {
  resolverOutput: ResolverOutput;
  compact?: boolean;
}

export function ResolverStageViewer({ resolverOutput, compact = false }: ResolverStageViewerProps) {
  const [expandedRef, setExpandedRef] = useState<number | null>(null);
  const [showToolCalls, setShowToolCalls] = useState(false);
  const [showRankingTrace, setShowRankingTrace] = useState(false);

  const statusColors = {
    resolved: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300',
    ambiguous: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300',
    missing: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300',
    unchanged: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500',
  };

  if (compact) {
    return (
      <div className="p-3 bg-zinc-50 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Resolver Stage
          </span>
          <span
            className={`px-2 py-0.5 text-xs rounded ${
              resolverOutput.all_resolved
                ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                : 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300'
            }`}
          >
            {resolverOutput.all_resolved ? 'All Resolved' : 'Needs Input'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2 text-xs text-zinc-500">
          <span>{resolverOutput.resolved_refs.length} refs</span>
          <span>|</span>
          <span>{resolverOutput.total_tool_calls} tool calls</span>
          <span>|</span>
          <span>{resolverOutput.total_duration_ms}ms</span>
          {resolverOutput.blocking_questions.length > 0 && (
            <>
              <span>|</span>
              <span className="text-yellow-600">
                {resolverOutput.blocking_questions.length} questions
              </span>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
      {/* Header */}
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Resolver Stage Output
          </h3>
          <span
            className={`px-2 py-1 text-xs rounded ${
              resolverOutput.all_resolved
                ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                : 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300'
            }`}
          >
            {resolverOutput.all_resolved ? 'All Resolved' : 'Needs Input'}
          </span>
        </div>

        {/* Stats */}
        <div className="flex gap-6 mt-3 text-sm">
          <div>
            <span className="text-zinc-500">References:</span>
            <span className="ml-2 font-medium text-zinc-700 dark:text-zinc-300">
              {resolverOutput.resolved_refs.length}
            </span>
          </div>
          <div>
            <span className="text-zinc-500">Tool Calls:</span>
            <span className="ml-2 font-medium text-zinc-700 dark:text-zinc-300">
              {resolverOutput.total_tool_calls}
            </span>
          </div>
          <div>
            <span className="text-zinc-500">Duration:</span>
            <span className="ml-2 font-medium text-zinc-700 dark:text-zinc-300">
              {resolverOutput.total_duration_ms}ms
            </span>
          </div>
        </div>

        {/* Rules Matched */}
        {resolverOutput.rules_matched.length > 0 && (
          <div className="mt-3">
            <span className="text-xs text-zinc-500">Rules matched:</span>
            <div className="flex flex-wrap gap-1 mt-1">
              {resolverOutput.rules_matched.map((rule) => (
                <span
                  key={rule}
                  className="text-xs px-2 py-0.5 bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 rounded font-mono"
                >
                  {rule}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Blocking Questions */}
      {resolverOutput.blocking_questions.length > 0 && (
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 bg-yellow-50 dark:bg-yellow-900/10">
          <h4 className="text-xs font-semibold text-yellow-800 dark:text-yellow-200 uppercase mb-2">
            Blocking Questions ({resolverOutput.blocking_questions.length})
          </h4>
          <div className="space-y-2">
            {resolverOutput.blocking_questions.map((q, i) => (
              <div
                key={i}
                className="p-3 bg-white dark:bg-zinc-800 rounded border border-yellow-200 dark:border-yellow-800"
              >
                <p className="text-sm text-zinc-700 dark:text-zinc-300">{q.question}</p>
                <div className="mt-2 flex items-center gap-2 text-xs text-yellow-600">
                  <span>Slot: <code>{q.slot_name}</code></span>
                  <span>|</span>
                  <span>Draft: #{q.draft_index}</span>
                </div>
                {q.candidates.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {(q.candidates as Array<{ id: string; name: string; score: number }>).slice(0, 3).map((c) => (
                      <div
                        key={c.id}
                        className="text-xs flex items-center justify-between p-1 bg-yellow-50 dark:bg-yellow-900/20 rounded"
                      >
                        <span>{c.name}</span>
                        <span className="text-yellow-600">{(c.score * 100).toFixed(0)}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Resolved Refs Table */}
      <div className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase">
            Resolved References
          </h4>
          <div className="flex gap-2">
            <button
              onClick={() => setShowToolCalls(!showToolCalls)}
              className={`text-xs px-2 py-1 rounded ${
                showToolCalls
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
              }`}
            >
              Tool Calls
            </button>
            <button
              onClick={() => setShowRankingTrace(!showRankingTrace)}
              className={`text-xs px-2 py-1 rounded ${
                showRankingTrace
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
              }`}
            >
              Ranking Trace
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {resolverOutput.resolved_refs.map((ref, i) => (
            <div
              key={i}
              className="border border-zinc-200 dark:border-zinc-700 rounded-lg overflow-hidden"
            >
              {/* Ref Header */}
              <button
                onClick={() => setExpandedRef(expandedRef === i ? null : i)}
                className="w-full p-3 flex items-center justify-between hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-0.5 text-xs rounded ${statusColors[ref.status]}`}>
                    {ref.status}
                  </span>
                  <code className="text-sm text-zinc-700 dark:text-zinc-300">
                    {ref.slot_name}
                  </code>
                  {ref.resolved_id && (
                    <span className="text-sm text-green-600">→ {ref.resolved_id}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-500">
                    {(ref.confidence * 100).toFixed(0)}%
                  </span>
                  {ref.rule_used && (
                    <span className="text-xs px-1.5 py-0.5 bg-purple-100 dark:bg-purple-900/30 text-purple-700 rounded">
                      {ref.rule_used}
                    </span>
                  )}
                  <span className="text-zinc-400">{expandedRef === i ? '−' : '+'}</span>
                </div>
              </button>

              {/* Expanded Detail */}
              {expandedRef === i && (
                <div className="px-3 pb-3 space-y-3 border-t border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50">
                  {/* Original Ref */}
                  <div className="pt-3">
                    <label className="text-xs text-zinc-500 uppercase">Original Reference</label>
                    <pre className="mt-1 p-2 text-xs bg-zinc-100 dark:bg-zinc-900 rounded overflow-auto">
                      {JSON.stringify(ref.original_ref, null, 2)}
                    </pre>
                  </div>

                  {/* Candidates */}
                  {ref.candidates && ref.candidates.length > 0 && (
                    <div>
                      <label className="text-xs text-zinc-500 uppercase">
                        Candidates ({ref.candidates.length})
                      </label>
                      <div className="mt-1 space-y-1">
                        {ref.candidates.map((c, ci) => (
                          <div
                            key={ci}
                            className={`p-2 text-xs rounded flex items-center justify-between ${
                              ref.resolved_id === c.id
                                ? 'bg-green-100 dark:bg-green-900/20 border border-green-300'
                                : 'bg-zinc-100 dark:bg-zinc-800'
                            }`}
                          >
                            <div>
                              <span className="font-medium">{c.name}</span>
                              <span className="text-zinc-500 ml-2">({c.id})</span>
                              <span className="text-zinc-400 ml-2">- {c.why}</span>
                            </div>
                            <span
                              className={`font-mono ${
                                c.score >= 0.85
                                  ? 'text-green-600'
                                  : c.score >= 0.55
                                  ? 'text-yellow-600'
                                  : 'text-red-600'
                              }`}
                            >
                              {(c.score * 100).toFixed(0)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Tool Calls */}
                  {showToolCalls && ref.tool_calls_made.length > 0 && (
                    <div>
                      <label className="text-xs text-zinc-500 uppercase">
                        Tool Calls ({ref.tool_calls_made.length})
                      </label>
                      <div className="mt-1 space-y-1">
                        {ref.tool_calls_made.map((tc, tci) => (
                          <div
                            key={tci}
                            className="p-2 text-xs bg-blue-50 dark:bg-blue-900/20 rounded"
                          >
                            <div className="flex items-center justify-between">
                              <code className="text-blue-700 dark:text-blue-300">
                                {tc.tool_name}
                              </code>
                              <div className="flex items-center gap-2 text-zinc-500">
                                {tc.result_count !== undefined && (
                                  <span>{tc.result_count} results</span>
                                )}
                                {tc.duration_ms !== undefined && (
                                  <span>{tc.duration_ms}ms</span>
                                )}
                              </div>
                            </div>
                            <pre className="mt-1 text-[10px] text-zinc-500 overflow-auto">
                              {JSON.stringify(tc.args, null, 2)}
                            </pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Ranking Trace */}
                  {showRankingTrace && ref.ranking_trace && ref.ranking_trace.length > 0 && (
                    <div>
                      <label className="text-xs text-zinc-500 uppercase">Ranking Trace</label>
                      <div className="mt-1 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-zinc-500">
                              <th className="p-1">Candidate</th>
                              <th className="p-1 text-right">Recency</th>
                              <th className="p-1 text-right">Usage</th>
                              <th className="p-1 text-right">Tags</th>
                              <th className="p-1 text-right">Name</th>
                              <th className="p-1 text-right">Context</th>
                              <th className="p-1 text-right font-bold">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {ref.ranking_trace.map((rt, rti) => (
                              <tr
                                key={rti}
                                className={
                                  ref.resolved_id === rt.candidate_id
                                    ? 'bg-green-50 dark:bg-green-900/20'
                                    : ''
                                }
                              >
                                <td className="p-1 font-mono">{rt.candidate_id}</td>
                                <td className="p-1 text-right">
                                  {(rt.scores.recency * 100).toFixed(0)}
                                </td>
                                <td className="p-1 text-right">
                                  {(rt.scores.usage * 100).toFixed(0)}
                                </td>
                                <td className="p-1 text-right">
                                  {(rt.scores.tagMatch * 100).toFixed(0)}
                                </td>
                                <td className="p-1 text-right">
                                  {(rt.scores.nameMatch * 100).toFixed(0)}
                                </td>
                                <td className="p-1 text-right">
                                  {(rt.scores.contextMatch * 100).toFixed(0)}
                                </td>
                                <td className="p-1 text-right font-bold">
                                  {(rt.total_score * 100).toFixed(0)}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Blocking Question */}
                  {ref.blocking_question && (
                    <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded border border-yellow-200 dark:border-yellow-800">
                      <label className="text-xs text-yellow-700 uppercase font-semibold">
                        Blocking Question
                      </label>
                      <p className="text-sm text-yellow-800 dark:text-yellow-200 mt-1">
                        {ref.blocking_question.question}
                      </p>
                    </div>
                  )}

                  {/* Resolved Entity */}
                  {ref.resolved_entity && (
                    <div>
                      <label className="text-xs text-zinc-500 uppercase">Resolved Entity</label>
                      <pre className="mt-1 p-2 text-xs bg-green-50 dark:bg-green-900/20 rounded overflow-auto max-h-32">
                        {JSON.stringify(ref.resolved_entity, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Summary component for run inspector
export function ResolverStageSummary({ resolverOutput }: { resolverOutput: ResolverOutput }) {
  const resolvedCount = resolverOutput.resolved_refs.filter((r) => r.status === 'resolved').length;
  const ambiguousCount = resolverOutput.resolved_refs.filter((r) => r.status === 'ambiguous').length;
  const missingCount = resolverOutput.resolved_refs.filter((r) => r.status === 'missing').length;

  return (
    <div className="flex items-center gap-3 text-xs">
      <span
        className={`px-2 py-1 rounded ${
          resolverOutput.all_resolved
            ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
            : 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300'
        }`}
      >
        {resolverOutput.all_resolved ? 'Resolved' : 'Needs Input'}
      </span>
      <div className="flex items-center gap-2 text-zinc-500">
        {resolvedCount > 0 && (
          <span className="text-green-600">{resolvedCount} resolved</span>
        )}
        {ambiguousCount > 0 && (
          <span className="text-yellow-600">{ambiguousCount} ambiguous</span>
        )}
        {missingCount > 0 && (
          <span className="text-red-600">{missingCount} missing</span>
        )}
        <span>|</span>
        <span>{resolverOutput.total_tool_calls} calls</span>
        <span>{resolverOutput.total_duration_ms}ms</span>
      </div>
    </div>
  );
}
