import { v } from 'convex/values';
import { query, mutation } from './_generated/server';

// List all folders
export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query('folders').collect();
  },
});

// Get folder tree (folders with their children)
export const getTree = query({
  args: {},
  handler: async (ctx) => {
    const folders = await ctx.db.query('folders').collect();

    // Build tree structure
    const rootFolders = folders.filter((f) => !f.parentId);
    const childMap = new Map<string, typeof folders>();

    folders.forEach((folder) => {
      if (folder.parentId) {
        const children = childMap.get(folder.parentId) ?? [];
        children.push(folder);
        childMap.set(folder.parentId, children);
      }
    });

    return {
      rootFolders,
      childMap: Object.fromEntries(childMap),
    };
  },
});

// Create a new folder
export const create = mutation({
  args: {
    name: v.string(),
    parentId: v.optional(v.id('folders')),
  },
  handler: async (ctx, args) => {
    // Get the highest order number for siblings
    const siblings = args.parentId
      ? await ctx.db
          .query('folders')
          .withIndex('by_parent', (q) => q.eq('parentId', args.parentId))
          .collect()
      : await ctx.db
          .query('folders')
          .withIndex('by_parent', (q) => q.eq('parentId', undefined))
          .collect();

    const maxOrder = siblings.reduce((max, f) => Math.max(max, f.order), -1);

    return await ctx.db.insert('folders', {
      name: args.name,
      parentId: args.parentId,
      order: maxOrder + 1,
      createdAt: new Date().toISOString(),
    });
  },
});

// Rename a folder
export const rename = mutation({
  args: {
    id: v.id('folders'),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { name: args.name });
  },
});

// Move a folder to a new parent
export const move = mutation({
  args: {
    id: v.id('folders'),
    parentId: v.optional(v.id('folders')),
  },
  handler: async (ctx, args) => {
    // Prevent moving a folder into itself or its descendants
    if (args.parentId) {
      let current = await ctx.db.get(args.parentId);
      while (current) {
        if (current._id === args.id) {
          throw new Error('Cannot move a folder into itself or its descendants');
        }
        current = current.parentId ? await ctx.db.get(current.parentId) : null;
      }
    }

    // Get new order
    const siblings = args.parentId
      ? await ctx.db
          .query('folders')
          .withIndex('by_parent', (q) => q.eq('parentId', args.parentId))
          .collect()
      : await ctx.db
          .query('folders')
          .withIndex('by_parent', (q) => q.eq('parentId', undefined))
          .collect();

    const maxOrder = siblings.reduce((max, f) => Math.max(max, f.order), -1);

    await ctx.db.patch(args.id, {
      parentId: args.parentId,
      order: maxOrder + 1,
    });
  },
});

// Delete a folder (and optionally its contents)
export const remove = mutation({
  args: {
    id: v.id('folders'),
    deleteContents: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const folder = await ctx.db.get(args.id);
    if (!folder) return;

    // Get all child folders
    const childFolders = await ctx.db
      .query('folders')
      .withIndex('by_parent', (q) => q.eq('parentId', args.id))
      .collect();

    // Get all tests in this folder
    const tests = await ctx.db
      .query('testRuns')
      .withIndex('by_folder', (q) => q.eq('folderId', args.id))
      .collect();

    if (args.deleteContents) {
      // Recursively delete child folders
      for (const child of childFolders) {
        await ctx.db.delete(child._id);
      }
      // Delete tests in this folder
      for (const test of tests) {
        await ctx.db.delete(test._id);
      }
    } else {
      // Move child folders to parent
      for (const child of childFolders) {
        await ctx.db.patch(child._id, { parentId: folder.parentId });
      }
      // Move tests to parent folder (or unfiled)
      for (const test of tests) {
        await ctx.db.patch(test._id, { folderId: folder.parentId });
      }
    }

    // Delete the folder
    await ctx.db.delete(args.id);
  },
});

// Reorder a folder
export const reorder = mutation({
  args: {
    id: v.id('folders'),
    newOrder: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { order: args.newOrder });
  },
});
