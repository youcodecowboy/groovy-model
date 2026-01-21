import type {
  KnowledgeRequest,
  KnowledgePackage,
  EntityContract,
  ContextDocument,
  EntityContractSummary,
  ContextDocumentSummary,
} from './types';

interface CachedItem<T> {
  data: T;
  fetchedAt: number;
}

// Cache TTL in milliseconds (5 minutes)
const CACHE_TTL = 5 * 60 * 1000;

export class KnowledgeProvider {
  private contractCache: Map<string, CachedItem<EntityContract>> = new Map();
  private contextCache: Map<string, CachedItem<ContextDocument[]>> = new Map();
  private baseKnowledgeCache: string | null = null;

  // Convex client functions (injected)
  private fetchContracts: (entityTypes: string[]) => Promise<EntityContract[]>;
  private fetchContexts: (
    domain: string,
    categories?: string[],
    maxTokens?: number
  ) => Promise<ContextDocument[]>;

  constructor(options: {
    fetchContracts: (entityTypes: string[]) => Promise<EntityContract[]>;
    fetchContexts: (
      domain: string,
      categories?: string[],
      maxTokens?: number
    ) => Promise<ContextDocument[]>;
  }) {
    this.fetchContracts = options.fetchContracts;
    this.fetchContexts = options.fetchContexts;
  }

  /**
   * Get knowledge package for a stage
   * Returns cacheable prefix + dynamic content
   */
  async getKnowledge(request: KnowledgeRequest): Promise<KnowledgePackage> {
    const tokenBudget = request.maxTokens ?? 4000;

    // Budget allocation
    const stablePrefixBudget = Math.floor(tokenBudget * 0.3); // 30% for stable
    const contractBudget = Math.floor(tokenBudget * 0.35); // 35% for contracts
    const contextBudget = Math.floor(tokenBudget * 0.35); // 35% for context

    // 1. Build stable prefix (rarely changes, good for caching)
    const stablePrefix = await this.buildStablePrefix(request.stage, stablePrefixBudget);

    // 2. Get entity contracts for detected entities
    const contracts = await this.getEntityContracts(
      request.detectedEntities,
      contractBudget
    );

    // 3. Get relevant context documents
    const contexts = await this.getRelevantContexts(request, contextBudget);

    // 4. Build dynamic context (changes per request)
    const dynamicContext = this.buildDynamicContext(contracts, contexts);

    // 5. Calculate tokens
    const stablePrefixTokens = this.estimateTokens(stablePrefix);
    const dynamicContextTokens = this.estimateTokens(dynamicContext);

    return {
      stablePrefix,
      stablePrefixHash: this.hashString(stablePrefix),
      stablePrefixTokens,
      dynamicContext,
      dynamicContextTokens,
      includedContracts: contracts.map((c) => ({
        entityType: c.entityType,
        version: c.version,
        tokenCount: c.tokenCount ?? this.estimateTokens(c.compactDescription),
        requiredFields: c.schema.required,
      })),
      includedContexts: contexts.map((c) => ({
        documentId: c.documentId,
        title: c.title,
        tokenCount: c.tokenCount ?? this.estimateTokens(c.content),
      })),
      totalTokens: stablePrefixTokens + dynamicContextTokens,
    };
  }

  /**
   * Build stable prefix that can be cached
   * Order: Most stable → Least stable (for optimal caching)
   */
  private async buildStablePrefix(stage: string, _maxTokens: number): Promise<string> {
    // Return cached if available
    if (this.baseKnowledgeCache) {
      return this.baseKnowledgeCache;
    }

    const parts: string[] = [
      '# Knowledge Base',
      '',
      '## Entity Types',
      'The system manages these entity types: Task, Workflow, WorkflowStage, Project, Campaign, Playbook, Item, Asset.',
      '',
      '## Key Principles',
      '- Always identify which entities are being referenced or created',
      '- Use entity schemas to determine required vs optional fields',
      '- Infer missing fields from context when confidence is high',
      '- Flag fields that cannot be inferred and require user input',
    ];

    // Add stage-specific guidance
    if (stage === 'interpret') {
      parts.push(
        '',
        '## Interpretation Guidelines',
        '- Map user intent to specific entity operations (create, update, link)',
        '- Reference entity schemas to understand required fields',
        '- Note which fields can be inferred vs need clarification'
      );
    } else if (stage === 'gaps') {
      parts.push(
        '',
        '## Gap Detection Guidelines',
        '- Compare required fields against available information',
        '- Mark fields as blocking if no reasonable default exists',
        '- Suggest inference sources for optional fields'
      );
    } else if (stage === 'plan') {
      parts.push(
        '',
        '## Planning Guidelines',
        '- Use entity schemas to structure tool call parameters',
        '- Ensure all required fields are provided or flagged',
        '- Validate field types and constraints'
      );
    }

    const result = parts.join('\n');
    this.baseKnowledgeCache = result;
    return result;
  }

