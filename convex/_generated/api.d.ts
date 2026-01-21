/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agentPrompts from "../agentPrompts.js";
import type * as checkpoints from "../checkpoints.js";
import type * as contextDocuments from "../contextDocuments.js";
import type * as datasetEntries from "../datasetEntries.js";
import type * as entityContracts from "../entityContracts.js";
import type * as folders from "../folders.js";
import type * as modelOutputs from "../modelOutputs.js";
import type * as resolverRules from "../resolverRules.js";
import type * as seedResolverRules from "../seedResolverRules.js";
import type * as seedTools from "../seedTools.js";
import type * as testRuns from "../testRuns.js";
import type * as tools from "../tools.js";
import type * as userInteraction from "../userInteraction.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  agentPrompts: typeof agentPrompts;
  checkpoints: typeof checkpoints;
  contextDocuments: typeof contextDocuments;
  datasetEntries: typeof datasetEntries;
  entityContracts: typeof entityContracts;
  folders: typeof folders;
  modelOutputs: typeof modelOutputs;
  resolverRules: typeof resolverRules;
  seedResolverRules: typeof seedResolverRules;
  seedTools: typeof seedTools;
  testRuns: typeof testRuns;
  tools: typeof tools;
  userInteraction: typeof userInteraction;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
