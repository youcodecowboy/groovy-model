import { z } from 'zod';

// Stage confidence - tracks how confident the agent is in its output
export const StageConfidenceSchema = z.object({
  score: z.number().min(0).max(1),     // 0-1 confidence score
  reasoning: z.string(),                // Why this confidence level
  flaggedItems: z.array(z.string()),    // Items that reduced confidence
  contextFactors: z.object({
    available: z.array(z.string()),     // Context that was available
    missing: z.array(z.string()),       // Context that was missing
    assumed: z.array(z.string()),       // Context that was assumed
  }).optional(),
});

export type StageConfidence = z.infer<typeof StageConfidenceSchema>;

// Missing context item - details about what context is missing
export const MissingContextItemSchema = z.object({
  field: z.string(),                    // What field/info is missing
  reason: z.string(),                   // Why it's needed
  impact: z.enum(['low', 'medium', 'high']),  // How much it affects output
  wouldHelpWith: z.string(),            // What it would improve
});

export type MissingContextItem = z.infer<typeof MissingContextItemSchema>;

// Flagged assumption - an assumption the system made
export const FlaggedAssumptionSchema = z.object({
  assumption: z.string(),               // What was assumed
  confidence: z.number().min(0).max(1), // How confident in this assumption
  source: z.enum([
    'domain_knowledge',                 // Based on domain patterns
    'user_history',                     // Based on user's past behavior
    'template',                         // Based on standard template
    'inference',                        // Inferred from context
  ]),
  verificationNeeded: z.boolean(),      // Should user verify this?
});

export type FlaggedAssumption = z.infer<typeof FlaggedAssumptionSchema>;

// Unasked question - a question that could have been asked
export const UnaskedQuestionSchema = z.object({
  question: z.string(),                 // The question text
  reason: z.string(),                   // Why it wasn't asked (non-blocking)
  wouldImprove: z.string(),             // What asking would improve
});

export type UnaskedQuestion = z.infer<typeof UnaskedQuestionSchema>;

// Complete context gap analysis
export const ContextGapAnalysisSchema = z.object({
  missingContext: z.array(MissingContextItemSchema),
  flaggedAssumptions: z.array(FlaggedAssumptionSchema),
  contextNeededForFullConfidence: z.array(z.string()),
  questionsNotAsked: z.array(UnaskedQuestionSchema),
  overallConfidenceImpact: z.enum(['minimal', 'moderate', 'significant']),
});

export type ContextGapAnalysis = z.infer<typeof ContextGapAnalysisSchema>;

// Per-stage confidence tracking for the entire pipeline
export interface PipelineConfidenceReport {
  stages: {
    context?: StageConfidence;
    interpret?: StageConfidence;
    assess?: StageConfidence;
    gaps?: StageConfidence;
    prompt?: StageConfidence;
    plan?: StageConfidence;
    verify?: StageConfidence;
  };
  overall: {
    score: number;            // Aggregate confidence score
    lowestStage: string;      // Which stage had lowest confidence
    criticalFlags: string[];  // Items that significantly reduced confidence
  };
  contextAnalysis?: ContextGapAnalysis;
}

// Helper to calculate overall confidence from stage confidences
export function calculateOverallConfidence(
  stages: PipelineConfidenceReport['stages']
): PipelineConfidenceReport['overall'] {
  const stageScores = Object.entries(stages)
    .filter(([, conf]) => conf !== undefined)
    .map(([name, conf]) => ({ name, score: conf!.score }));

  if (stageScores.length === 0) {
    return {
      score: 0,
      lowestStage: 'none',
      criticalFlags: [],
    };
  }

  const overall = stageScores.reduce((sum, s) => sum + s.score, 0) / stageScores.length;
  const lowest = stageScores.reduce((min, s) => s.score < min.score ? s : min, stageScores[0]);

  const criticalFlags = Object.values(stages)
    .filter((conf): conf is StageConfidence => conf !== undefined)
    .flatMap(conf => conf.flaggedItems)
    .filter((item, i, arr) => arr.indexOf(item) === i); // dedupe

  return {
    score: Math.round(overall * 100) / 100,
    lowestStage: lowest.name,
    criticalFlags,
  };
}
