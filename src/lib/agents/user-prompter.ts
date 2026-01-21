import { z } from 'zod';
import { BaseAgent, type AgentConfig } from './base-agent';
import {
  UserQuestionsSchema,
  type UserQuestions,
  type IntentSpec,
  type ContextPack,
  type GapReport,
  type PipelineStage,
} from '../contracts';
import { USER_PROMPTER_SYSTEM_PROMPT } from '../prompts/user-prompter';

// Input for the User Prompter agent
export interface UserPrompterInput {
  gapReport: GapReport;
  intentSpec: IntentSpec;
  contextPack: ContextPack;
}

export class UserPrompterAgent extends BaseAgent<UserPrompterInput, UserQuestions> {
  readonly name = 'UserPrompter';
  readonly stage: PipelineStage = 'prompt';
  readonly inputContract = 'GapReport.v1 + IntentSpec.v1 + ContextPack.v1';
  readonly outputContract = 'UserQuestions.v1';

  constructor(config: AgentConfig = {}) {
    super({
      temperature: 0.4, // Some creativity for friendly language
      ...config,
    });
  }

  getSystemPrompt(): string {
    return USER_PROMPTER_SYSTEM_PROMPT;
  }

  buildPrompt(input: UserPrompterInput): string {
    const parts: string[] = [
      '## GapReport',
      '',
      '```json',
      JSON.stringify(input.gapReport, null, 2),
      '```',
      '',
      '## IntentSpec (for context)',
      '',
      '```json',
      JSON.stringify(input.intentSpec, null, 2),
      '```',
      '',
      '## ContextPack (for domain/actor context)',
      '',
      '```json',
      JSON.stringify(input.contextPack, null, 2),
      '```',
      '',
      '## Instructions',
      '',
      'Generate clear, user-friendly questions for the identified gaps.',
      `Use question_set_id format: "qs_<uuid>"`,
      `Use question id format: "q_<uuid>"`,
      `Set created_at to: "${new Date().toISOString()}"`,
      `Set intent_id to: "${input.intentSpec.intent_id}"`,
      `Set gap_report_id to: "${input.gapReport.gap_id}"`,
      '',
      'Key principles:',
      '1. Maximum 3 questions - prioritize blocking gaps',
      '2. Use everyday language, avoid jargon',
      '3. Provide helpful options with clear labels',
      '4. Explain why you\'re asking when needed',
      '',
      'Respond with only the JSON UserQuestions object, no other text.',
    ];

    return parts.join('\n');
  }

  getOutputSchema(): z.ZodSchema<UserQuestions> {
    return UserQuestionsSchema;
  }

  /**
   * Get questions that are required (blocking)
   */
  static getRequiredQuestions(questions: UserQuestions): UserQuestions['questions'] {
    return questions.questions.filter(q => q.required);
  }

  /**
   * Get questions that are optional
   */
  static getOptionalQuestions(questions: UserQuestions): UserQuestions['questions'] {
    return questions.questions.filter(q => !q.required);
  }

  /**
   * Check if user can skip all questions
   */
  static canSkipAll(questions: UserQuestions): boolean {
    return questions.can_proceed_without;
  }

  /**
   * Build a summary of what's being asked
   */
  static getSummary(questions: UserQuestions): string {
    const required = questions.questions.filter(q => q.required).length;
    const optional = questions.questions.length - required;

    let summary = '';
    if (required > 0) {
      summary += `${required} required question${required > 1 ? 's' : ''}`;
    }
    if (optional > 0) {
      summary += summary ? `, ${optional} optional` : `${optional} optional question${optional > 1 ? 's' : ''}`;
    }
    if (!summary) {
      summary = 'No questions';
    }

    if (questions.can_proceed_without) {
      summary += ' (can skip)';
    }

    return summary;
  }

  /**
   * Validate a user's answer against question requirements
   */
  static validateAnswer(
    question: UserQuestions['questions'][0],
    value: unknown
  ): { valid: boolean; error?: string } {
    // Check required
    if (question.required && (value === undefined || value === null || value === '')) {
      return { valid: false, error: 'This question requires an answer' };
    }

    // Type-specific validation
    switch (question.type) {
      case 'number': {
        const num = Number(value);
        if (isNaN(num)) {
          return { valid: false, error: 'Please enter a valid number' };
        }
        if (question.validation?.min !== undefined && num < question.validation.min) {
          return {
            valid: false,
            error: question.validation.message || `Minimum value is ${question.validation.min}`,
          };
        }
        if (question.validation?.max !== undefined && num > question.validation.max) {
          return {
            valid: false,
            error: question.validation.message || `Maximum value is ${question.validation.max}`,
          };
        }
        break;
      }

      case 'single_choice':
        if (question.options && value) {
          const validOptions = question.options.map(o => o.value);
          if (!validOptions.includes(String(value))) {
            return { valid: false, error: 'Please select a valid option' };
          }
        }
        break;

      case 'multi_choice':
        if (question.options && Array.isArray(value)) {
          const validOptions = question.options.map(o => o.value);
          const allValid = (value as string[]).every(v => validOptions.includes(v));
          if (!allValid) {
            return { valid: false, error: 'One or more selected options are invalid' };
          }
        }
        break;

      case 'text':
        if (question.validation?.pattern && typeof value === 'string') {
          const regex = new RegExp(question.validation.pattern);
          if (!regex.test(value)) {
            return {
              valid: false,
              error: question.validation.message || 'Invalid format',
            };
          }
        }
        break;
    }

    return { valid: true };
  }
}
