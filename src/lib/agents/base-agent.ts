import { jsonCompletion, type ChatMessage } from '../together/client';
import type { Checkpoint, CheckpointDecision, PipelineStage } from '../contracts';
import { EntityDetector } from '../knowledge/entity-detector';
import type { KnowledgePackage, EntityContract, ContextDocument } from '../knowledge/types';

export function generateId(prefix: string = ''): string {
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 9);
  return prefix ? `${prefix}_${timestamp}_${randomPart}` : `${timestamp}_${randomPart}`;
}

export interface AgentConfig {
  modelId?: string;
  temperature?: number;
  maxTokens?: number;
  maxRetries?: number;
}

// Knowledge injection functions (to be provided by orchestrator)
export interface KnowledgeFunctions {
  getContractsByTypes: (entityTypes: string[]) => Promise<EntityContract[]>;
  getContextsByDomain: (domain: string, maxTokens?: number) => Promise<ContextDocument[]>;
}

export interface AgentResult<T> {
  data: T;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
  };
  duration_ms: number;
  knowledgeInjected?: {
    contracts: string[];
    contexts: string[];
    tokens: number;
  };
}

// Result type expected by the orchestrator
export interface ExecutionResult<T> {
  success: boolean;
  output?: T;
  error?: string;
  checkpoint: Checkpoint;
}

export abstract class BaseAgent<TInput, TOutput> {
  protected config: AgentConfig;
  protected entityDetector: EntityDetector = new EntityDetector();
  protected knowledgeFunctions?: KnowledgeFunctions;

  // Subclasses should define these
  readonly name: string = 'BaseAgent';
  readonly stage: PipelineStage = 'context';

  constructor(config: AgentConfig = {}) {
    this.config = {
      maxRetries: 3,
      ...config,
    };
  }

  // Set knowledge functions (called by orchestrator)
  setKnowledgeFunctions(fns: KnowledgeFunctions): void {
    this.knowledgeFunctions = fns;
  }

  abstract getSystemPrompt(): string;

  // Override to enable knowledge injection for this agent
  protected shouldInjectKnowledge(): boolean {
    return false; // Subclasses opt-in
  }

  // Override to extract domain from input
  protected extractDomain(input: TInput): string {
    if (typeof input === 'object' && input !== null) {
      if ('domain' in input) return String((input as any).domain);
      if ('contextPack' in input && (input as any).contextPack?.domain) {
        return String((input as any).contextPack.domain);
      }
    }
    return 'multi';
  }

  // Override this to customize how input is formatted for the LLM
  formatInput(input: TInput): string {
    // Default: try calling buildPrompt if it exists, otherwise JSON stringify
    if ('buildPrompt' in this && typeof (this as any).buildPrompt === 'function') {
      return (this as any).buildPrompt(input);
    }
    return JSON.stringify(input, null, 2);
  }

  // Override this to customize how output is parsed from the LLM
  parseOutput(raw: unknown): TOutput {
    // Default: return raw as-is (assumes jsonCompletion already parsed it)
    return raw as TOutput;
  }

