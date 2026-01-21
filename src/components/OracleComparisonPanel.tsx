'use client';

import { useState, useEffect } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { OracleTestCase, OracleComparisonResult } from '@/lib/judge/oracle';
import type { PipelineRunResult } from '@/lib/pipeline';
import type { Id } from '../../convex/_generated/dataModel';

interface OracleComparisonPanelProps {
  oracleTestCase?: OracleTestCase;
  pipelineResult?: PipelineRunResult;
  testRunId?: Id<'testRuns'>;
  existingComparison?: OracleComparisonResult & { comparedAt: string };
}

function ScoreBar({ score, label }: { score: number; label: string }) {
  const getColor = (s: number) => {
    if (s >= 80) return 'bg-green-500';
    if (s >= 60) return 'bg-yellow-500';
    if (s >= 40) return 'bg-orange-500';
    return 'bg-red-500';
  };

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-zinc-500 w-20">{label}</span>
      <div className="flex-1 h-2 bg-zinc-700 rounded-full overflow-hidden">
        <div
          className={`h-full ${getColor(score)} transition-all duration-500`}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className="text-xs text-zinc-400 w-8 text-right">{score}%</span>
    </div>
  );
}

function ComparisonSection({
  title,
  expected,
  found,
  correct,
  score,
  missing,
  extra,
  details,
}: {
  title: string;
  expected: number;
  found: number;
  correct: number;
  score: number;
  missing?: string[];
  extra?: string[];
  details?: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border border-zinc-700 rounded-lg overflow-hidden">
      <div
        className="flex items-center justify-between p-3 cursor-pointer hover:bg-zinc-800/30"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3">
          <span className="font-medium text-zinc-200 text-sm">{title}</span>
          <span className="text-xs text-zinc-500">
            {correct}/{expected} correct
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className={`text-lg font-bold ${
            score >= 80 ? 'text-green-400' :
            score >= 60 ? 'text-yellow-400' :
            score >= 40 ? 'text-orange-400' : 'text-red-400'
          }`}>
            {score}%
          </span>
          <span className="text-zinc-600 text-xs">{expanded ? '▼' : '▶'}</span>
        </div>
      </div>

      {expanded && (
        <div className="px-3 pb-3 space-y-2 border-t border-zinc-800">
          <div className="pt-2 grid grid-cols-3 gap-2 text-xs">
            <div className="p-2 bg-zinc-800/50 rounded">
              <div className="text-zinc-500">Expected</div>
              <div className="text-zinc-200 font-medium">{expected}</div>
            </div>
            <div className="p-2 bg-zinc-800/50 rounded">
              <div className="text-zinc-500">Found</div>
              <div className="text-zinc-200 font-medium">{found}</div>
            </div>
            <div className="p-2 bg-zinc-800/50 rounded">
              <div className="text-zinc-500">Correct</div>
              <div className="text-zinc-200 font-medium">{correct}</div>
            </div>
          </div>

          {missing && missing.length > 0 && (
            <div className="p-2 bg-red-900/20 border border-red-800 rounded text-xs">
              <div className="text-red-400 font-medium mb-1">Missing:</div>
              <ul className="text-red-300 space-y-0.5">
                {missing.map((item, i) => (
                  <li key={i}>- {item}</li>
                ))}
              </ul>
            </div>
          )}

          {extra && extra.length > 0 && (
            <div className="p-2 bg-yellow-900/20 border border-yellow-800 rounded text-xs">
              <div className="text-yellow-400 font-medium mb-1">Extra (unexpected):</div>
              <ul className="text-yellow-300 space-y-0.5">
                {extra.map((item, i) => (
                  <li key={i}>- {item}</li>
                ))}
              </ul>
            </div>
          )}

          {details}
        </div>
      )}
    </div>
  );
}

