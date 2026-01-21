import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

// Get all active documents for a domain
export const getByDomain = query({
  args: { domain: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('contextDocuments')
      .withIndex('by_active_domain', (q) =>
        q.eq('isActive', true).eq('domain', args.domain)
      )
      .collect();
  },
});

// Get relevant contexts for knowledge injection
export const getRelevantContexts = query({
  args: {
    domain: v.string(),
    categories: v.optional(v.array(v.string())),
    maxTokens: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const maxTokens = args.maxTokens ?? 2000;

    // Get all active documents for this domain, ordered by priority
    let documents = await ctx.db
      .query('contextDocuments')
      .withIndex('by_active_domain', (q) =>
        q.eq('isActive', true).eq('domain', args.domain)
      )
      .collect();

    // Also get 'multi' domain docs (apply to all)
    const multiDocs = await ctx.db
      .query('contextDocuments')
      .withIndex('by_active_domain', (q) =>
        q.eq('isActive', true).eq('domain', 'multi')
      )
      .collect();

    documents = [...documents, ...multiDocs];

    // Sort by priority (higher first)
    documents.sort((a, b) => b.priority - a.priority);

    // Filter by categories if specified
    if (args.categories && args.categories.length > 0) {
      documents = documents.filter((doc) =>
        doc.categories.some((cat) => args.categories!.includes(cat))
      );
    }

    // Apply token budget
    let totalTokens = 0;
    const selected = [];

    for (const doc of documents) {
      const docTokens = doc.tokenCount ?? Math.ceil(doc.content.length / 4);
      if (totalTokens + docTokens <= maxTokens) {
        selected.push(doc);
        totalTokens += docTokens;
      }
    }

    return selected;
  },
});

// Get document by ID
export const getById = query({
  args: { documentId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('contextDocuments')
      .withIndex('by_document_id', (q) => q.eq('documentId', args.documentId))
      .first();
  },
});

// List all documents
export const list = query({
  args: {
    domain: v.optional(v.string()),
    documentType: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit ?? 100;

    // Use separate query paths to avoid type issues with reassignment
    if (args.domain) {
      return await ctx.db
        .query('contextDocuments')
        .withIndex('by_domain', (q) => q.eq('domain', args.domain))
        .take(limit);
    }

    if (args.documentType) {
      const docType = args.documentType;
      return await ctx.db
        .query('contextDocuments')
        .withIndex('by_document_type', (q) => q.eq('documentType', docType))
        .take(limit);
    }

    return await ctx.db.query('contextDocuments').take(limit);
  },
});

// List documents grouped by domain
export const listByDomain = query({
  args: {},
  handler: async (ctx) => {
    const documents = await ctx.db.query('contextDocuments').collect();

    // Group by domain
    const byDomain = new Map<string, typeof documents>();

    for (const doc of documents) {
      const domain = doc.domain ?? 'multi';
      const existing = byDomain.get(domain) || [];
      existing.push(doc);
      byDomain.set(domain, existing);
    }

    return Object.fromEntries(byDomain);
  },
});

// Create a new context document
export const create = mutation({
  args: {
    documentId: v.string(),
    documentType: v.string(),
    domain: v.optional(v.string()),
    title: v.string(),
    content: v.string(),
    categories: v.array(v.string()),
    tags: v.array(v.string()),
    priority: v.number(),
    createdBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Check if documentId already exists
    const existing = await ctx.db
      .query('contextDocuments')
      .withIndex('by_document_id', (q) => q.eq('documentId', args.documentId))
      .first();

    if (existing) {
      throw new Error(`Document with ID "${args.documentId}" already exists`);
    }

    // Estimate token count
    const tokenCount = Math.ceil(args.content.length / 4);
    const now = new Date().toISOString();

    const id = await ctx.db.insert('contextDocuments', {
      documentId: args.documentId,
      documentType: args.documentType,
      domain: args.domain,
      title: args.title,
      content: args.content,
      categories: args.categories,
      tags: args.tags,
      priority: args.priority,
      version: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: args.createdBy,
      tokenCount,
    });

    return { id, documentId: args.documentId };
  },
});

// Update a context document
export const update = mutation({
  args: {
    id: v.id('contextDocuments'),
    title: v.optional(v.string()),
    content: v.optional(v.string()),
    categories: v.optional(v.array(v.string())),
    tags: v.optional(v.array(v.string())),
    priority: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const filtered: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        filtered[key] = value;
      }
    }

    // Update token count if content changed
    if (updates.content) {
      filtered.tokenCount = Math.ceil(updates.content.length / 4);
    }

    // Increment version
    const doc = await ctx.db.get(id);
    if (doc) {
      filtered.version = doc.version + 1;
    }

    await ctx.db.patch(id, filtered);
  },
});

// Delete a context document
export const remove = mutation({
  args: { id: v.id('contextDocuments') },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

// Seed initial context documents
export const seed = mutation({
  args: {
    documents: v.array(
      v.object({
        documentId: v.string(),
        documentType: v.string(),
        domain: v.optional(v.string()),
        title: v.string(),
        content: v.string(),
        categories: v.array(v.string()),
        tags: v.array(v.string()),
        priority: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const results = [];

    for (const doc of args.documents) {
      // Check if already exists
      const existing = await ctx.db
        .query('contextDocuments')
        .withIndex('by_document_id', (q) => q.eq('documentId', doc.documentId))
        .first();

      if (existing) {
        results.push({ documentId: doc.documentId, status: 'skipped' });
        continue;
      }

      const tokenCount = Math.ceil(doc.content.length / 4);
      const now = new Date().toISOString();

      await ctx.db.insert('contextDocuments', {
        documentId: doc.documentId,
        documentType: doc.documentType,
        domain: doc.domain,
        title: doc.title,
        content: doc.content,
        categories: doc.categories,
        tags: doc.tags,
        priority: doc.priority,
        version: 1,
        isActive: true,
        createdAt: now,
        updatedAt: now,
        tokenCount,
      });

      results.push({ documentId: doc.documentId, status: 'created' });
    }

    return results;
  },
});