  /**
   * Get entity contracts with caching
   */
  private async getEntityContracts(
    entityTypes: string[],
    maxTokens: number
  ): Promise<EntityContract[]> {
    if (entityTypes.length === 0) return [];

    // Check cache first
    const uncached: string[] = [];
    const cached: EntityContract[] = [];

    for (const entityType of entityTypes) {
      const cachedItem = this.contractCache.get(entityType);
      if (cachedItem && !this.isCacheStale(cachedItem.fetchedAt)) {
        cached.push(cachedItem.data);
      } else {
        uncached.push(entityType);
      }
    }

    // Fetch uncached contracts
    let fetched: EntityContract[] = [];
    if (uncached.length > 0) {
      fetched = await this.fetchContracts(uncached);
      // Update cache
      for (const contract of fetched) {
        this.contractCache.set(contract.entityType, {
          data: contract,
          fetchedAt: Date.now(),
        });
      }
    }

    const allContracts = [...cached, ...fetched];

    // Apply token budget
    let totalTokens = 0;
    const selected: EntityContract[] = [];

    for (const contract of allContracts) {
      const tokens = contract.tokenCount ?? this.estimateTokens(contract.compactDescription);
      if (totalTokens + tokens <= maxTokens) {
        selected.push(contract);
        totalTokens += tokens;
      }
    }

    return selected;
  }

  /**
   * Get relevant context documents with caching
   */
  private async getRelevantContexts(
    request: KnowledgeRequest,
    maxTokens: number
  ): Promise<ContextDocument[]> {
    const cacheKey = `${request.domain}`;
    const cachedItem = this.contextCache.get(cacheKey);

    let documents: ContextDocument[];

    if (cachedItem && !this.isCacheStale(cachedItem.fetchedAt)) {
      documents = cachedItem.data;
    } else {
      documents = await this.fetchContexts(request.domain, undefined, maxTokens);
      this.contextCache.set(cacheKey, {
        data: documents,
        fetchedAt: Date.now(),
      });
    }

    // Apply token budget (documents should already be sorted by priority)
    let totalTokens = 0;
    const selected: ContextDocument[] = [];

    for (const doc of documents) {
      const tokens = doc.tokenCount ?? this.estimateTokens(doc.content);
      if (totalTokens + tokens <= maxTokens) {
        selected.push(doc);
        totalTokens += tokens;
      }
    }

    return selected;
  }

  /**
   * Build dynamic context string from contracts and contexts
   */
  private buildDynamicContext(
    contracts: EntityContract[],
    contexts: ContextDocument[]
  ): string {
    const parts: string[] = [];

    // Add entity contracts (compact form)
    if (contracts.length > 0) {
      parts.push('## Entity Schemas');
      parts.push('');
      for (const contract of contracts) {
        parts.push(`### ${contract.entityType}`);
        parts.push(contract.compactDescription);
        parts.push(`**Required fields:** ${contract.schema.required.join(', ')}`);
        parts.push('');
      }
    }

    // Add context documents
    if (contexts.length > 0) {
      parts.push('## Domain Context');
      parts.push('');
      for (const context of contexts) {
        parts.push(`### ${context.title}`);
        parts.push(context.content);
        parts.push('');
      }
    }

    return parts.join('\n');
  }

  /**
   * Estimate token count (rough approximation: ~4 chars per token)
   */
  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  /**
   * Simple string hash for cache tracking
   */
  private hashString(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(36);
  }

  /**
   * Check if cache entry is stale
   */
  private isCacheStale(fetchedAt: number): boolean {
    return Date.now() - fetchedAt > CACHE_TTL;
  }

  /**
   * Clear all caches (useful for testing or manual refresh)
   */
  clearCache(): void {
    this.contractCache.clear();
    this.contextCache.clear();
    this.baseKnowledgeCache = null;
  }
}
