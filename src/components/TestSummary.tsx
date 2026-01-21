'use client';

import { useState } from 'react';
import type { PipelineRunResult } from '@/lib/pipeline';

interface TestSummaryProps {
  result: PipelineRunResult;
  testNumber?: number;
}

interface StageData {
  name: string;
  input: unknown;
  output: unknown;
  duration_ms?: number;
  token_count?: number;
}

export function TestSummary({ result, testNumber }: TestSummaryProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const stages: StageData[] = [
    {
      name: 'Context Drafter',
      input: result.contextPack ? {
        rawInput: result.contextPack.raw_input,
        domain: result.contextPack.domain,
        userContext: result.contextPack.user_context,
      } : null,
      output: result.contextPack,
      ...getMetrics('context'),
    },
    {
      name: 'Interpreter',
      input: result.contextPack,
      output: result.intentSpec,
      ...getMetrics('interpret'),
    },
    {
      name: 'Critic',
      input: result.intentSpec,
      output: result.assessmentReport,
      ...getMetrics('assess'),
    },
    {
      name: 'Gap Detector',
      input: result.assessmentReport,
      output: result.gapReport,
      ...getMetrics('gaps'),
    },
    {
      name: 'User Prompter',
      input: result.gapReport,
      output: result.userQuestions,
      ...getMetrics('prompt'),
    },
    {
      name: 'Planner',
      input: { intentSpec: result.intentSpec, gapReport: result.gapReport },
      output: result.actionPlan,
      ...getMetrics('plan'),
    },
    {
      name: 'Verifier',
      input: result.actionPlan,
      output: result.verificationReport,
      ...getMetrics('verify'),
    },
  ];

  function getMetrics(stage: string) {
    const checkpoint = result.checkpoints.find((c) => c.stage === stage);
    return checkpoint ? {
      duration_ms: checkpoint.duration_ms,
      token_count: checkpoint.token_count,
    } : {};
  }

  const compiledData = {
    testNumber,
    runId: result.runId,
    status: result.status,
    timestamp: new Date().toISOString(),
    trace: result.trace,
    stages: stages.filter(s => s.output !== undefined),
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(compiledData, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className="text-lg">{isExpanded ? '▼' : '▶'}</span>
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            Test Summary
          </span>
          {testNumber && (
            <span className="px-2 py-0.5 text-xs font-mono bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded">
              Test #{testNumber}
            </span>
          )}
          <span className={`px-2 py-0.5 text-xs rounded ${
            result.status === 'completed' ? 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300' :
            result.status === 'failed' ? 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300' :
            'bg-yellow-100 dark:bg-yellow-900 text-yellow-700 dark:text-yellow-300'
          }`}>
            {result.status}
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <span>{result.trace.total_duration_ms}ms</span>
          <span>{result.trace.total_tokens} tokens</span>
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-zinc-200 dark:border-zinc-800">
          <div className="p-4 flex justify-end gap-2">
            <button
              onClick={handleCopy}
              className="px-3 py-1.5 text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
            >
              {copied ? 'Copied!' : 'Copy JSON'}
            </button>
          </div>

          <div className="px-4 pb-4 space-y-4">
            {stages.filter((s): s is StageData & { output: NonNullable<StageData['output']> } => s.output !== undefined && s.output !== null).map((stage, idx) => (
                <div key={idx} className="border border-zinc-200 dark:border-zinc-700 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border-b border-zinc-200 dark:border-zinc-700 flex items-center justify-between">
                    <span className="font-medium text-sm text-zinc-900 dark:text-zinc-100">
                      {idx + 1}. {stage.name}
                    </span>
                    {stage.duration_ms && (
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        {stage.duration_ms}ms | {stage.token_count} tok
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 divide-x divide-zinc-200 dark:divide-zinc-700">
                    <div className="p-3">
                      <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">INPUT</div>
                      <pre className="text-xs text-zinc-700 dark:text-zinc-300 overflow-auto max-h-48 bg-zinc-50 dark:bg-zinc-800/50 p-2 rounded">
                        {JSON.stringify(stage.input, null, 2)}
                      </pre>
                    </div>
                    <div className="p-3">
                      <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">OUTPUT</div>
                      <pre className="text-xs text-zinc-700 dark:text-zinc-300 overflow-auto max-h-48 bg-zinc-50 dark:bg-zinc-800/50 p-2 rounded">
                        {JSON.stringify(stage.output, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
