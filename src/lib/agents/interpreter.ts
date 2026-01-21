import { z } from 'zod';
import { BaseAgent, generateId, type AgentConfig } from './base-agent';
import {
  InterpreterOutputSchema,
  type InterpreterOutput,
  type ContextPack,
  type PipelineStage,
  type ContractDraft,
} from '../contracts';
import { INTERPRETER_SYSTEM_PROMPT } from '../prompts/interpreter';
import type { ContextBundle } from '../context/types';

// Extended ContextPack that may include routing info
interface EnrichedContextPack extends ContextPack {
  routedContractType?: string;
  routedDomain?: string;
  routingConfidence?: number;
}

// Interpreter input can include a pre-assembled context bundle
export interface InterpreterInput {
  contextPack: ContextPack | EnrichedContextPack;
  contextBundle?: ContextBundle;
}

export class InterpreterAgent extends BaseAgent<InterpreterInput | ContextPack, InterpreterOutput> {
  readonly name = 'Interpreter';
  readonly stage: PipelineStage = 'interpret';
  readonly inputContract = 'ContextPack.v1';
  readonly outputContract = 'InterpreterOutput.v1';

  constructor(config: AgentConfig = {}) {
    super({
      temperature: 0.5, // Balanced between creativity and consistency
      ...config,
    });
  }

  // Enable knowledge injection for interpreter
  protected shouldInjectKnowledge(): boolean {
    return true;
  }

  // Extract domain from input (handles both formats)
  protected extractDomain(input: InterpreterInput | ContextPack): string {
    const contextPack = 'contextPack' in input ? input.contextPack : input;
    return contextPack.domain || 'multi';
  }

  getSystemPrompt(): string {
    return INTERPRETER_SYSTEM_PROMPT;
  }

  buildPrompt(input: InterpreterInput | ContextPack): string {
    // Handle both old (ContextPack) and new (InterpreterInput) formats
    const contextPack = 'contextPack' in input ? input.contextPack : input;
    const contextBundle = 'contextBundle' in input ? input.contextBundle : undefined;
    const enrichedInput = contextPack as EnrichedContextPack;

    const parts: string[] = [];

    // Use centralized context bundle if available (preferred)
    if (contextBundle && contextBundle.combinedText) {
      parts.push('## Knowledge Context');
      parts.push('');
      parts.push(contextBundle.combinedText);
      parts.push('');
      if (contextBundle.routing) {
        parts.push(
          `Routing confidence: ${((contextBundle.routing.confidence || 0) * 100).toFixed(0)}%`
        );
        parts.push('');
      }
    }

    parts.push(
      '## ContextPack Input',
      '',
      '```json',
      JSON.stringify(contextPack, null, 2),
      '```',
      '',
      '## Instructions',
      '',
      'Parse this context into ContractDraft artifacts.'
    );

    // Add contract-specific guidance if routed (from bundle or enriched input)
    const contractType = contextBundle?.routing?.contractType || enrichedInput.routedContractType;
    const domain = contextBundle?.routing?.domain || enrichedInput.routedDomain || contextPack.domain;
    const confidence = contextBundle?.routing?.confidence || enrichedInput.routingConfidence || 0;

    if (contractType) {
      parts.push(
        `The router has identified this as a "${contractType}" intent.`,
        'Use the contract schema above to extract slot values.',
        ''
      );
    }

    parts.push(
      `Use interpreterId format: "int_${generateId()}"`,
      `Use assumptionId format: "asm_<uuid>"`,
      `Use questionId format: "q_<uuid>"`,
      `Set timestamp to: "${new Date().toISOString()}"`,
      '',
      'Echo routing info:',
      `- contractType: "${contractType || 'unknown'}"`,
      `- domain: "${domain || 'multi'}"`,
      `- confidence: ${confidence}`,
      '',
      'Key principles:',
      '1. Fill slot values from the user input',
      '2. Make assumptions explicit when inferring values',
      '3. Only ask blocking questions when required slots cannot be filled',
      '4. Track evidence for each extracted value',
      '',
      'Respond with ONLY the JSON object matching the InterpreterOutput schema, no other text.'
    );

    return parts.join('\n');
  }

  getOutputSchema(): z.ZodSchema<InterpreterOutput> {
    return InterpreterOutputSchema;
  }

  /**
   * Check if any draft needs user clarification
   */
  static needsUserInput(output: InterpreterOutput): boolean {
    return output.contractDrafts.some(
      (draft) => draft.openQuestions.some((q) => q.priority === 'blocking')
    );
  }

  /**
   * Get all blocking questions from all drafts
   */
  static getBlockingQuestions(output: InterpreterOutput): ContractDraft['openQuestions'] {
    return output.contractDrafts.flatMap((draft) =>
      draft.openQuestions.filter((q) => q.priority === 'blocking')
    );
  }

  /**
   * Check if all drafts are ready for validation/planning
   */
  static isReadyForPlanning(output: InterpreterOutput): boolean {
    return output.contractDrafts.every(
      (draft) => !draft.openQuestions.some((q) => q.priority === 'blocking')
    );
  }

  /**
   * Get drafts that have all required information
   */
  static getReadyDrafts(output: InterpreterOutput): ContractDraft[] {
    return output.contractDrafts.filter(
      (draft) => !draft.openQuestions.some((q) => q.priority === 'blocking')
    );
  }

  /**
   * Get drafts that still need clarification
   */
  static getPendingDrafts(output: InterpreterOutput): ContractDraft[] {
    return output.contractDrafts.filter((draft) =>
      draft.openQuestions.some((q) => q.priority === 'blocking')
    );
  }
}
