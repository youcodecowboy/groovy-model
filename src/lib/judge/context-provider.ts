import type { PipelineRunResult } from '@/lib/pipeline';

// Types for similar run context
export interface SimilarRun {
  testNumber?: number;
  inputText: string;
  status: string;
  score?: number;
  completedWithGaps?: boolean;
  startedAt: string;
}

// Types for domain statistics
export interface DomainStats {
  totalRuns: number;
  completedRuns: number;
  avgScore: number;
  successRate: number;
  highScoreCount: number;
  lowScoreCount: number;
}

// Types for workflow context
export interface WorkflowSummary {
  name: string;
  description: string;
  steps: string[];
  commonUseCase: string;
}

// Types for entity schemas
export interface EntitySchema {
  entityType: string;
  requiredFields: string[];
  optionalFields: string[];
  validationRules: string[];
}

// Types for domain knowledge
export interface DomainKnowledge {
  domain: string;
  commonPatterns: Array<{
    name: string;
    description: string;
    frequency: string;
  }>;
  terminology: Array<{
    term: string;
    definition: string;
    usage: string;
  }>;
  bestPractices: string[];
}

// Complete judge context
export interface JudgeContext {
  previousRuns?: {
    recentRuns: SimilarRun[];
    domainStats: DomainStats;
  };
  workflows?: {
    existingWorkflows: WorkflowSummary[];
    matchingTemplates: string[];
  };
  schemas?: {
    entitySchemas: EntitySchema[];
    operationSchemas: string[];
  };
  domainKnowledge?: DomainKnowledge;
}

// Options for building context
export interface ContextProviderOptions {
  includePreviousRuns?: boolean;
  includeWorkflows?: boolean;
  includeSchemas?: boolean;
  includeDomainKnowledge?: boolean;
  lookbackDays?: number;
  maxSimilarRuns?: number;
}

// Static domain knowledge database
const DOMAIN_KNOWLEDGE: Record<string, DomainKnowledge> = {
  fashion: {
    domain: 'fashion',
    commonPatterns: [
      { name: 'Size Run', description: 'Multiple sizes of same product ordered together', frequency: 'high' },
      { name: 'Color Family', description: 'Related colors ordered for season', frequency: 'medium' },
      { name: 'Reorder', description: 'Repeat purchase of successful items', frequency: 'high' },
    ],
    terminology: [
      { term: 'SKU', definition: 'Stock Keeping Unit - unique product identifier', usage: 'inventory tracking' },
      { term: 'MOQ', definition: 'Minimum Order Quantity', usage: 'supplier requirements' },
      { term: 'Lead Time', definition: 'Time from order to delivery', usage: 'planning' },
    ],
    bestPractices: [
      'Always verify size breakdowns before bulk orders',
      'Check seasonal relevance of items',
      'Confirm fabric composition and care requirements',
      'Review supplier quality ratings',
    ],
  },
  construction: {
    domain: 'construction',
    commonPatterns: [
      { name: 'Phase Order', description: 'Materials ordered by construction phase', frequency: 'high' },
      { name: 'Site Delivery', description: 'Coordinated delivery to job site', frequency: 'high' },
      { name: 'Safety Compliance', description: 'Items must meet safety standards', frequency: 'critical' },
    ],
    terminology: [
      { term: 'RFI', definition: 'Request for Information', usage: 'clarification' },
      { term: 'BOQ', definition: 'Bill of Quantities', usage: 'project estimation' },
      { term: 'Specs', definition: 'Technical specifications', usage: 'compliance' },
    ],
    bestPractices: [
      'Verify code compliance for all materials',
      'Confirm delivery can access job site',
      'Check weather requirements for delivery/storage',
      'Coordinate with project schedule',
    ],
  },
  mro: {
    domain: 'mro',
    commonPatterns: [
      { name: 'Scheduled Maintenance', description: 'Regular maintenance parts ordering', frequency: 'high' },
      { name: 'Emergency Repair', description: 'Urgent parts for breakdown situations', frequency: 'medium' },
      { name: 'Compliance Replacement', description: 'Parts required for regulatory compliance', frequency: 'critical' },
    ],
    terminology: [
      { term: 'MTBF', definition: 'Mean Time Between Failures', usage: 'reliability planning' },
      { term: 'AOG', definition: 'Aircraft on Ground - urgent situation', usage: 'priority handling' },
      { term: 'PMA', definition: 'Parts Manufacturer Approval', usage: 'certification' },
    ],
    bestPractices: [
      'Verify certification and traceability',
      'Check compatibility with existing equipment',
      'Confirm shelf life and storage requirements',
      'Document all compliance requirements',
    ],
  },
};

