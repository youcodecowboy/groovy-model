/**
 * Contract Router Agent
 *
 * Pipeline stage that routes user input to the appropriate contract type.
 * Runs after ContextBuilder, before Interpreter.
 *
 * Uses a cheap-first approach:
 * 1. Pattern matching + heuristic scoring (cheap)
 * 2. Optional embedding similarity (medium cost)
 * 3. Optional LLM fallback (expensive, only if ambiguous)
 */

import type { ContextPack } from '../contracts/context-pack';
import type { Checkpoint, PipelineStage } from '../contracts';
import { getContractSpec, getContractSpecAsPrompt } from '../contracts/registry';
import type { MinimalContractSpec } from '../contracts/registry';
import { routeContract, type RoutingResult, type RoutingOptions } from '../router';
import { generateId } from './base-agent';

/**
 * Router output - includes routing decision and contract spec for injection
 */
export interface RouterOutput {
  /** The routing decision */
  routing: RoutingResult;

  /** The contract spec for the primary contract type (for injection) */
  contractSpec: MinimalContractSpec | null;

  /** The contract spec formatted as prompt text */
  contractSpecPrompt: string;

  /** Enriched context pack with routing info */
  enrichedContextPack: ContextPack & {
    routedContractType: string;
    routedDomain: string;
    routingConfidence: number;
  };
}

/**
 * Router agent configuration
 */
export interface RouterAgentConfig {
  /** Skip LLM fallback even if confidence is low */
  skipLlmFallback?: boolean;

  /** Skip embedding similarity boost */
  skipEmbeddings?: boolean;

  /** Confidence threshold for accepting routing without fallback */
  confidenceThreshold?: number;

  /** Include examples in contract spec prompt */
  includeExamplesInSpec?: boolean;
}

/**
 * Contract Router Agent
 *
 * This is a lightweight "agent" that doesn't call LLMs by default.
 * It uses pattern matching and scoring to route to the right contract type.
 */
export class ContractRouterAgent {
  readonly name = 'ContractRouter';
  readonly stage: PipelineStage = 'route';

  private config: RouterAgentConfig;

  constructor(config: RouterAgentConfig = {}) {
    this.config = {
      skipLlmFallback: true, // Default to no LLM for speed
      skipEmbeddings: true, // Default to no embeddings (stub not implemented)
      includeExamplesInSpec: true,
      ...config,
    };
  }

  /**
   * Execute routing on a context pack
   */
  async execute(contextPack: ContextPack): Promise<RouterOutput> {
    const routingOptions: RoutingOptions = {
      skipLlmFallback: this.config.skipLlmFallback,
      skipEmbeddings: this.config.skipEmbeddings,
      confidenceThreshold: this.config.confidenceThreshold,
      forceDomain: contextPack.domain as any,
    };

    // Run the router
    const routing = await routeContract(contextPack, routingOptions);

    // Get the contract spec for the primary contract type
    const contractSpec = getContractSpec({
      contractType: routing.primary.contractType,
      domain: routing.primary.domain,
      includeExamples: this.config.includeExamplesInSpec,
    });

    // Get formatted prompt for injection
    const contractSpecPrompt = getContractSpecAsPrompt({
      contractType: routing.primary.contractType,
      domain: routing.primary.domain,
      includeExamples: this.config.includeExamplesInSpec,
    });

    // Create enriched context pack
    const enrichedContextPack = {
      ...contextPack,
      routedContractType: routing.primary.contractType,
      routedDomain: routing.primary.domain,
      routingConfidence: routing.primary.confidence,
    };

    return {
      routing,
      contractSpec,
      contractSpecPrompt,
      enrichedContextPack,
    };
  }

  /**
   * Execute with retry and checkpoint generation
   */
  async executeWithRetry(
    contextPack: ContextPack,
    runId: string
  ): Promise<{
    success: boolean;
    output?: RouterOutput;
    error?: string;
    checkpoint: Checkpoint;
  }> {
    const startTime = Date.now();

    try {
      const output = await this.execute(contextPack);
      const durationMs = Date.now() - startTime;

      // Build checkpoint
      const checkpoint = this.buildCheckpoint(runId, output, durationMs);

      return {
        success: true,
        output,
        checkpoint,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Routing failed';
      const durationMs = Date.now() - startTime;

      return {
        success: false,
        error: errorMessage,
        checkpoint: this.buildErrorCheckpoint(runId, errorMessage, durationMs),
      };
    }
  }

  /**
   * Build checkpoint for successful routing
   */
  private buildCheckpoint(runId: string, output: RouterOutput, durationMs: number): Checkpoint {
    const routing = output.routing;

    return {
      checkpoint_id: generateId('cp'),
      created_at: new Date().toISOString(),
      run_id: runId,
      stage: 'route',
      input_contract: 'ContextPack.v1',
      output_contract: 'RouterOutput.v1',
      output: {
        // Summarized routing info for checkpoint
        primary: {
          contractType: routing.primary.contractType,
          domain: routing.primary.domain,
          confidence: routing.primary.confidence,
        },
        candidates: routing.candidates.slice(0, 3).map((c) => ({
          contractType: c.contractType,
          domain: c.domain,
          score: c.score,
          topReasons: c.reasons.slice(0, 2).map((r) => r.description),
        })),
        ambiguous: routing.ambiguous,
        fallbackNeeded: routing.fallbackNeeded,
        llmFallbackUsed: routing.llmFallbackUsed,
        stagesUsed: routing.meta.stagesUsed,
      },
      validation: {
        schema_valid: true,
        confidence_threshold_met: routing.primary.confidence >= (this.config.confidenceThreshold || 0.6),
        required_fields_present: true,
      },
      decision: routing.fallbackNeeded ? 'review' : 'proceed',
      decision_reason: routing.fallbackNeeded
        ? `Low confidence routing (${routing.primary.confidence.toFixed(2)}), fallback recommended`
        : `Routed to ${routing.primary.contractType} with ${routing.primary.confidence.toFixed(2)} confidence`,
      duration_ms: durationMs,
      token_count: 0, // No LLM tokens used in default mode
    };
  }

  /**
   * Build checkpoint for routing error
   */
  private buildErrorCheckpoint(runId: string, errorMessage: string, durationMs: number): Checkpoint {
    return {
      checkpoint_id: generateId('cp'),
      created_at: new Date().toISOString(),
      run_id: runId,
      stage: 'route',
      input_contract: 'ContextPack.v1',
      output_contract: 'RouterOutput.v1',
      output: null,
      validation: {
        schema_valid: false,
        confidence_threshold_met: false,
        required_fields_present: false,
      },
      decision: 'abort',
      decision_reason: errorMessage,
      duration_ms: durationMs,
      error: {
        code: 'ROUTING_FAILED',
        message: errorMessage,
      },
    };
  }

  /**
   * Check if routing result indicates the interpreter should ask for clarification
   */
  static shouldAskForClarification(routing: RoutingResult): boolean {
    return routing.ambiguous || routing.fallbackNeeded;
  }

  /**
   * Get the routing confidence level
   */
  static getConfidenceLevel(
    confidence: number
  ): 'high' | 'medium' | 'low' {
    if (confidence >= 0.8) return 'high';
    if (confidence >= 0.5) return 'medium';
    return 'low';
  }
}
