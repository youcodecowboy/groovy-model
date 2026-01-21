'use client';

import { useState } from 'react';
import type { CompilerOutput, CompiledToolCall, CompileDiagnostic } from '@/lib/compiler';

interface CompilerOutputViewProps {
  output: CompilerOutput | null | undefined;
}

/**
 * Component to display Compiler output in the run inspector
 */
export function CompilerOutputView({ output }: CompilerOutputViewProps) {
  const [showRawJson, setShowRawJson] = useState(false);
  const [expandedCalls, setExpandedCalls] = useState<Set<string>>(new Set());

  if (!output) {
    return (
      <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
        <div className="flex items-center gap-2 mb-2">
          <h3 className="text-sm font-semibold text-zinc-100">Compiler Output</h3>
          <span className="px-2 py-0.5 text-xs bg-zinc-700 text-zinc-400 rounded">Not Generated</span>
        </div>
        <p className="text-xs text-zinc-500">
          No compiler output was generated for this run.
        </p>
      </div>
    );
  }

  const toggleCall = (callId: string) => {
    setExpandedCalls(prev => {
      const next = new Set(prev);
      if (next.has(callId)) {
        next.delete(callId);
      } else {
        next.add(callId);
      }
      return next;
    });
  };

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-zinc-100">Compiler Output</h3>
          <CompileStatusBadge success={output.success} />
          {output.validation && (
            <span className={`px-2 py-0.5 text-xs rounded ${
              output.validation.valid
                ? 'bg-green-900 text-green-300'
                : 'bg-red-900 text-red-300'
            }`}>
              {output.validation.valid ? 'Valid' : 'Invalid'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowRawJson(!showRawJson)}
            className="px-2 py-1 text-xs bg-zinc-800 text-zinc-300 rounded hover:bg-zinc-700"
          >
            {showRawJson ? 'View Structured' : 'View JSON'}
          </button>
        </div>
      </div>

      {/* Summary */}
      <p className="text-sm text-zinc-400 mb-4">{output.summary}</p>

      {/* Coverage Stats */}
      <div className="grid grid-cols-4 gap-4 mb-4">
        <StatCard
          label="Operations"
          value={`${output.coverage.compiled_operations}/${output.coverage.total_operations}`}
          subLabel={`${output.coverage.coverage_percentage.toFixed(0)}% coverage`}
        />
        <StatCard
          label="Tool Calls"
          value={output.tool_calls.length.toString()}
          subLabel="generated"
        />
        <StatCard
          label="Errors"
          value={output.diagnostics.filter(d => d.level === 'error').length.toString()}
          subLabel="found"
          variant={output.diagnostics.filter(d => d.level === 'error').length > 0 ? 'error' : 'default'}
        />
        <StatCard
          label="Warnings"
          value={output.diagnostics.filter(d => d.level === 'warning').length.toString()}
          subLabel="found"
          variant={output.diagnostics.filter(d => d.level === 'warning').length > 0 ? 'warning' : 'default'}
        />
      </div>

      {showRawJson ? (
        /* Raw JSON View */
        <div className="bg-zinc-800 rounded p-3 max-h-96 overflow-auto">
          <pre className="text-xs text-zinc-300 font-mono whitespace-pre-wrap">
            {JSON.stringify(output, null, 2)}
          </pre>
        </div>
      ) : (
        /* Structured View */
        <div className="space-y-4">
          {/* Diagnostics */}
          {output.diagnostics.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-zinc-300 mb-2 uppercase tracking-wider">
                Diagnostics
              </h4>
              <div className="space-y-1">
                {output.diagnostics.map((diag, idx) => (
                  <DiagnosticItem key={idx} diagnostic={diag} />
                ))}
              </div>
            </div>
          )}

          {/* Tool Calls */}
          <div>
            <h4 className="text-xs font-semibold text-zinc-300 mb-2 uppercase tracking-wider">
              Compiled Tool Calls ({output.tool_calls.length})
            </h4>
            <div className="space-y-2">
              {output.tool_calls.map((call) => (
                <ToolCallCard
                  key={call.call_id}
                  call={call}
                  isExpanded={expandedCalls.has(call.call_id)}
                  onToggle={() => toggleCall(call.call_id)}
                  validation={output.validation?.validations.find(v => v.tool_name === call.tool_name)}
                />
              ))}
            </div>
          </div>

          {/* Uncovered Operations */}
          {output.coverage.uncompilable_operations.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-red-400 mb-2 uppercase tracking-wider">
                Uncovered Operations
              </h4>
              <div className="flex flex-wrap gap-1">
                {output.coverage.uncompilable_operations.map((opId) => (
                  <span
                    key={opId}
                    className="px-2 py-0.5 text-xs bg-red-900/30 text-red-400 rounded font-mono"
                  >
                    {opId}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CompileStatusBadge({ success }: { success: boolean }) {
  return (
    <span className={`px-2 py-0.5 text-xs rounded ${
      success
        ? 'bg-green-900 text-green-300'
        : 'bg-red-900 text-red-300'
    }`}>
      {success ? 'Compiled' : 'Failed'}
    </span>
  );
}

function StatCard({
  label,
  value,
  subLabel,
  variant = 'default',
}: {
  label: string;
  value: string;
  subLabel: string;
  variant?: 'default' | 'error' | 'warning';
}) {
  const colors = {
    default: 'bg-zinc-800 border-zinc-700',
    error: 'bg-red-900/20 border-red-800',
    warning: 'bg-yellow-900/20 border-yellow-800',
  };

  return (
    <div className={`p-2 rounded border ${colors[variant]}`}>
      <div className="text-xs text-zinc-500 uppercase">{label}</div>
      <div className={`text-lg font-semibold ${
        variant === 'error' ? 'text-red-300' : variant === 'warning' ? 'text-yellow-300' : 'text-zinc-100'
      }`}>
        {value}
      </div>
      <div className="text-[10px] text-zinc-500">{subLabel}</div>
    </div>
  );
}

function DiagnosticItem({ diagnostic }: { diagnostic: CompileDiagnostic }) {
  const colors = {
    error: 'bg-red-900/30 border-red-800 text-red-300',
    warning: 'bg-yellow-900/30 border-yellow-800 text-yellow-300',
    info: 'bg-blue-900/30 border-blue-800 text-blue-300',
  };

  return (
    <div className={`p-2 rounded border text-xs ${colors[diagnostic.level]}`}>
      <div className="flex items-center gap-2">
        <span className="font-medium uppercase">{diagnostic.level}</span>
        <span className="text-zinc-500 font-mono">[{diagnostic.code}]</span>
        {diagnostic.operation_id && (
          <span className="text-zinc-500 font-mono">{diagnostic.operation_id}</span>
        )}
      </div>
      <p className="mt-1">{diagnostic.message}</p>
    </div>
  );
}

function ToolCallCard({
  call,
  isExpanded,
  onToggle,
  validation,
}: {
  call: CompiledToolCall;
  isExpanded: boolean;
  onToggle: () => void;
  validation?: { valid: boolean };
}) {
  return (
    <div className="bg-zinc-800/50 rounded border border-zinc-700">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-2 text-left hover:bg-zinc-800/70"
      >
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500 font-mono">#{call.sequence}</span>
          <span className="px-1.5 py-0.5 text-[10px] bg-purple-900 text-purple-300 rounded font-mono">
            {call.tool_name}
          </span>
          {call.needs_approval && (
            <span className="px-1.5 py-0.5 text-[10px] bg-yellow-900 text-yellow-300 rounded">
              Needs Approval
            </span>
          )}
          {validation && !validation.valid && (
            <span className="px-1.5 py-0.5 text-[10px] bg-red-900 text-red-300 rounded">
              Invalid
            </span>
          )}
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
        <div className="p-2 border-t border-zinc-700 space-y-2">
          <div>
            <label className="text-[10px] text-zinc-500 uppercase">Parameters</label>
            <pre className="mt-1 p-2 text-xs text-zinc-400 font-mono bg-zinc-900 rounded overflow-x-auto">
              {JSON.stringify(call.parameters, null, 2)}
            </pre>
          </div>

          {call.depends_on.length > 0 && (
            <div>
              <label className="text-[10px] text-zinc-500 uppercase">Depends On</label>
              <div className="mt-1 flex flex-wrap gap-1">
                {call.depends_on.map((depId) => (
                  <span
                    key={depId}
                    className="px-1.5 py-0.5 text-[10px] bg-zinc-800 text-zinc-400 rounded font-mono"
                  >
                    {depId}
                  </span>
                ))}
              </div>
            </div>
          )}

          {call.unresolved_refs.length > 0 && (
            <div>
              <label className="text-[10px] text-zinc-500 uppercase">Unresolved References</label>
              <div className="mt-1 space-y-1">
                {call.unresolved_refs.map((ref, idx) => (
                  <div key={idx} className="text-xs text-yellow-400">
                    {ref.param_path}: ${ref.ref_type}:{ref.ref_value}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 text-[10px] text-zinc-500">
            <span>ID: <code className="text-zinc-400">{call.call_id}</code></span>
            <span>Source: <code className="text-zinc-400">{call.source_operation_id}</code></span>
            <span>Idempotent: {call.idempotent ? 'Yes' : 'No'}</span>
            <span>Max Retries: {call.max_retries}</span>
          </div>
        </div>
      )}
    </div>
  );
}
