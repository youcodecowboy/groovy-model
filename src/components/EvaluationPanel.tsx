'use client';

import { useState } from 'react';
import type { PipelineRunResult } from '@/lib/pipeline';
import type { EvaluationResult, StageScore } from '@/lib/judge/evaluator';

interface EvaluationPanelProps {
  result?: PipelineRunResult;
  rawInput?: string;
}

const STAGE_ORDER = ['context', 'route', 'interpret', 'assess', 'gaps', 'plan', 'verify'];
const STAGE_LABELS: Record<string, string> = {
  context: 'Context Drafter',
  route: 'Router',
  interpret: 'Interpreter',
  assess: 'Assessment',
  gaps: 'Gap Detector',
  plan: 'Planner',
  verify: 'Verifier',
};

function ScoreBar({ score, label, compact = false }: { score: number; label: string; compact?: boolean }) {
  const getBarColor = (s: number) => {
    if (s >= 80) return 'bg-green-500';
    if (s >= 60) return 'bg-yellow-500';
    if (s >= 40) return 'bg-orange-500';
    return 'bg-red-500';
  };

  return (
    <div className={`flex items-center gap-2 ${compact ? '' : 'mb-1'}`}>
      <span className={`text-zinc-500 ${compact ? 'text-[10px] w-20' : 'text-xs w-24'}`}>{label}</span>
      <div className="flex-1 h-1.5 bg-zinc-700 rounded-full overflow-hidden">
        <div
          className={`h-full ${getBarColor(score)} transition-all duration-500`}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className={`text-zinc-400 ${compact ? 'text-[10px] w-8' : 'text-xs w-10'} text-right`}>{score}</span>
    </div>
  );
}

