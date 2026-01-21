// Entity Contract Types
export interface EntityContractSchema {
  type: 'object';
  properties: Record<string, JSONSchemaProperty>;
  required: string[];
  definitions?: Record<string, unknown>;
}

export interface JSONSchemaProperty {
  type: string;
  description?: string;
  enum?: string[];
  items?: JSONSchemaProperty;
  format?: string;
  default?: unknown;
}

export interface EntityContract {
  _id: string;
  entityType: string;
  version: number;
  versionLabel: string;
  isActive: boolean;
  schema: EntityContractSchema;
  compactDescription: string;
  fieldDescriptions: Record<string, string>;
  inferenceHints?: Record<string, InferenceHint>;
  description?: string;
  createdAt: string;
  tokenCount?: number;
}

export interface InferenceHint {
  source: 'context' | 'history' | 'default' | 'derive';
  field?: string; // Field to derive from
  defaultValue?: unknown;
  confidence: number; // 0-1
}

// Context Document Types
export interface ContextDocument {
  _id: string;
  documentId: string;
  documentType: 'domain' | 'user' | 'organization';
  domain?: string;
  title: string;
  content: string;
  categories: string[];
  tags: string[];
  priority: number;
  version: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  tokenCount?: number;
}

// Knowledge Request/Response Types
export interface KnowledgeRequest {
  userInput: string;
  domain: 'fashion' | 'construction' | 'mro' | 'warehouse' | 'multi';
  userId?: string;
  orgId?: string;
  detectedEntities: string[];
  stage: 'context' | 'interpret' | 'assess' | 'gaps' | 'prompt' | 'plan' | 'verify';
  maxTokens?: number;
}

export interface KnowledgePackage {
  // Stable prefix (for caching) - system prompt + base contracts
  stablePrefix: string;
  stablePrefixHash: string;
  stablePrefixTokens: number;

  // Dynamic content (changes per request)
  dynamicContext: string;
  dynamicContextTokens: number;

  // What was included
  includedContracts: EntityContractSummary[];
  includedContexts: ContextDocumentSummary[];

  // Total token accounting
  totalTokens: number;
}

export interface EntityContractSummary {
  entityType: string;
  version: number;
  tokenCount: number;
  requiredFields: string[];
}

export interface ContextDocumentSummary {
  documentId: string;
  title: string;
  tokenCount: number;
}

// Entity Detection Types
export interface DetectedEntity {
  entityType: string;
  confidence: number;
  matchedTerms: string[];
}

export type EntityType =
  | 'task'
  | 'workflow'
  | 'workflow_stage'
  | 'project'
  | 'campaign'
  | 'playbook'
  | 'item'
  | 'asset';

export const ENTITY_TYPES: EntityType[] = [
  'task',
  'workflow',
  'workflow_stage',
  'project',
  'campaign',
  'playbook',
  'item',
  'asset',
];
