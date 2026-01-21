'use client';

import { useQuery } from 'convex/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../convex/_generated/api';

interface TestHistoryProps {
  onSelectTest?: (testNumber: number) => void;
}

export function TestHistory({ onSelectTest }: TestHistoryProps) {
  const router = useRouter();
  const tests = useQuery(api.testRuns.listWithEvaluations, { limit: 10 });

  const handleSelectTest = (testNumber: number) => {
    if (onSelectTest) {
      onSelectTest(testNumber);
    } else {
      router.push(`/test/${testNumber}`);
    }
  };

  if (!tests) {
    return (
      <div className="p-4 text-sm text-zinc-500 dark:text-zinc-400">
        Loading test history...
      </div>
    );
  }

  if (tests.length === 0) {
    return (
      <div className="p-4 text-sm text-zinc-500 dark:text-zinc-400">
        No tests yet. Run a pipeline to create your first test.
      </div>
    );
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300';
      case 'failed':
        return 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300';
      case 'running':
        return 'bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300';
      default:
        return 'bg-yellow-100 dark:bg-yellow-900 text-yellow-700 dark:text-yellow-300';
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600 dark:text-green-400';
    if (score >= 60) return 'text-yellow-600 dark:text-yellow-400';
    return 'text-red-600 dark:text-red-400';
  };

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Test History
        </h3>
      </div>

      <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-80 overflow-y-auto">
        {tests.map((test) => (
          <button
            key={test._id}
            onClick={() => test.testNumber && handleSelectTest(test.testNumber)}
            className="w-full px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm font-mono text-zinc-900 dark:text-zinc-100">
                  #{test.testNumber}
                </span>
                <span className={`px-1.5 py-0.5 text-[10px] rounded ${getStatusColor(test.status)}`}>
                  {test.status}
                </span>
              </div>
              {test.evaluation && (
                <span className={`text-sm font-bold ${getScoreColor(test.evaluation.overallScore)}`}>
                  {test.evaluation.overallScore}
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 truncate">
              {test.inputText}
            </p>

            <div className="mt-1 flex items-center gap-2 text-[10px] text-zinc-500 dark:text-zinc-500">
              {test.domain && <span>{test.domain}</span>}
              <span>{new Date(test.startedAt).toLocaleString()}</span>
              {test.totalDurationMs && <span>{test.totalDurationMs}ms</span>}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
