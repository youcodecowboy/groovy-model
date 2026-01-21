'use client';

import { useMemo } from 'react';
import {
  validateToolExamples,
  type ToolExampleValidationResult,
  type ExampleValidationResult,
  type ExampleValidationStatus,
} from '@/lib/tools';
import type { ToolDefinition, ToolExample } from '@/lib/tools';

interface ToolExampleValidationProps {
  tool: ToolDefinition;
  showDetails?: boolean;
}

/**
 * Component to display example validation status for a tool
 */
export function ToolExampleValidation({ tool, showDetails = true }: ToolExampleValidationProps) {
  // Validate examples
  const validationResult = useMemo(() => {
    return validateToolExamples(tool);
  }, [tool]);

  if (tool.examples.length === 0) {
    return (
      <div className="text-xs text-zinc-500 dark:text-zinc-400 italic">
        No examples defined
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Overall Status */}
      <OverallStatusBadge result={validationResult} />

      {/* Individual Examples */}
      {tool.examples.map((example, idx) => (
        <ExampleValidationCard
          key={idx}
          example={example}
          result={validationResult.exampleResults[idx]}
          index={idx}
          showDetails={showDetails}
        />
      ))}
    </div>
  );
}

function OverallStatusBadge({ result }: { result: ToolExampleValidationResult }) {
  const { overallStatus, validExamples, invalidExamples, warningExamples, totalExamples } = result;

  const badgeColor = getStatusBadgeColor(overallStatus);

  return (
    <div className="flex items-center justify-between p-2 bg-zinc-50 dark:bg-zinc-800/50 rounded">
      <div className="flex items-center gap-2">
        <span className={`px-2 py-0.5 text-xs font-medium rounded ${badgeColor}`}>
          {overallStatus === 'valid' ? 'All Valid' : overallStatus === 'invalid' ? 'Invalid' : 'Warnings'}
        </span>
        <span className="text-xs text-zinc-500">
          {validExamples} valid, {warningExamples} warnings, {invalidExamples} invalid of {totalExamples} example(s)
        </span>
      </div>
    </div>
  );
}

function ExampleValidationCard({
  example,
  result,
  index,
  showDetails,
}: {
  example: ToolExample;
  result: ExampleValidationResult;
  index: number;
  showDetails: boolean;
}) {
  const badgeColor = getStatusBadgeColor(result.status);

  return (
    <div className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded border border-zinc-200 dark:border-zinc-700">
      {/* Example Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">Example {index + 1}</span>
          {example.description && (
            <span className="text-xs text-zinc-600 dark:text-zinc-400">- {example.description}</span>
          )}
        </div>
        <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${badgeColor}`}>
          {result.status}
        </span>
      </div>

      {/* Validation Status Icons */}
      <div className="flex items-center gap-3 mb-2 text-xs">
        <ValidationCheckItem label="Args" passed={result.argsValid} />
        <ValidationCheckItem label="Returns" passed={result.returnsValid} />
        <ValidationCheckItem label="Side Effects" passed={result.sideEffectsConsistent} />
      </div>

      {/* Example Content */}
      <div className="grid grid-cols-2 gap-3 mb-2">
        <div>
          <label className="text-[10px] text-zinc-500 uppercase">Input</label>
          <pre className="mt-1 p-2 text-xs font-mono bg-zinc-100 dark:bg-zinc-900 rounded overflow-x-auto max-h-32">
            {JSON.stringify(example.args, null, 2)}
          </pre>
        </div>
        <div>
          <label className="text-[10px] text-zinc-500 uppercase">Output</label>
          <pre className="mt-1 p-2 text-xs font-mono bg-zinc-100 dark:bg-zinc-900 rounded overflow-x-auto max-h-32">
            {JSON.stringify(example.returns, null, 2)}
          </pre>
        </div>
      </div>

      {/* Validation Issues */}
      {showDetails && result.issues.length > 0 && (
        <div className="mt-2 space-y-1">
          {result.issues.map((issue, issueIdx) => (
            <div
              key={issueIdx}
              className={`px-2 py-1 text-xs rounded ${
                issue.severity === 'error'
                  ? 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300'
                  : issue.severity === 'warning'
                  ? 'bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-300'
                  : 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300'
              }`}
            >
              <span className="font-medium uppercase mr-1">{issue.severity}</span>
              <span className="font-mono text-[10px] mr-1">[{issue.category}]</span>
              {issue.field && <span className="font-mono mr-1">{issue.field}:</span>}
              {issue.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ValidationCheckItem({ label, passed }: { label: string; passed: boolean }) {
  return (
    <div className="flex items-center gap-1">
      {passed ? (
        <svg className="w-3 h-3 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      ) : (
        <svg className="w-3 h-3 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      )}
      <span className={`text-[10px] ${passed ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
        {label}
      </span>
    </div>
  );
}

function getStatusBadgeColor(status: ExampleValidationStatus): string {
  switch (status) {
    case 'valid':
      return 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300';
    case 'invalid':
      return 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300';
    case 'warning':
      return 'bg-yellow-100 dark:bg-yellow-900 text-yellow-700 dark:text-yellow-300';
    default:
      return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300';
  }
}

/**
 * Compact badge for showing in tool list
 */
export function ExampleValidationBadge({ tool }: { tool: ToolDefinition }) {
  const validationResult = useMemo(() => {
    if (tool.examples.length === 0) return null;
    return validateToolExamples(tool);
  }, [tool]);

  if (!validationResult || tool.examples.length === 0) {
    return null;
  }

  const { overallStatus, totalExamples } = validationResult;
  const badgeColor = getStatusBadgeColor(overallStatus);

  return (
    <span
      className={`px-1 py-0.5 text-[8px] font-medium rounded ${badgeColor}`}
      title={`${totalExamples} example(s): ${validationResult.summary}`}
    >
      {overallStatus === 'valid' ? 'E' : overallStatus === 'invalid' ? 'E!' : 'E?'}
    </span>
  );
}