export function OracleComparisonPanel({
  oracleTestCase,
  pipelineResult,
  testRunId,
  existingComparison,
}: OracleComparisonPanelProps) {
  const [isComparing, setIsComparing] = useState(false);
  const [comparison, setComparison] = useState<(OracleComparisonResult & { comparedAt?: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'comparison' | 'expected' | 'assertions'>('comparison');

  // Mutation to save oracle comparison
  const storeOracleComparison = useMutation(api.testRuns.storeOracleComparison);

  // Load existing comparison if available
  useEffect(() => {
    if (existingComparison && !comparison) {
      setComparison(existingComparison);
    }
  }, [existingComparison, comparison]);

  const runComparison = async () => {
    if (!oracleTestCase || !pipelineResult) return;

    setIsComparing(true);
    setError(null);

    try {
      const response = await fetch('/api/judge/oracle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'evaluate',
          oracleTestCase,
          pipelineResult,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Comparison failed');
      }

      const result: OracleComparisonResult = await response.json();
      const comparedAt = new Date().toISOString();
      setComparison({ ...result, comparedAt });

      // Save to Convex if we have a testRunId
      if (testRunId) {
        try {
          await storeOracleComparison({
            id: testRunId,
            oracleComparison: {
              ...result,
              comparedAt,
            },
          });
        } catch (saveErr) {
          console.error('Failed to save oracle comparison:', saveErr);
          // Don't fail the whole operation if save fails
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compare');
    } finally {
      setIsComparing(false);
    }
  };

  if (!oracleTestCase) {
    return (
      <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
        <div className="text-center py-8 text-zinc-500">
          <div className="text-3xl mb-2">🎯</div>
          <p className="text-sm">No oracle test case available</p>
          <p className="text-xs mt-1 text-zinc-600">
            Use &quot;Generate Oracle Test&quot; to create a test with expected outputs
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">Oracle Comparison</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Compare pipeline output against known-good answers
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 text-[10px] bg-purple-900 text-purple-300 rounded">
            Oracle Mode
          </span>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-900/20 border border-red-800 rounded text-sm text-red-400">
          {error}
        </div>
      )}

      {!comparison ? (
        <div className="space-y-4">
          {/* Expected Summary */}
          <div className="p-3 bg-zinc-800/50 rounded-lg">
            <div className="text-xs text-zinc-500 mb-1">Expected Behavior</div>
            <div className="text-sm text-zinc-300">{oracleTestCase.expected.intentSummary}</div>
            <div className="mt-2 flex gap-2 flex-wrap">
              <span className="px-2 py-0.5 text-[10px] bg-blue-900/50 text-blue-300 rounded">
                {oracleTestCase.expected.detectedDomain}
              </span>
              <span className="px-2 py-0.5 text-[10px] bg-green-900/50 text-green-300 rounded">
                {oracleTestCase.expected.contractType}
              </span>
              <span className="px-2 py-0.5 text-[10px] bg-zinc-700 text-zinc-300 rounded">
                {oracleTestCase.expected.toolCalls.length} tool calls expected
              </span>
              <span className="px-2 py-0.5 text-[10px] bg-zinc-700 text-zinc-300 rounded">
                {oracleTestCase.expected.slots.length} slots expected
              </span>
            </div>
          </div>

          <button
            onClick={runComparison}
            disabled={!pipelineResult || isComparing}
            className="w-full px-4 py-3 bg-purple-600 text-white text-sm font-medium rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isComparing ? (
              <span className="flex items-center justify-center gap-2">
                <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                Comparing...
              </span>
            ) : (
              'Compare Against Oracle'
            )}
          </button>

          {!pipelineResult && (
            <p className="text-xs text-zinc-500 text-center">
              Run the pipeline first to compare against oracle
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Overall Score */}
          <div className={`p-4 rounded-lg bg-gradient-to-r ${
            comparison.overallMatch >= 80 ? 'from-green-600 to-green-500' :
            comparison.overallMatch >= 60 ? 'from-yellow-600 to-yellow-500' :
            comparison.overallMatch >= 40 ? 'from-orange-600 to-orange-500' :
            'from-red-600 to-red-500'
          }`}>
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-white/70 uppercase tracking-wide">
                  Oracle Match
                </span>
                <p className="text-lg font-bold text-white mt-0.5">
                  {comparison.overallMatch >= 80 ? 'Excellent Match' :
                   comparison.overallMatch >= 60 ? 'Good Match' :
                   comparison.overallMatch >= 40 ? 'Partial Match' :
                   'Poor Match'}
                </p>
              </div>
              <span className="text-5xl font-bold text-white">
                {comparison.overallMatch}%
              </span>
            </div>
          </div>

          {/* Quick Status */}
          <div className="grid grid-cols-2 gap-2">
            <div className={`p-2 rounded text-xs ${
              comparison.domainMatch ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'
            }`}>
              {comparison.domainMatch ? '✓' : '✗'} Domain: {oracleTestCase.expected.detectedDomain}
            </div>
            <div className={`p-2 rounded text-xs ${
              comparison.contractTypeMatch ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'
            }`}>
              {comparison.contractTypeMatch ? '✓' : '✗'} Contract: {oracleTestCase.expected.contractType}
            </div>
          </div>

          {/* Critical Failures */}
          {comparison.criticalFailures.length > 0 && (
            <div className="p-3 bg-red-900/20 border border-red-800 rounded-lg">
              <div className="text-xs font-medium text-red-400 mb-2">Critical Failures</div>
              <ul className="space-y-1">
                {comparison.criticalFailures.map((failure, i) => (
                  <li key={i} className="text-xs text-red-300 flex items-start gap-2">
                    <span>⚠</span>
                    <span>{failure}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Tabs */}
          <div className="flex gap-1 border-b border-zinc-800">
            {[
              { id: 'comparison' as const, label: 'Comparison' },
              { id: 'expected' as const, label: 'Expected' },
              { id: 'assertions' as const, label: 'Assertions', count: comparison.assertionResults.length },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-purple-500 text-purple-400'
                    : 'border-transparent text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {tab.label}
                {tab.count !== undefined && (
                  <span className="ml-1 text-zinc-600">({tab.count})</span>
                )}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="min-h-[200px]">
            {activeTab === 'comparison' && (
              <div className="space-y-2">
                <ComparisonSection
                  title="Slots/Entities"
                  expected={comparison.slotComparison.expected}
                  found={comparison.slotComparison.found}
                  correct={comparison.slotComparison.correct}
                  score={comparison.slotComparison.score}
                  missing={comparison.slotComparison.missing}
                  extra={comparison.slotComparison.extra}
                  details={
                    comparison.slotComparison.incorrect.length > 0 && (
                      <div className="p-2 bg-orange-900/20 border border-orange-800 rounded text-xs">
                        <div className="text-orange-400 font-medium mb-1">Incorrect Values:</div>
                        <ul className="text-orange-300 space-y-0.5">
                          {comparison.slotComparison.incorrect.map((item, i) => (
                            <li key={i}>
                              {item.slot}: expected &quot;{String(item.expected)}&quot;, got &quot;{String(item.got)}&quot;
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  }
                />

                <ComparisonSection
                  title="Tool Calls"
                  expected={comparison.toolComparison.expected}
                  found={comparison.toolComparison.found}
                  correct={comparison.toolComparison.correct}
                  score={comparison.toolComparison.score}
                  missing={comparison.toolComparison.missing}
                  extra={comparison.toolComparison.extra}
                  details={
                    <>
                      {comparison.toolComparison.criticalMissing.length > 0 && (
                        <div className="p-2 bg-red-900/20 border border-red-800 rounded text-xs">
                          <div className="text-red-400 font-medium mb-1">Critical Missing Tools:</div>
                          <ul className="text-red-300 space-y-0.5">
                            {comparison.toolComparison.criticalMissing.map((tool, i) => (
                              <li key={i}>- {tool}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {comparison.toolComparison.incorrectArgs.length > 0 && (
                        <div className="p-2 bg-orange-900/20 border border-orange-800 rounded text-xs mt-2">
                          <div className="text-orange-400 font-medium mb-1">Incorrect Arguments:</div>
                          <ul className="text-orange-300 space-y-0.5">
                            {comparison.toolComparison.incorrectArgs.map((item, i) => (
                              <li key={i}>{item.tool}: {item.issue}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  }
                />

                <ComparisonSection
                  title="Questions"
                  expected={comparison.questionComparison.expected}
                  found={comparison.questionComparison.found}
                  correct={comparison.questionComparison.relevantAsked}
                  score={comparison.questionComparison.score}
                  missing={comparison.questionComparison.criticalMissing}
                />
              </div>
            )}

            {activeTab === 'expected' && (
              <div className="space-y-3">
                <div className="p-3 bg-zinc-800/50 rounded">
                  <div className="text-xs text-zinc-500 mb-1">Expected Plan Summary</div>
                  <div className="text-sm text-zinc-300">{oracleTestCase.expected.planSummary}</div>
                </div>

                <div className="p-3 bg-zinc-800/50 rounded">
                  <div className="text-xs text-zinc-500 mb-2">Expected Tool Calls</div>
                  <div className="space-y-2">
                    {oracleTestCase.expected.toolCalls.map((tc, i) => (
                      <div key={i} className="text-xs p-2 bg-zinc-700/50 rounded">
                        <div className="flex items-center gap-2">
                          <span className="text-zinc-400">#{tc.sequence}</span>
                          <span className="font-medium text-zinc-200">{tc.tool_name}</span>
                          {tc.critical && (
                            <span className="px-1 py-0.5 bg-red-900/50 text-red-400 rounded text-[10px]">
                              critical
                            </span>
                          )}
                        </div>
                        <div className="text-zinc-400 mt-1">{tc.description}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-3 bg-zinc-800/50 rounded">
                  <div className="text-xs text-zinc-500 mb-2">Expected Slots</div>
                  <div className="grid grid-cols-2 gap-2">
                    {oracleTestCase.expected.slots.map((slot, i) => (
                      <div key={i} className="text-xs p-2 bg-zinc-700/50 rounded">
                        <span className="text-zinc-400">{slot.name}:</span>{' '}
                        <span className="text-zinc-200">{String(slot.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'assertions' && (
              <div className="space-y-2">
                {comparison.assertionResults.map((result, i) => (
                  <div
                    key={i}
                    className={`p-3 rounded-lg border ${
                      result.passed
                        ? 'bg-green-900/20 border-green-800'
                        : 'bg-red-900/20 border-red-800'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span className={result.passed ? 'text-green-400' : 'text-red-400'}>
                        {result.passed ? '✓' : '✗'}
                      </span>
                      <div className="flex-1">
                        <div className={`text-sm ${
                          result.passed ? 'text-green-300' : 'text-red-300'
                        }`}>
                          {result.assertion}
                        </div>
                        <div className="text-xs text-zinc-500 mt-1">
                          {result.reason}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Summary */}
          <div className="p-3 bg-zinc-800/50 rounded-lg">
            <div className="text-xs text-zinc-500 mb-1">Summary</div>
            <div className="text-sm text-zinc-300">{comparison.summary}</div>
          </div>

          {/* Suggestions */}
          {comparison.suggestions.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs text-zinc-500">Suggestions</div>
              {comparison.suggestions.map((suggestion, i) => (
                <div key={i} className="flex items-start gap-2 p-2 bg-zinc-800/50 rounded text-xs">
                  <span className="text-yellow-500">💡</span>
                  <span className="text-zinc-300">{suggestion}</span>
                </div>
              ))}
            </div>
          )}

          {/* Re-compare button */}
          <button
            onClick={runComparison}
            disabled={isComparing}
            className="w-full px-3 py-2 border border-zinc-700 text-zinc-300 text-xs font-medium rounded hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isComparing ? 'Comparing...' : 'Re-compare'}
          </button>
        </div>
      )}
    </div>
  );
}
