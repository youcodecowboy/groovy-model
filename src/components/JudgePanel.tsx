'use client';

import { useState } from 'react';
import type { PipelineRunResult } from '@/lib/pipeline';
import type { EvaluationResult } from '@/lib/judge/evaluator';
import type { GeneratedTestCase } from '@/lib/judge/generator';

interface JudgePanelProps {
  result?: PipelineRunResult;
  rawInput?: string;
  onRunGeneratedTest?: (testCase: GeneratedTestCase) => void;
}

type Domain = 'fashion' | 'construction' | 'mro' | 'multi';

export function JudgePanel({ result, rawInput, onRunGeneratedTest }: JudgePanelProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [generatedTests, setGeneratedTests] = useState<GeneratedTestCase[]>([]);
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<Domain | 'all'>('all');
  const [testCount, setTestCount] = useState(3);

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError(null);

    try {
      const response = await fetch('/api/judge/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: selectedDomain === 'all' ? undefined : selectedDomain,
          count: testCount,
          difficulty: 'mixed',
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate tests');
      }

      setGeneratedTests(data.testCases);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate tests');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleEvaluate = async () => {
    if (!result || !rawInput) return;

    setIsEvaluating(true);
    setError(null);

    try {
      const response = await fetch('/api/judge/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          result,
          rawInput,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to evaluate');
      }

      setEvaluation(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate');
    } finally {
      setIsEvaluating(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600 dark:text-green-400';
    if (score >= 60) return 'text-yellow-600 dark:text-yellow-400';
    return 'text-red-600 dark:text-red-400';
  };

  const getScoreBg = (score: number) => {
    if (score >= 80) return 'bg-green-100 dark:bg-green-900/30';
    if (score >= 60) return 'bg-yellow-100 dark:bg-yellow-900/30';
    return 'bg-red-100 dark:bg-red-900/30';
  };

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
        LLM Judge (GPT-5)
      </h2>

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        {/* Generate Tests Section */}
        <div className="border border-zinc-200 dark:border-zinc-700 rounded-lg p-3">
          <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-3">
            Generate Test Scenarios
          </h3>

          <div className="space-y-3">
            <div className="flex gap-2">
              <select
                value={selectedDomain}
                onChange={(e) => setSelectedDomain(e.target.value as Domain | 'all')}
                className="flex-1 text-xs bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-600 rounded px-2 py-1.5"
              >
                <option value="all">All Domains</option>
                <option value="fashion">Fashion</option>
                <option value="construction">Construction</option>
                <option value="mro">MRO</option>
                <option value="multi">Multi-domain</option>
              </select>

              <select
                value={testCount}
                onChange={(e) => setTestCount(Number(e.target.value))}
                className="w-20 text-xs bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-600 rounded px-2 py-1.5"
              >
                <option value={1}>1 test</option>
                <option value={3}>3 tests</option>
                <option value={5}>5 tests</option>
              </select>
            </div>

            <button
              onClick={handleGenerate}
              disabled={isGenerating}
              className="w-full px-3 py-2 bg-purple-600 text-white text-xs font-medium rounded hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isGenerating ? 'Generating...' : 'Generate Tests'}
            </button>
          </div>

          {generatedTests.length > 0 && (
            <div className="mt-3 space-y-3 max-h-96 overflow-y-auto">
              {generatedTests.map((test, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded border border-zinc-200 dark:border-zinc-700"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex gap-1">
                      <span className="px-1.5 py-0.5 text-[10px] bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded">
                        {test.domain}
                      </span>
                      <span className="px-1.5 py-0.5 text-[10px] bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded">
                        {test.difficulty}
                      </span>
                    </div>
                    {onRunGeneratedTest && (
                      <button
                        onClick={() => onRunGeneratedTest(test)}
                        className="px-2 py-1 text-[10px] bg-green-600 text-white rounded hover:bg-green-700 flex-shrink-0"
                      >
                        Run
                      </button>
                    )}
                  </div>
                  <div className="max-h-32 overflow-y-auto">
                    <p className="text-xs text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words">
                      {test.input}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Evaluate Section */}
        <div className="border border-zinc-200 dark:border-zinc-700 rounded-lg p-3">
          <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-3">
            Evaluate Pipeline Run
          </h3>

          <button
            onClick={handleEvaluate}
            disabled={!result || isEvaluating}
            className="w-full px-3 py-2 bg-blue-600 text-white text-xs font-medium rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isEvaluating ? 'Evaluating...' : 'Evaluate Results'}
          </button>

          {!result && (
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              Run a pipeline first to evaluate results
            </p>
          )}

          {evaluation && (
            <div className="mt-3 space-y-3">
              {/* Overall Score */}
              <div className={`p-3 rounded ${getScoreBg(evaluation.overallScore)}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Overall Score
                  </span>
                  <span className={`text-2xl font-bold ${getScoreColor(evaluation.overallScore)}`}>
                    {evaluation.overallScore}
                  </span>
                </div>
              </div>

              {/* Stage Scores */}
              <div className="space-y-1">
                {Object.entries(evaluation.stageScores).map(([stage, scores]) => (
                  scores && (
                    <div key={stage} className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-zinc-400 capitalize">{stage}</span>
                      <div className="flex gap-2">
                        <span className={getScoreColor(scores.accuracy)}>A:{scores.accuracy}</span>
                        <span className={getScoreColor(scores.completeness)}>C:{scores.completeness}</span>
                        <span className={getScoreColor(scores.relevance)}>R:{scores.relevance}</span>
                      </div>
                    </div>
                  )
                ))}
              </div>

              {/* Feedback */}
              <div className="p-2 bg-zinc-50 dark:bg-zinc-800 rounded">
                <p className="text-xs text-zinc-700 dark:text-zinc-300">{evaluation.feedback}</p>
              </div>

              {/* Suggestions */}
              {evaluation.suggestions.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Suggestions:
                  </p>
                  <ul className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
                    {evaluation.suggestions.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
