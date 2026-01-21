'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { InputPanel, type Domain, type PipelineOptions, type GeneratedScenario } from '@/components/InputPanel';
import { JudgePanel } from '@/components/JudgePanel';
import { TestHistory } from '@/components/TestHistory';
import type { GeneratedTestCase } from '@/lib/judge/generator';

export default function NewTestPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Convex mutations
  const createTestRun = useMutation(api.testRuns.create);
  const updateStatus = useMutation(api.testRuns.updateStatus);
  const updateOutputs = useMutation(api.testRuns.updateOutputs);
  const updateStageOutputs = useMutation(api.testRuns.updateStageOutputs);

  const runPipeline = useCallback(async (
    input: string,
    domain: Domain,
    options: PipelineOptions,
    generatedScenario?: GeneratedScenario
  ) => {
    setIsLoading(true);
    setError(null);

    let convexRunId: string | null = null;
    let testNumber: number | undefined;

    try {
      // Create test run in Convex
      const { runId: cRunId, testNumber: tNum } = await createTestRun({
        inputText: input,
        domain,
        context: { userId: 'test_user', userRole: 'admin' },
        generatedScenario,
      });
      convexRunId = cRunId;
      testNumber = tNum;

      const response = await fetch('/api/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input,
          context: {
            domain,
            userId: 'test_user',
            userRole: 'admin',
          },
          options: {
            modelId: options.modelId,
            stopAt: options.stopAt,
            skipAssessment: options.skipAssessment,
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || 'Pipeline execution failed');
      }

      // Update Convex with results
      if (convexRunId) {
        await updateStatus({
          id: convexRunId as any,
          status: data.status,
          currentStage: data.currentStage,
        });
        await updateOutputs({
          id: convexRunId as any,
          finalIntentSpec: data.intentSpec,
          finalActionPlan: data.actionPlan,
          totalDurationMs: data.trace?.total_duration_ms,
          totalTokens: data.trace?.total_tokens,
        });
        await updateStageOutputs({
          id: convexRunId as any,
          stageOutputs: {
            contextPack: data.contextPack,
            intentSpec: data.intentSpec,
            assessmentReport: data.assessmentReport,
            gapReport: data.gapReport,
            userQuestions: data.userQuestions,
            actionPlan: data.actionPlan,
            verificationReport: data.verificationReport,
          },
        });
      }

      // Navigate to test results page
      if (testNumber) {
        router.push(`/test/${testNumber}`);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unexpected error occurred';
      setError(errorMessage);

      if (convexRunId) {
        await updateStatus({
          id: convexRunId as any,
          status: 'failed',
          error: { message: errorMessage },
        });
      }
      setIsLoading(false);
    }
  }, [createTestRun, updateStatus, updateOutputs, updateStageOutputs, router]);

  const handleRunGeneratedTest = useCallback((testCase: GeneratedTestCase) => {
    runPipeline(
      testCase.input,
      testCase.domain,
      {},
      {
        expectedBehavior: testCase.expectedBehavior,
        testCategory: testCase.testCategory,
        difficulty: testCase.difficulty,
      }
    );
  }, [runPipeline]);

  const handleSelectTest = useCallback((testNumber: number) => {
    router.push(`/test/${testNumber}`);
  }, [router]);

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left sidebar - Test History */}
        <div className="lg:col-span-1">
          <TestHistory onSelectTest={handleSelectTest} />
        </div>

        {/* Main content */}
        <div className="lg:col-span-3 space-y-6">
          <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
              Create New Test
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">
              Enter a user request to test the multi-agent pipeline, or generate a test case below.
            </p>
          </div>

          <InputPanel
            onSubmit={(input, domain, options, generatedScenario) => runPipeline(input, domain, options, generatedScenario)}
            isLoading={isLoading}
          />

          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
              <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
                <span>Error</span>
              </div>
              <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>
            </div>
          )}

          {isLoading && (
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
              <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300">
                <div className="animate-spin h-4 w-4 border-2 border-blue-600 border-t-transparent rounded-full" />
                <span className="font-medium">Running pipeline...</span>
              </div>
              <p className="mt-2 text-sm text-blue-600 dark:text-blue-400">
                Your test is being processed. You will be redirected to the results page when complete.
              </p>
            </div>
          )}

          {/* Test Generator */}
          <JudgePanel
            result={undefined}
            rawInput=""
            onRunGeneratedTest={handleRunGeneratedTest}
          />
        </div>
      </div>
    </div>
  );
}
