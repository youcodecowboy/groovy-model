import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatCompletionOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

// Default to GPT-4o, can be overridden to gpt-4-turbo, o1, etc.
const DEFAULT_MODEL = 'gpt-4o';

export async function chatCompletion(
  messages: ChatMessage[],
  options: ChatCompletionOptions = {}
): Promise<{ content: string; usage: { prompt_tokens: number; completion_tokens: number } }> {
  const response = await openai.chat.completions.create({
    model: options.model || DEFAULT_MODEL,
    messages,
    temperature: options.temperature ?? 0.7,
    max_tokens: options.maxTokens ?? 4096,
  });

  const content = response.choices[0]?.message?.content || '';
  const usage = response.usage || { prompt_tokens: 0, completion_tokens: 0 };

  return {
    content,
    usage: {
      prompt_tokens: usage.prompt_tokens,
      completion_tokens: usage.completion_tokens,
    },
  };
}

export async function jsonCompletion<T>(
  messages: ChatMessage[],
  options: ChatCompletionOptions = {}
): Promise<{ data: T; usage: { prompt_tokens: number; completion_tokens: number } }> {
  const response = await openai.chat.completions.create({
    model: options.model || DEFAULT_MODEL,
    messages,
    temperature: options.temperature ?? 0.3,
    max_tokens: options.maxTokens ?? 4096,
    response_format: { type: 'json_object' },
  });

  const content = response.choices[0]?.message?.content || '{}';
  const usage = response.usage || { prompt_tokens: 0, completion_tokens: 0 };

  return {
    data: JSON.parse(content) as T,
    usage: {
      prompt_tokens: usage.prompt_tokens,
      completion_tokens: usage.completion_tokens,
    },
  };
}

export { openai };
