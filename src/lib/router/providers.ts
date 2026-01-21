/**
 * Router Providers
 *
 * Stub implementations for embeddings and LLM fallback.
 * These can be replaced with real implementations when available.
 */

import type { ContractType } from '../contracts/contractTypes';
import type { Domain } from '../contracts/domainPacks';
import type { EmbeddingProvider, LlmFallbackProvider, RoutingCandidate } from './types';

/**
 * Stub embedding provider - returns false for isAvailable()
 *
 * To implement real embeddings:
 * 1. Create a class that implements EmbeddingProvider
 * 2. Implement embed() to call your embedding API
 * 3. Implement similarity() using cosine similarity
 * 4. Return true from isAvailable()
 */
export class StubEmbeddingProvider implements EmbeddingProvider {
  isAvailable(): boolean {
    return false;
  }

  async embed(_text: string): Promise<number[]> {
    throw new Error('Embedding provider not implemented');
  }

  async similarity(_text1: string, _text2: string): Promise<number> {
    throw new Error('Embedding provider not implemented');
  }
}

/**
 * Stub LLM fallback provider - returns false for isAvailable()
 *
 * To implement real LLM fallback:
 * 1. Create a class that implements LlmFallbackProvider
 * 2. Implement route() to call your LLM with the candidates
 * 3. Parse the LLM response to extract contractType, domain, confidence
 * 4. Return true from isAvailable()
 */
export class StubLlmFallbackProvider implements LlmFallbackProvider {
  isAvailable(): boolean {
    return false;
  }

  async route(
    _input: string,
    _candidates: RoutingCandidate[],
    _domain: Domain
  ): Promise<{
    contractType: ContractType;
    domain: Domain;
    confidence: number;
    reasoning: string;
  }> {
    throw new Error('LLM fallback provider not implemented');
  }
}

/**
 * Example implementation for Together AI embeddings (commented out)
 *
 * Uncomment and configure to enable embedding-based routing boost.
 */
/*
import Together from 'together-ai';

export class TogetherEmbeddingProvider implements EmbeddingProvider {
  private client: Together;
  private model = 'togethercomputer/m2-bert-80M-8k-retrieval';

  constructor() {
    this.client = new Together();
  }

  isAvailable(): boolean {
    return !!process.env.TOGETHER_API_KEY;
  }

  async embed(text: string): Promise<number[]> {
    const response = await this.client.embeddings.create({
      model: this.model,
      input: text,
    });
    return response.data[0].embedding;
  }

  async similarity(text1: string, text2: string): Promise<number> {
    const [emb1, emb2] = await Promise.all([
      this.embed(text1),
      this.embed(text2),
    ]);
    return cosineSimilarity(emb1, emb2);
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}
*/

/**
 * Example implementation for LLM fallback (commented out)
 *
 * Uncomment and configure to enable LLM-based routing when confidence is low.
 */
/*
import { jsonCompletion } from '../together/client';
import { CONTRACT_TYPES } from '../contracts/contractTypes';
import { DOMAINS } from '../contracts/domainPacks';

export class TogetherLlmFallbackProvider implements LlmFallbackProvider {
  isAvailable(): boolean {
    return !!process.env.TOGETHER_API_KEY;
  }

  async route(
    input: string,
    candidates: RoutingCandidate[],
    domain: Domain
  ): Promise<{
    contractType: ContractType;
    domain: Domain;
    confidence: number;
    reasoning: string;
  }> {
    const candidateList = candidates
      .slice(0, 5)
      .map((c) => `- ${c.contractType} (score: ${c.score.toFixed(2)})`)
      .join('\n');

    const prompt = `You are a contract type classifier. Given a user input and candidate contract types, select the most appropriate one.

User Input: "${input}"
Detected Domain: ${domain}

Candidate Contract Types (with current scores):
${candidateList}

Available contract types: ${Object.values(CONTRACT_TYPES).join(', ')}
Available domains: ${DOMAINS.join(', ')}

Respond with JSON:
{
  "contractType": "selected_contract_type",
  "domain": "detected_domain",
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation"
}`;

    const result = await jsonCompletion<{
      contractType: ContractType;
      domain: Domain;
      confidence: number;
      reasoning: string;
    }>([
      { role: 'system', content: 'You classify user intents into contract types.' },
      { role: 'user', content: prompt },
    ], {
      temperature: 0.1,
      maxTokens: 200,
    });

    return result.data;
  }
}
*/

// Default provider instances
let embeddingProvider: EmbeddingProvider = new StubEmbeddingProvider();
let llmFallbackProvider: LlmFallbackProvider = new StubLlmFallbackProvider();

/**
 * Get the current embedding provider
 */
export function getEmbeddingProvider(): EmbeddingProvider {
  return embeddingProvider;
}

/**
 * Set a custom embedding provider
 */
export function setEmbeddingProvider(provider: EmbeddingProvider): void {
  embeddingProvider = provider;
}

/**
 * Get the current LLM fallback provider
 */
export function getLlmFallbackProvider(): LlmFallbackProvider {
  return llmFallbackProvider;
}

/**
 * Set a custom LLM fallback provider
 */
export function setLlmFallbackProvider(provider: LlmFallbackProvider): void {
  llmFallbackProvider = provider;
}