// Static workflow templates
const WORKFLOW_TEMPLATES: Record<string, WorkflowSummary[]> = {
  fashion: [
    {
      name: 'New Season Buy',
      description: 'Purchase workflow for new seasonal inventory',
      steps: ['Review line sheets', 'Select items', 'Negotiate terms', 'Place order', 'Track delivery'],
      commonUseCase: 'Buying new inventory for upcoming season',
    },
    {
      name: 'Reorder Flow',
      description: 'Replenishment of successful items',
      steps: ['Analyze sales', 'Check inventory', 'Review lead time', 'Submit reorder'],
      commonUseCase: 'Restocking fast-selling items',
    },
  ],
  construction: [
    {
      name: 'Material Procurement',
      description: 'Standard construction material purchasing',
      steps: ['Review specs', 'Get quotes', 'Approve purchase', 'Schedule delivery', 'Receive goods'],
      commonUseCase: 'Purchasing project materials',
    },
  ],
  mro: [
    {
      name: 'Scheduled Service',
      description: 'Planned maintenance parts ordering',
      steps: ['Review maintenance schedule', 'Identify parts needed', 'Check stock', 'Order parts', 'Schedule installation'],
      commonUseCase: 'Regular maintenance preparation',
    },
  ],
};

// Entity schemas by domain
const ENTITY_SCHEMAS: Record<string, EntitySchema[]> = {
  fashion: [
    {
      entityType: 'Product',
      requiredFields: ['sku', 'name', 'price', 'sizes', 'colors'],
      optionalFields: ['fabric', 'care_instructions', 'season'],
      validationRules: ['SKU must be unique', 'Price must be positive'],
    },
    {
      entityType: 'Order',
      requiredFields: ['order_id', 'items', 'total', 'ship_to'],
      optionalFields: ['notes', 'priority', 'delivery_date'],
      validationRules: ['Order must have at least one item'],
    },
  ],
  construction: [
    {
      entityType: 'Material',
      requiredFields: ['material_id', 'name', 'quantity', 'unit', 'specs'],
      optionalFields: ['certifications', 'supplier', 'lead_time'],
      validationRules: ['Quantity must be positive', 'Specs must match requirements'],
    },
  ],
  mro: [
    {
      entityType: 'Part',
      requiredFields: ['part_number', 'name', 'certification', 'compatibility'],
      optionalFields: ['alternate_parts', 'supplier', 'shelf_life'],
      validationRules: ['Certification must be current', 'Compatibility must match equipment'],
    },
  ],
};

/**
 * Build enriched context for the judge based on the pipeline result
 */
