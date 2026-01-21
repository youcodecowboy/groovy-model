'use client';

import { useState, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { InputPanel, type Domain, type PipelineOptions, type GeneratedScenario } from '@/components/InputPanel';
import { AgentGauntletModel } from '@/components';
import { useSidebar } from '@/contexts/SidebarContext';
import type { Id } from '../../convex/_generated/dataModel';

function HomePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedFolderId } = useSidebar();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Read initial values from URL params (for rerun functionality)
  const initialInput = searchParams.get('input') || undefined;
  const initialDomain = searchParams.get('domain') as Domain | undefined;
  const initialToolsetId = searchParams.get('toolsetId') || undefined;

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
      // Note: Convex v.optional() accepts undefined but not null
      const { runId: cRunId, testNumber: tNum } = await createTestRun({
        inputText: input,
        domain,
        context: { userId: 'test_user', userRole: 'admin' },
        folderId: selectedFolderId ? (selectedFolderId as Id<'folders'>) : undefined,
        generatedScenario,
        toolsetId: options.toolsetId,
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
            toolsetId: options.toolsetId,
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
            // Tool injection provenance
            toolset_id_used: data.toolsetInfo?.toolsetId,
            tool_names_used: data.toolsetInfo?.toolNames,
            tool_token_estimate: data.toolsetInfo?.tokenEstimate,
            toolset_name: data.toolsetInfo?.toolsetName,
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
  }, [createTestRun, updateStatus, updateOutputs, updateStageOutputs, router, selectedFolderId]);

  return (
    <div className="p-6 space-y-6">
      {/* Agent Gauntlet Model */}
      <AgentGauntletModel />

      {/* Input Panel */}
      <InputPanel
        onSubmit={(input, domain, options, generatedScenario) => runPipeline(input, domain, options, generatedScenario)}
        isLoading={isLoading}
        initialInput={initialInput}
        initialDomain={initialDomain}
        initialToolsetId={initialToolsetId}
      />

      {/* Error State */}
      {error && (
        <div className="bg-red-900/20 border border-red-800 rounded-lg p-4">
          <div className="flex items-center gap-2 text-red-300">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="font-medium">Error</span>
          </div>
          <p className="mt-2 text-sm text-red-400">{error}</p>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="bg-blue-900/20 border border-blue-800 rounded-lg p-4">
          <div className="flex items-center gap-2 text-blue-300">
            <div className="animate-spin h-4 w-4 border-2 border-blue-400 border-t-transparent rounded-full" />
            <span className="font-medium">Running pipeline...</span>
          </div>
          <p className="mt-2 text-sm text-blue-400">
            Your test is being processed. You will be redirected to the results page when complete.
          </p>
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-zinc-950 flex items-center justify-center text-zinc-400">Loading...</div>}>
      <HomePageContent />
    </Suspense>
  );
}