  // Build knowledge context for injection
  protected async buildKnowledgeContext(
    input: TInput,
    maxTokens: number = 3000
  ): Promise<{ context: string; summary: { contracts: string[]; contexts: string[]; tokens: number } } | null> {
    if (!this.shouldInjectKnowledge() || !this.knowledgeFunctions) {
      return null;
    }

    const inputStr = this.formatInput(input);
    const domain = this.extractDomain(input);
    const detectedEntities = this.entityDetector.detectTypes(inputStr, domain);

    const parts: string[] = [];
    const contractNames: string[] = [];
    const contextIds: string[] = [];
    let totalTokens = 0;

    // Budget: 60% for contracts, 40% for context docs
    const contractBudget = Math.floor(maxTokens * 0.6);
    const contextBudget = Math.floor(maxTokens * 0.4);

    // Load entity contracts
    if (detectedEntities.length > 0) {
      try {
        const contracts = await this.knowledgeFunctions.getContractsByTypes(detectedEntities);
        if (contracts.length > 0) {
          parts.push('## Entity Schemas\n');
          let contractTokens = 0;
          for (const contract of contracts) {
            const tokens = contract.tokenCount || Math.ceil(contract.compactDescription.length / 4);
            if (contractTokens + tokens <= contractBudget) {
              parts.push(`### ${contract.entityType}`);
              parts.push(contract.compactDescription);
              parts.push(`**Required:** ${contract.schema.required.join(', ')}\n`);
              contractNames.push(contract.entityType);
              contractTokens += tokens;
            }
          }
          totalTokens += contractTokens;
        }
      } catch (error) {
        console.warn('Failed to load entity contracts:', error);
      }
    }

    // Load context documents
    try {
      const contexts = await this.knowledgeFunctions.getContextsByDomain(domain, contextBudget);
      if (contexts.length > 0) {
        parts.push('## Domain Context\n');
        let contextTokens = 0;
        for (const ctx of contexts) {
          const tokens = ctx.tokenCount || Math.ceil(ctx.content.length / 4);
          if (contextTokens + tokens <= contextBudget) {
            parts.push(`### ${ctx.title}`);
            parts.push(ctx.content);
            parts.push('');
            contextIds.push(ctx.documentId);
            contextTokens += tokens;
          }
        }
        totalTokens += contextTokens;
      }
    } catch (error) {
      console.warn('Failed to load context documents:', error);
    }

    if (parts.length === 0) {
      return null;
    }

    return {
      context: parts.join('\n'),
      summary: {
        contracts: contractNames,
        contexts: contextIds,
        tokens: totalTokens,
      },
    };
  }

  async execute(input: TInput): Promise<AgentResult<TOutput>> {
    const startTime = Date.now();

    // Build system prompt with optional knowledge injection
    let systemPrompt = this.getSystemPrompt();
    let knowledgeSummary: { contracts: string[]; contexts: string[]; tokens: number } | undefined;

    const knowledge = await this.buildKnowledgeContext(input);
    if (knowledge) {
      // Inject knowledge before the main system prompt for better caching
      systemPrompt = `# Knowledge Base\n\n${knowledge.context}\n\n---\n\n${systemPrompt}`;
      knowledgeSummary = knowledge.summary;
    }

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: this.formatInput(input) },
    ];

    const result = await jsonCompletion<unknown>(messages, {
      model: this.config.modelId,
      temperature: this.config.temperature,
      maxTokens: this.config.maxTokens,
    });

    return {
      data: this.parseOutput(result.data),
      usage: result.usage,
      duration_ms: Date.now() - startTime,
      knowledgeInjected: knowledgeSummary,
    };
  }

  async executeWithRetry(input: TInput, runId?: string): Promise<ExecutionResult<TOutput>> {
    let lastError: Error | null = null;
    const maxRetries = this.config.maxRetries || 3;
    const startTime = Date.now();

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const result = await this.execute(input);
        return {
          success: true,
          output: result.data,
          checkpoint: this.buildCheckpoint(runId || generateId('run'), result, 'proceed'),
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        if (attempt < maxRetries - 1) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
    }

    const errorMessage = lastError?.message || 'Max retries exceeded';
    return {
      success: false,
      error: errorMessage,
      checkpoint: this.buildErrorCheckpoint(runId || generateId('run'), errorMessage, Date.now() - startTime),
    };
  }

  private buildCheckpoint(
    runId: string,
    result: AgentResult<TOutput>,
    decision: CheckpointDecision
  ): Checkpoint {
    return {
      checkpoint_id: generateId('cp'),
      created_at: new Date().toISOString(),
      run_id: runId,
      stage: this.stage,
      input_contract: 'input',
      output_contract: 'output',
      output: result.data,
      validation: {
        schema_valid: true,
        confidence_threshold_met: true,
        required_fields_present: true,
      },
      decision,
      decision_reason: `${this.name} completed successfully`,
      duration_ms: result.duration_ms,
      token_count: result.usage.prompt_tokens + result.usage.completion_tokens,
    };
  }

  private buildErrorCheckpoint(runId: string, errorMessage: string, durationMs: number): Checkpoint {
    return {
      checkpoint_id: generateId('cp'),
      created_at: new Date().toISOString(),
      run_id: runId,
      stage: this.stage,
      input_contract: 'input',
      output_contract: 'output',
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
        code: 'EXECUTION_FAILED',
        message: errorMessage,
      },
    };
  }
}
