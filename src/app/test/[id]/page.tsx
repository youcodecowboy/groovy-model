'use client';

import { useState, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { PipelineView } from '@/components/PipelineView';
import { QuestionsPanel, type QuestionAnswer } from '@/components/QuestionsPanel';
import { ApprovalPanel, type ApprovalDecision, type ApprovalOptions } from '@/components/ApprovalPanel';
import { TestSummary } from '@/components/TestSummary';
import { EvaluationPanel } from '@/components/EvaluationPanel';
import { OracleComparisonPanel } from '@/components/OracleComparisonPanel';
import type { OracleTestCase } from '@/lib/judge/oracle';
import { StageFlagging, type StageFlag } from '@/components/StageFlagging';
import { DatasetApproval, type ApprovalStatus } from '@/components/DatasetApproval';
import { ToolInjectionInfo } from '@/components/ToolInjectionInfo';
import type { PipelineRunResult } from '@/lib/pipeline';
import type { Checkpoint } from '@/lib/contracts';
import type { Id } from '../../../../convex/_generated/dataModel';

export default function TestResultPage() {
  const params = useParams();
  const router = useRouter();
  const testNumber = parseInt(params.id as string, 10);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch test data from Convex
  const testRun = useQuery(api.testRuns.getByTestNumber, { testNumber });

  // Fetch checkpoints for this test run
  const checkpoints = useQuery(
    api.checkpoints.getByRun,
    testRun?._id ? { runId: testRun._id as Id<'testRuns'> } : 'skip'
  );

  // Build PipelineRunResult from Convex data
  const result: PipelineRunResult | null = useMemo(() => {
    if (!testRun) return null;

    // Map checkpoints to the format expected by PipelineRunResult
    // Note: We cast the entire result since Convex stores enum fields as strings
    const mappedCheckpoints = (checkpoints || []).map((cp) => ({
      checkpoint_id: cp._id as string,
      created_at: cp.createdAt,
      run_id: cp.runId as string,
      stage: cp.stage,
      input_contract: cp.inputContract,
      output_contract: cp.outputContract,
      output: cp.output,
      validation: cp.validation,
      decision: cp.decision,
      decision_reason: cp.decisionReason,
      loop_back_to: cp.loopBackTo,
      loop_back_feedback: cp.loopBackFeedback,
      duration_ms: cp.durationMs,
      model_id: cp.modelId,
      token_count: cp.tokenCount,
      error: cp.error,
    })) as unknown as Checkpoint[];

    // Calculate totals from checkpoints if not stored
    const totalDurationMs = testRun.totalDurationMs ||
      mappedCheckpoints.reduce((sum, cp) => sum + (cp.duration_ms || 0), 0);
    const totalTokens = testRun.totalTokens ||
      mappedCheckpoints.reduce((sum, cp) => sum + (cp.token_count || 0), 0);

    return {
      runId: testRun._id,
      status: testRun.status as PipelineRunResult['status'],
      currentStage: testRun.currentStage,
      checkpoints: mappedCheckpoints,
      contextPack: testRun.stageOutputs?.contextPack,
      intentSpec: testRun.stageOutputs?.intentSpec || testRun.finalIntentSpec,
      assessmentReport: testRun.stageOutputs?.assessmentReport,
      gapReport: testRun.stageOutputs?.gapReport,
      actionPlan: testRun.stageOutputs?.actionPlan || testRun.finalActionPlan,
      verificationReport: testRun.stageOutputs?.verificationReport,
      userQuestions: testRun.stageOutputs?.userQuestions,
      preview: undefined,
      trace: {
        trace_id: testRun._id,
        status: testRun.status,
        total_duration_ms: totalDurationMs,
        total_tokens: totalTokens,
      },
      error: testRun.error,
      pipelineMetadata: testRun.pipelineMetadata,
    } as PipelineRunResult;
  }, [testRun, checkpoints]);

  const handleAnswerSubmit = useCallback(async (answers: QuestionAnswer[]) => {
    if (!result) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/pipeline/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: result.runId,
          previousResult: result,
          answers: answers.map((a) => ({
            questionId: a.questionId,
            value: a.value,
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || 'Failed to submit answers');
      }

      // Refresh the page to get updated data
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setIsLoading(false);
    }
  }, [result, router]);

  const handleApproval = useCallback(async (decision: ApprovalDecision, options?: ApprovalOptions) => {
    if (!result) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/pipeline/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: result.runId,
          previousResult: result,
          approval: decision,
          edits: options?.edits,
          rejectionReason: options?.rejectionReason,
          userComments: options?.userComments,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || 'Failed to process approval');
      }

      // Refresh to get updated status
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setIsLoading(false);
    }
  }, [result, router]);

  const handleSkipQuestions = useCallback(async () => {
    if (!result?.userQuestions) return;
    await handleAnswerSubmit([]);
  }, [result, handleAnswerSubmit]);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- Keep for potential future use
  const _handleSelectTest = useCallback((num: number) => {
    router.push(`/test/${num}`);
  }, [router]);

  // Loading state
  if (testRun === undefined) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin h-8 w-8 border-4 border-blue-600 border-t-transparent rounded-full" />
          <span className="ml-3 text-zinc-400">Loading test #{testNumber}...</span>
        </div>
      </div>
    );
  }

  // Not found state
  if (testRun === null) {
    return (
      <div className="p-6">
        <div className="bg-red-900/20 border border-red-800 rounded-lg p-8 text-center">
          <h2 className="text-lg font-semibold text-red-300">Test Not Found</h2>
          <p className="mt-2 text-sm text-red-400">
            Test #{testNumber} does not exist or has been deleted.
          </p>
          <button
            onClick={() => router.push('/')}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            Back to Testing Suite
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Test Header */}
      <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-zinc-100">
                Test #{testNumber}
              </h2>
              <span className={`px-2 py-0.5 text-xs rounded ${
                testRun.status === 'completed' ? 'bg-green-900 text-green-300' :
                testRun.status === 'failed' ? 'bg-red-900 text-red-300' :
                testRun.status === 'running' ? 'bg-blue-900 text-blue-300' :
                'bg-yellow-900 text-yellow-300'
              }`}>
                {testRun.status}
              </span>
            </div>
            <p className="mt-1 text-sm text-zinc-400 max-w-xl truncate">
              {testRun.inputText}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {result?.trace && (
              <div className="text-xs text-zinc-400 text-right">
                <div>{result.trace.total_duration_ms}ms</div>
                <div>{result.trace.total_tokens} tokens</div>
              </div>
            )}
            <button
              onClick={() => {
                // Navigate to home with pre-filled input and toolset
                const params = new URLSearchParams();
                params.set('input', testRun.inputText);
                params.set('domain', testRun.domain || 'fashion');
                if (testRun.stageOutputs?.toolset_id_used) {
                  params.set('toolsetId', testRun.stageOutputs.toolset_id_used);
                }
                router.push(`/?${params.toString()}`);
              }}
              className="px-3 py-1.5 text-xs bg-purple-600 text-white rounded hover:bg-purple-700"
              title="Rerun this test with the same input and toolset"
            >
              Rerun
            </button>
          </div>
        </div>
      </div>

      {/* Tool Injection Info */}
      {testRun.stageOutputs?.toolset_id_used && (
        <ToolInjectionInfo
          toolsetId={testRun.stageOutputs.toolset_id_used}
          toolsetName={testRun.stageOutputs.toolset_name}
          toolNames={testRun.stageOutputs.tool_names_used}
          tokenEstimate={testRun.stageOutputs.tool_token_estimate}
        />
      )}

      {error && (
        <div className="bg-red-900/20 border border-red-800 rounded-lg p-4">
          <div className="flex items-center gap-2 text-red-300">
            <span>Error</span>
          </div>
          <p className="mt-2 text-sm text-red-400">{error}</p>
        </div>
      )}

      {/* Pipeline View */}
      {result && (
        <div>
          <h3 className="text-sm font-semibold text-zinc-100 mb-3">
            Pipeline Stages
          </h3>
          <PipelineView
            result={result}
            currentStage={result.currentStage}
            isRunning={testRun.status === 'running'}
          />
        </div>
      )}

      {/* Stage Flagging Section */}
      {result && testRun.status === 'completed' && (
        <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
          <h3 className="text-sm font-semibold text-zinc-100 mb-3">
            Stage Quality Flags
          </h3>
          <p className="text-xs text-zinc-400 mb-4">
            Mark each stage as good, bad, or neutral for dataset curation.
          </p>
          <div className="space-y-3">
            {['context', 'route', 'interpret', 'assess', 'gaps', 'plan', 'verify'].map((stage) => {
              const stageNames: Record<string, string> = {
                context: 'Context Drafter',
                route: 'Router',
                interpret: 'Interpreter',
                assess: 'Critic/Assessment',
                gaps: 'Gap Detector',
                plan: 'Planner',
                verify: 'Verifier',
              };
              const stageFlags = testRun.stageFlags as Record<string, StageFlag> | undefined;
              return (
                <div key={stage} className="flex items-center justify-between py-2 border-b border-zinc-800 last:border-0">
                  <span className="text-sm text-zinc-300">{stageNames[stage]}</span>
                  <StageFlagging
                    testRunId={testRun._id as Id<'testRuns'>}
                    stage={stage}
                    stageName={stageNames[stage]}
                    currentFlag={stageFlags?.[stage]}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Questions Panel */}
      {result?.status === 'awaiting_input' && result.userQuestions && (
        <QuestionsPanel
          questions={result.userQuestions}
          onSubmit={handleAnswerSubmit}
          onSkip={result.userQuestions.can_proceed_without ? handleSkipQuestions : undefined}
          isSubmitting={isLoading}
        />
      )}

      {/* Approval Panel */}
      {result?.status === 'awaiting_approval' && result.actionPlan && (
        <ApprovalPanel
          actionPlan={result.actionPlan}
          verificationReport={result.verificationReport}
          onApprove={handleApproval}
          isSubmitting={isLoading}
        />
      )}

      {/* Completion Status */}
      {result?.status === 'completed' && (
        <div className={`rounded-lg p-4 ${
          result.pipelineMetadata?.completedWithGaps
            ? 'bg-yellow-900/20 border border-yellow-800'
            : 'bg-green-900/20 border border-green-800'
        }`}>
          <div className={`flex items-center gap-2 ${
            result.pipelineMetadata?.completedWithGaps
              ? 'text-yellow-300'
              : 'text-green-300'
          }`}>
            <span className="font-medium">
              {result.pipelineMetadata?.completedWithGaps
                ? 'Pipeline Complete (with gaps)'
                : 'Pipeline Complete'}
            </span>
          </div>
          <p className={`mt-2 text-sm ${
            result.pipelineMetadata?.completedWithGaps
              ? 'text-yellow-400'
              : 'text-green-400'
          }`}>
            {result.pipelineMetadata?.completedWithGaps
              ? `Completed with ${result.pipelineMetadata.requiredGapsCount} required gap(s). Questions that would have been asked are shown below.`
              : 'The pipeline has completed successfully. Check the stage outputs above for details.'}
          </p>

          {/* Show generated questions when completed with gaps */}
          {result.pipelineMetadata?.completedWithGaps && result.pipelineMetadata.questionsGenerated && (
            <div className="mt-4 p-3 bg-yellow-900/30 rounded border border-yellow-700">
              <h4 className="text-xs font-semibold text-yellow-200 mb-2">
                Questions That Would Have Been Asked:
              </h4>
              <ul className="space-y-2">
                {result.pipelineMetadata.questionsGenerated.questions.map((q: any, i: number) => (
                  <li key={i} className="text-xs text-yellow-300">
                    <span className="font-medium">{i + 1}.</span> {q.question}
                    {q.required && <span className="ml-1 text-red-500">*</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Show assumptions made */}
          {result.pipelineMetadata?.assumptionsMade && result.pipelineMetadata.assumptionsMade.length > 0 && (
            <div className="mt-3 p-3 bg-zinc-800/50 rounded border border-zinc-700">
              <h4 className="text-xs font-semibold text-zinc-300 mb-2">
                Assumptions Made:
              </h4>
              <ul className="space-y-1">
                {result.pipelineMetadata.assumptionsMade.map((assumption: string, i: number) => (
                  <li key={i} className="text-xs text-zinc-400">
                    • {assumption}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Failed Status */}
      {result?.status === 'failed' && result.error && (
        <div className="bg-red-900/20 border border-red-800 rounded-lg p-4">
          <div className="flex items-center gap-2 text-red-300">
            <span className="font-medium">Pipeline Failed</span>
          </div>
          <p className="mt-2 text-sm text-red-400">
            {result.error.message}
          </p>
          {result.error.stage && (
            <p className="mt-1 text-xs text-red-400">
              Failed at stage: {result.error.stage}
            </p>
          )}
        </div>
      )}

      {/* Test Summary */}
      {result && (
        <TestSummary result={result} testNumber={testNumber} />
      )}

      {/* Dataset Approval Panel */}
      {result && testRun.status === 'completed' && (
        <DatasetApproval
          testRunId={testRun._id as Id<'testRuns'>}
          currentStatus={(testRun.approvalStatus as ApprovalStatus) || 'pending'}
          currentNote={testRun.approvalNote}
          showCreateEntry={true}
        />
      )}

      {/* Evaluation Panel */}
      <EvaluationPanel
        result={result || undefined}
        rawInput={testRun.inputText}
      />

      {/* Oracle Comparison Panel - shows if test was generated with oracle mode */}
      <OracleComparisonPanel
        oracleTestCase={testRun.generatedScenario?.oracleTestCase as OracleTestCase | undefined}
        pipelineResult={result || undefined}
        testRunId={testRun._id}
        existingComparison={testRun.oracleComparison as any}
      />
    </div>
  );
}