function StageScoreCard({ stage, scores, isExpanded, onToggle }: {
  stage: string;
  scores: StageScore;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const avgScore = Math.round((scores.accuracy + scores.completeness + scores.relevance) / 3);

  const getStatusColor = (s: number) => {
    if (s >= 80) return 'border-green-700 bg-green-900/20';
    if (s >= 60) return 'border-yellow-700 bg-yellow-900/20';
    if (s >= 40) return 'border-orange-700 bg-orange-900/20';
    return 'border-red-700 bg-red-900/20';
  };

  const getStatusBadge = (s: number) => {
    if (s >= 80) return { text: 'Good', color: 'bg-green-900/50 text-green-400' };
    if (s >= 60) return { text: 'Fair', color: 'bg-yellow-900/50 text-yellow-400' };
    if (s >= 40) return { text: 'Needs Work', color: 'bg-orange-900/50 text-orange-400' };
    return { text: 'Failing', color: 'bg-red-900/50 text-red-400' };
  };

  const badge = getStatusBadge(avgScore);

  return (
    <div className={`border rounded-lg overflow-hidden ${getStatusColor(avgScore)}`}>
      <div
        className="flex items-center justify-between p-3 cursor-pointer hover:bg-zinc-800/30"
        onClick={onToggle}
      >
        <div className="flex items-center gap-2">
          <span className="font-medium text-zinc-200 text-sm">
            {STAGE_LABELS[stage] || stage}
          </span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded ${badge.color}`}>
            {badge.text}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-lg font-bold text-zinc-100">{avgScore}</span>
          <span className="text-zinc-600 text-xs">{isExpanded ? '▼' : '▶'}</span>
        </div>
      </div>

      {isExpanded && (
        <div className="px-3 pb-3 space-y-2 border-t border-zinc-800">
          <div className="pt-2 space-y-1">
            <ScoreBar score={scores.accuracy} label="Accuracy" compact />
            <ScoreBar score={scores.completeness} label="Completeness" compact />
            <ScoreBar score={scores.relevance} label="Relevance" compact />
          </div>
          {scores.notes && (
            <div className="p-2 bg-zinc-800/50 rounded text-xs text-zinc-400 mt-2">
              <span className="text-zinc-500 font-medium">Analysis: </span>
              {scores.notes}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function EvaluationPanel({ result, rawInput }: EvaluationPanelProps) {
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedStages, setExpandedStages] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<'stages' | 'feedback' | 'suggestions'>('stages');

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
          options: {
            model: 'gpt-4o',
            contextOptions: {
              includeDomainKnowledge: true,
            },
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to evaluate');
      }

      setEvaluation(data);
      // Auto-expand failing stages
      const failing = new Set<string>();
      Object.entries(data.stageScores).forEach(([stage, scores]) => {
        if (scores) {
          const avg = ((scores as StageScore).accuracy + (scores as StageScore).completeness + (scores as StageScore).relevance) / 3;
          if (avg < 70) failing.add(stage);
        }
      });
      setExpandedStages(failing);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate');
    } finally {
      setIsEvaluating(false);
    }
  };

  const toggleStage = (stage: string) => {
    setExpandedStages(prev => {
      const next = new Set(prev);
      if (next.has(stage)) {
        next.delete(stage);
      } else {
        next.add(stage);
      }
      return next;
    });
  };

  const getScoreBg = (score: number) => {
    if (score >= 80) return 'from-green-600 to-green-500';
    if (score >= 60) return 'from-yellow-600 to-yellow-500';
    if (score >= 40) return 'from-orange-600 to-orange-500';
    return 'from-red-600 to-red-500';
  };

  const getScoreLabel = (score: number) => {
    if (score >= 90) return 'Excellent';
    if (score >= 80) return 'Good';
    if (score >= 70) return 'Acceptable';
    if (score >= 60) return 'Needs Work';
    if (score >= 40) return 'Poor';
    return 'Failing';
  };

  const stagesWithScores = evaluation
    ? STAGE_ORDER.filter(stage => evaluation.stageScores[stage as keyof typeof evaluation.stageScores])
    : [];

  const failingStages = evaluation
    ? stagesWithScores.filter(stage => {
        const scores = evaluation.stageScores[stage as keyof typeof evaluation.stageScores];
        if (!scores) return false;
        const avg = (scores.accuracy + scores.completeness + scores.relevance) / 3;
        return avg < 60;
      })
    : [];

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Quality Evaluation
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Judge output quality with per-stage scoring
          </p>
        </div>
        <div className="flex items-center gap-2">
          {evaluation && failingStages.length > 0 && (
            <span className="px-2 py-0.5 text-[10px] bg-red-900/50 text-red-400 rounded">
              {failingStages.length} failing
            </span>
          )}
          <span className="px-2 py-0.5 text-[10px] bg-blue-900 text-blue-300 rounded">
            GPT-4o Judge
          </span>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-900/20 border border-red-800 rounded text-sm text-red-400">
          {error}
        </div>
      )}

      {!evaluation ? (
        <div className="space-y-3">
          <button
            onClick={handleEvaluate}
            disabled={!result || isEvaluating}
            className="w-full px-4 py-3 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isEvaluating ? (
              <span className="flex items-center justify-center gap-2">
                <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                Evaluating...
              </span>
            ) : (
              'Run Evaluation'
            )}
          </button>

          {!result && (
            <p className="text-xs text-zinc-500 text-center">
              Run a pipeline first to evaluate the results
            </p>
          )}

          {result && !isEvaluating && (
            <p className="text-xs text-zinc-500 text-center">
              Scores accuracy, completeness, and relevance of each stage
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Overall Score */}
          <div className={`p-4 rounded-lg bg-gradient-to-r ${getScoreBg(evaluation.overallScore)}`}>
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-white/70 uppercase tracking-wide">
                  Overall Score
                </span>
                <p className="text-lg font-bold text-white mt-0.5">
                  {getScoreLabel(evaluation.overallScore)}
                </p>
              </div>
              <span className="text-5xl font-bold text-white">
                {evaluation.overallScore}
              </span>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 border-b border-zinc-800">
            {[
              { id: 'stages' as const, label: 'Stage Scores', count: stagesWithScores.length },
              { id: 'feedback' as const, label: 'Feedback' },
              { id: 'suggestions' as const, label: 'Suggestions', count: evaluation.suggestions.length },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-400'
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
            {activeTab === 'stages' && (
              <div className="space-y-2">
                {stagesWithScores.length === 0 ? (
                  <div className="text-center py-8 text-zinc-500">
                    No stage scores available
                  </div>
                ) : (
                  stagesWithScores.map(stage => (
                    <StageScoreCard
                      key={stage}
                      stage={stage}
                      scores={evaluation.stageScores[stage as keyof typeof evaluation.stageScores]!}
                      isExpanded={expandedStages.has(stage)}
                      onToggle={() => toggleStage(stage)}
                    />
                  ))
                )}
              </div>
            )}

            {activeTab === 'feedback' && (
              <div className="p-4 bg-zinc-800/50 rounded-lg">
                <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap">
                  {evaluation.feedback}
                </p>
              </div>
            )}

            {activeTab === 'suggestions' && (
              <div className="space-y-2">
                {evaluation.suggestions.length === 0 ? (
                  <div className="text-center py-8 text-zinc-500">
                    No suggestions - looking good!
                  </div>
                ) : (
                  evaluation.suggestions.map((suggestion, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-3 bg-zinc-800/50 rounded-lg"
                    >
                      <span className="text-yellow-500 text-sm">💡</span>
                      <p className="text-sm text-zinc-300">{suggestion}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Re-evaluate button */}
          <button
            onClick={handleEvaluate}
            disabled={isEvaluating}
            className="w-full px-3 py-2 border border-zinc-700 text-zinc-300 text-xs font-medium rounded hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isEvaluating ? 'Re-evaluating...' : 'Re-evaluate'}
          </button>

          {/* Metadata */}
          <div className="text-[10px] text-zinc-500 flex items-center justify-between pt-2 border-t border-zinc-800">
            <span>Evaluated at {new Date(evaluation.evaluatedAt).toLocaleString()}</span>
            <span>Model: {evaluation.judgeModel}</span>
          </div>
        </div>
      )}
    </div>
  );
}
