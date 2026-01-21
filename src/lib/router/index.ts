/**
 * Contract Router Module
 *
 * Provides intelligent routing of user intents to contract types.
 * Uses a cheap-first ladder: pattern matching → scoring → embeddings → LLM fallback.
 */

export * from './types';
export * from './routingConfig';
export * from './scoring';
export * from './providers';
export * from './router';

// Re-export main functions for convenience
export { routeContract, routeContractSync, needsFullRouting } from './router';
export {
  getEmbeddingProvider,
  setEmbeddingProvider,
  getLlmFallbackProvider,
  setLlmFallbackProvider,
} from './providers';