export async function buildJudgeContext(
  result: PipelineRunResult,
  rawInput: string,
  options: ContextProviderOptions = {},
  fetchFunctions?: {
    getSimilarRuns?: (domain: string, lookbackDays: number, maxResults: number) => Promise<SimilarRun[]>;
    getDomainStats?: (domain: string) => Promise<DomainStats>;
  }
): Promise<JudgeContext> {
  const context: JudgeContext = {};
  const domain = result.contextPack?.domain || 'multi';

  // Include previous runs if requested
  if (options.includePreviousRuns && fetchFunctions?.getSimilarRuns && fetchFunctions?.getDomainStats) {
    try {
      const [recentRuns, domainStats] = await Promise.all([
        fetchFunctions.getSimilarRuns(domain, options.lookbackDays || 30, options.maxSimilarRuns || 10),
        fetchFunctions.getDomainStats(domain),
      ]);

      context.previousRuns = {
        recentRuns,
        domainStats,
      };
    } catch (error) {
      console.warn('Failed to fetch previous runs context:', error);
    }
  }

  // Include workflows if requested (static for now)
  if (options.includeWorkflows) {
    context.workflows = {
      existingWorkflows: WORKFLOW_TEMPLATES[domain] || WORKFLOW_TEMPLATES.fashion,
      matchingTemplates: getMatchingTemplates(rawInput, domain),
    };
  }

  // Include schemas if requested (static for now)
  if (options.includeSchemas) {
    context.schemas = {
      entitySchemas: ENTITY_SCHEMAS[domain] || [],
      operationSchemas: getOperationSchemas(result.intentSpec?.primary_intent || ''),
    };
  }

  // Include domain knowledge if requested
  if (options.includeDomainKnowledge) {
    context.domainKnowledge = DOMAIN_KNOWLEDGE[domain] || DOMAIN_KNOWLEDGE.fashion;
  }

  return context;
}

/**
 * Get matching workflow templates based on input
 */
function getMatchingTemplates(input: string, domain: string): string[] {
  const templates = WORKFLOW_TEMPLATES[domain] || [];
  const inputLower = input.toLowerCase();

  return templates
    .filter(t => {
      const keywords = t.commonUseCase.toLowerCase().split(' ');
      return keywords.some(k => inputLower.includes(k));
    })
    .map(t => t.name);
}

/**
 * Get operation schemas based on intent
 */
function getOperationSchemas(intent: string): string[] {
  const intentLower = intent.toLowerCase();

  if (intentLower.includes('order') || intentLower.includes('purchase')) {
    return ['CreateOrder', 'ModifyOrder', 'CancelOrder'];
  }
  if (intentLower.includes('inventory') || intentLower.includes('stock')) {
    return ['CheckInventory', 'UpdateStock', 'ReorderItems'];
  }
  if (intentLower.includes('schedule') || intentLower.includes('plan')) {
    return ['CreateSchedule', 'ModifySchedule', 'AssignResources'];
  }

  return ['GenericOperation'];
}

/**
 * Format context for inclusion in evaluation prompt
 */
export function formatContextForPrompt(context: JudgeContext): string {
  const sections: string[] = [];

  if (context.previousRuns) {
    sections.push(`## Previous Runs Context
**Domain Statistics:**
- Total runs: ${context.previousRuns.domainStats.totalRuns}
- Success rate: ${context.previousRuns.domainStats.successRate}%
- Average score: ${context.previousRuns.domainStats.avgScore}

**Recent Similar Runs:**
${context.previousRuns.recentRuns.slice(0, 5).map(r =>
  `- Test #${r.testNumber}: ${r.status} (score: ${r.score || 'N/A'})`
).join('\n')}`);
  }

  if (context.workflows) {
    sections.push(`## Workflow Context
**Matching Templates:** ${context.workflows.matchingTemplates.join(', ') || 'None'}

**Available Workflows:**
${context.workflows.existingWorkflows.map(w =>
  `- ${w.name}: ${w.description}`
).join('\n')}`);
  }

  if (context.domainKnowledge) {
    sections.push(`## Domain Knowledge (${context.domainKnowledge.domain})
**Common Patterns:**
${context.domainKnowledge.commonPatterns.map(p =>
  `- ${p.name}: ${p.description}`
).join('\n')}

**Best Practices:**
${context.domainKnowledge.bestPractices.map(bp => `- ${bp}`).join('\n')}`);
  }

  if (context.schemas) {
    sections.push(`## Entity Schemas
${context.schemas.entitySchemas.map(s =>
  `- ${s.entityType}: required fields [${s.requiredFields.join(', ')}]`
).join('\n')}`);
  }

  return sections.join('\n\n');
}
