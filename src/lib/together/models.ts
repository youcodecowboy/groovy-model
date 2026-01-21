import { z } from 'zod';

// Model configuration schema
export const ModelConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  togetherModelId: z.string(),
  maxTokens: z.number().default(4096),
  temperature: z.number().min(0).max(2).default(0.7),
  enabled: z.boolean().default(true),
  description: z.string().optional(),
  costPer1kTokens: z.number().optional(), // For tracking costs
});

export type ModelConfig = z.infer<typeof ModelConfigSchema>;

// Available models for A/B testing
export const AVAILABLE_MODELS: ModelConfig[] = [
  {
    id: 'llama-70b',
    name: 'Llama 3.3 70B Instruct Turbo',
    togetherModelId: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    maxTokens: 4096,
    temperature: 0.7,
    enabled: true,
    description: 'Primary model - best quality for complex reasoning',
    costPer1kTokens: 0.0008,
  },
  {
    id: 'llama-8b',
    name: 'Llama 3.1 8B Instruct Turbo',
    togetherModelId: 'meta-llama/Llama-3.1-8B-Instruct-Turbo',
    maxTokens: 4096,
    temperature: 0.7,
    enabled: true,
    description: 'Fast iteration, cost-effective for simpler tasks',
    costPer1kTokens: 0.0001,
  },
  {
    id: 'mixtral',
    name: 'Mixtral 8x7B Instruct',
    togetherModelId: 'mistralai/Mixtral-8x7B-Instruct-v0.1',
    maxTokens: 4096,
    temperature: 0.7,
    enabled: true,
    description: 'MoE architecture - good balance of speed and quality',
    costPer1kTokens: 0.0004,
  },
  {
    id: 'qwen-72b',
    name: 'Qwen 2.5 72B Instruct Turbo',
    togetherModelId: 'Qwen/Qwen2.5-72B-Instruct-Turbo',
    maxTokens: 4096,
    temperature: 0.7,
    enabled: true,
    description: 'Alternative large model for comparison',
    costPer1kTokens: 0.0009,
  },
];

// Get model config by ID
export function getModelConfig(modelId: string): ModelConfig | undefined {
  return AVAILABLE_MODELS.find((m) => m.id === modelId);
}

// Get all enabled models
export function getEnabledModels(): ModelConfig[] {
  return AVAILABLE_MODELS.filter((m) => m.enabled);
}

// Get default model
export function getDefaultModel(): ModelConfig {
  return AVAILABLE_MODELS[0];
}
