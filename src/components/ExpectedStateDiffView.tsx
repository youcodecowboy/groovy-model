'use client';

import { useState } from 'react';
import type { ExpectedStateDiff, StateDiffOperation } from '@/lib/stateDiff';

interface ExpectedStateDiffViewProps {
  diff: ExpectedStateDiff | null | undefined;
  showDetails?: boolean;
}

/**
 * Component to display ExpectedStateDiff in the run inspector
 */
export function ExpectedStateDiffView({ diff, showDetails = true }: ExpectedStateDiffViewProps) {
  const [showRawJson, setShowRawJson] = useState(false);
  const [expandedOps, setExpandedOps] = useState<Set<string>>(new Set());

  if (!diff) {
    return (
      <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
        <div className="flex items-center gap-2 mb-2">
          <h3 className="text-sm font-semibold text-zinc-100">Expected State Diff</h3>
          <span className="px-2 py-0.5 text-xs bg-zinc-700 text-zinc-400 rounded">Not Generated</span>
        </div>
        <p className="text-xs text-zinc-500">
          No ExpectedStateDiff was generated for this run.
        </p>
      </div>
    );
  }

  const toggleOp = (opId: string) => {
    setExpandedOps(prev => {
      const next = new Set(prev);
      if (next.has(opId)) {
        next.delete(opId);
      } else {
        next.add(opId);
      }
      return next;
    });
  };

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-zinc-100">Expected State Diff</h3>
          <span className="px-2 py-0.5 text-xs bg-purple-900 text-purple-300 rounded">
            v{diff.version}
          </span>
          <span className={`px-2 py-0.5 text-xs rounded ${
            diff.needs_approval
              ? 'bg-yellow-900 text-yellow-300'
              : 'bg-green-900 text-green-300'
          }`}>
            {diff.needs_approval ? 'Needs Approval' : 'Auto-Execute'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-400">
            Confidence: {Math.round(diff.confidence * 100)}%
          </span>
          <button
            onClick={() => setShowRawJson(!showRawJson)}
            className="px-2 py-1 text-xs bg-zinc-800 text-zinc-300 rounded hover:bg-zinc-700"
          >
            {showRawJson ? 'View Structured' : 'View JSON'}
          </button>
        </div>
      </div>

      {/* Summary */}
      <p className="text-sm text-zinc-400 mb-4">{diff.summary}</p>

      {showRawJson ? (
        /* Raw JSON View */
        <div className="bg-zinc-800 rounded p-3 max-h-96 overflow-auto">
          <pre className="text-xs text-zinc-300 font-mono whitespace-pre-wrap">
            {JSON.stringify(diff, null, 2)}
          </pre>
        </div>
      ) : (
        /* Structured View */
        <div className="space-y-4">
          {/* Operations */}
          <div>
            <h4 className="text-xs font-semibold text-zinc-300 mb-2 uppercase tracking-wider">
              Operations ({diff.operations.length})
            </h4>
            <div className="space-y-2">
              {diff.operations.map((op) => (
                <OperationCard
                  key={op.operation_id}
                  operation={op}
                  isExpanded={expandedOps.has(op.operation_id)}
                  onToggle={() => toggleOp(op.operation_id)}
                />
              ))}
            </div>
          </div>

          {/* Assumptions */}
          {diff.assumptions.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-zinc-300 mb-2 uppercase tracking-wider">
                Assumptions ({diff.assumptions.length})
              </h4>
              <div className="space-y-1">
                {diff.assumptions.map((assumption) => (
                  <div
                    key={assumption.assumption_id}
                    className="p-2 bg-zinc-800/50 rounded border border-zinc-700 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-300">{assumption.description}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-zinc-500">
                          {Math.round(assumption.confidence * 100)}%
                        </span>
                        <span className={`px-1.5 py-0.5 rounded ${
                          assumption.impact_if_wrong === 'high'
                            ? 'bg-red-900/50 text-red-300'
                            : assumption.impact_if_wrong === 'medium'
                            ? 'bg-yellow-900/50 text-yellow-300'
                            : 'bg-green-900/50 text-green-300'
                        }`}>
                          {assumption.impact_if_wrong} impact
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Open Questions */}
          {diff.open_questions.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-zinc-300 mb-2 uppercase tracking-wider">
                Open Questions ({diff.open_questions.length})
              </h4>
              <div className="space-y-1">
                {diff.open_questions.map((q) => (
                  <div
                    key={q.question_id}
                    className={`p-2 rounded border text-xs ${
                      q.blocking
                        ? 'bg-red-900/20 border-red-800 text-red-300'
                        : 'bg-yellow-900/20 border-yellow-800 text-yellow-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {q.blocking && (
                        <span className="px-1.5 py-0.5 bg-red-900 text-red-200 rounded text-[10px]">
                          BLOCKING
                        </span>
                      )}
                      <span>{q.question}</span>
                    </div>
                    {q.default_answer && (
                      <p className="mt-1 text-zinc-500">
                        Default: {q.default_answer}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OperationCard({
  operation,
  isExpanded,
  onToggle,
}: {
  operation: StateDiffOperation;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const getOpColor = (type: string) => {
    switch (type) {
      case 'create_entity': return 'bg-green-900 text-green-300';
      case 'update_entity': return 'bg-blue-900 text-blue-300';
      case 'delete_entity': return 'bg-red-900 text-red-300';
      case 'link_entities': return 'bg-purple-900 text-purple-300';
      case 'transition_state': return 'bg-yellow-900 text-yellow-300';
      case 'execute_action': return 'bg-orange-900 text-orange-300';
      default: return 'bg-zinc-800 text-zinc-300';
    }
  };

  const getOpSummary = (op: StateDiffOperation) => {
    switch (op.type) {
      case 'create_entity':
        return `Create ${op.entity_type} (${op.temp_ref})`;
      case 'update_entity':
        return `Update ${op.entity_type}`;
      case 'delete_entity':
        return `Delete ${op.entity_type}${op.soft_delete ? ' (soft)' : ''}`;
      case 'link_entities':
        return `Link via ${op.relation_type}`;
      case 'transition_state':
        return `Transition to "${op.to_state}"`;
      case 'execute_action':
        return `Execute "${op.action_type}"`;
      default:
        return op.type;
    }
  };

  return (
    <div className="bg-zinc-800/50 rounded border border-zinc-700">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-2 text-left hover:bg-zinc-800/70"
      >
        <div className="flex items-center gap-2">
          <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${getOpColor(operation.type)}`}>
            {operation.type.replace('_', ' ')}
          </span>
          <span className="text-sm text-zinc-300">{getOpSummary(operation)}</span>
        </div>
        <svg
          className={`w-4 h-4 text-zinc-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isExpanded && (
        <div className="p-2 border-t border-zinc-700">
          <pre className="text-xs text-zinc-400 font-mono whitespace-pre-wrap">
            {JSON.stringify(operation, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
