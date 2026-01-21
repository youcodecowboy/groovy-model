'use client';

import { StageCard, type StageStatus } from './StageCard';
import type { PipelineRunResult } from '@/lib/pipeline';

const STAGES = [
  { name: 'Context Drafter', icon: '🔧', stage: 'context', inputContract: 'RawInput', outputContract: 'ContextPack.v1' },
  { name: 'Router', icon: '🔀', stage: 'route', inputContract: 'ContextPack.v1', outputContract: 'RouterOutput.v1' },
  { name: 'Interpreter', icon: '🧠', stage: 'interpret', inputContract: 'ContextPack.v1', outputContract: 'IntentSpec.v1' },
  { name: 'Critic', icon: '📊', stage: 'assess', inputContract: 'IntentSpec.v1', outputContract: 'AssessmentReport.v1' },
  { name: 'Gap Detector', icon: '🔍', stage: 'gaps', inputContract: 'AssessmentReport.v1', outputContract: 'GapReport.v1' },
  { name: 'User Prompter', icon: '❓', stage: 'prompt', inputContract: 'GapReport.v1', outputContract: 'UserQuestions.v1' },
  { name: 'Planner', icon: '📋', stage: 'plan', inputContract: 'IntentSpec.v1 + Tools', outputContract: 'ActionPlan.v1' },
  { name: 'Verifier', icon: '✅', stage: 'verify', inputContract: 'ActionPlan.v1', outputContract: 'VerificationReport.v1' },
];

export interface PipelineViewProps {
  result?: PipelineRunResult;
  currentStage?: string;
  isRunning?: boolean;
}

export function PipelineView({ result, currentStage, isRunning }: PipelineViewProps) {
  const getStageStatus = (stage: string): StageStatus => {
    if (!result) {
      if (isRunning && stage === 'context') return 'running';
      return 'pending';
    }
    const checkpoint = result.checkpoints.find((c) => c.stage === stage);
    if (checkpoint) {
      if (checkpoint.decision === 'proceed') return 'passed';
      if (checkpoint.decision === 'proceed_with_gaps') return 'passed_with_gaps';
      if (checkpoint.decision === 'loop_back') return 'failed';
      if (checkpoint.decision === 'ask_user') return 'needs_input';
    }
    if (currentStage === stage && isRunning) return 'running';
    if (stage === 'context' && result.contextPack) return 'passed';
    if (stage === 'route' && (result as any).routerOutput) return 'passed';
    if (stage === 'interpret' && result.intentSpec) return 'passed';
    if (stage === 'assess' && result.assessmentReport) return 'passed';
    if (stage === 'gaps' && result.gapReport) {
      // Check if pipeline completed with gaps
      if (result.pipelineMetadata?.completedWithGaps) return 'passed_with_gaps';
      return 'passed';
    }
    if (stage === 'prompt' && result.userQuestions) {
      // If pipeline completed with gaps, show as passed_with_gaps
      if (result.pipelineMetadata?.completedWithGaps) return 'passed_with_gaps';
      return 'needs_input';
    }
    if (stage === 'plan' && result.actionPlan) return 'passed';
    if (stage === 'verify' && result.verificationReport) {
      return result.status === 'awaiting_approval' ? 'needs_approval' : 'passed';
    }
    return 'pending';
  };

  const getStageOutput = (stage: string): unknown => {
    if (!result) return undefined;
    // Check checkpoint first for output with reasoning
    const checkpoint = result.checkpoints.find((c) => c.stage === stage);
    if (checkpoint?.output) {
      return checkpoint.output;
    }
    switch (stage) {
      case 'context': return result.contextPack;
      case 'route': return (result as any).routerOutput;
      case 'interpret': return result.intentSpec;
      case 'assess': return result.assessmentReport;
      case 'gaps': return result.gapReport;
      case 'prompt': return result.userQuestions;
      case 'plan': return result.actionPlan;
      case 'verify': return result.verificationReport;
      default: return undefined;
    }
  };

  const getStageInput = (stage: string): unknown => {
    if (!result) return undefined;
    switch (stage) {
      case 'context':
        // First stage input is the raw user input + context
        return result.contextPack ? {
          rawInput: result.contextPack.raw_input,
          domain: result.contextPack.domain,
          userContext: result.contextPack.user_context,
        } : undefined;
      case 'route':
        return result.contextPack;
      case 'interpret':
        return result.contextPack;
      case 'assess':
        return result.intentSpec;
      case 'gaps':
        return result.assessmentReport;
      case 'prompt':
        return result.gapReport;
      case 'plan':
        return { intentSpec: result.intentSpec, gapReport: result.gapReport };
      case 'verify':
        return result.actionPlan;
      default:
        return undefined;
    }
  };

  const getStageMetrics = (stage: string) => {
    const checkpoint = result?.checkpoints.find((c) => c.stage === stage);
    return checkpoint ? {
      durationMs: checkpoint.duration_ms,
      tokenCount: checkpoint.token_count,
      modelId: checkpoint.model_id,
      decisionReason: checkpoint.decision_reason,
    } : undefined;
  };

  return (
    <div className="space-y-2">
      {STAGES.map((stageConfig, index) => (
        <div key={stageConfig.stage}>
          <StageCard
            name={stageConfig.name}
            icon={stageConfig.icon}
            stage={stageConfig.stage}
            inputContract={stageConfig.inputContract}
            outputContract={stageConfig.outputContract}
            status={getStageStatus(stageConfig.stage)}
            metrics={getStageMetrics(stageConfig.stage)}
            input={getStageInput(stageConfig.stage)}
            output={getStageOutput(stageConfig.stage)}
          />
          {index < STAGES.length - 1 && <div className="flex justify-center py-1"><div className="w-px h-4 bg-zinc-300 dark:bg-zinc-600" /></div>}
        </div>
      ))}
    </div>
  );
}
