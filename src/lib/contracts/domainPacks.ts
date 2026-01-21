/**
 * Domain Packs - Lightweight domain-specific terminology and patterns.
 *
 * These provide context for interpreting user input in different verticals.
 * Kept minimal to avoid token bloat during injection.
 */

export const DOMAINS = ['fashion', 'mro', 'warehouse', 'construction', 'multi'] as const;
export type Domain = (typeof DOMAINS)[number];

export interface DomainPack {
  domain: Domain;
  displayName: string;
  description: string;

  // Domain-specific terminology mappings
  lingo: Record<string, string>;

  // Common entity aliases in this domain
  entityAliases: Record<string, string[]>;

  // Default patterns/assumptions for this domain
  defaultPatterns: {
    typicalWorkflowStages?: string[];
    commonPriorities?: string[];
    standardRoles?: string[];
  };

  // Detection keywords to identify this domain
  detectionKeywords: string[];
}

export const DOMAIN_PACKS: Record<Domain, DomainPack> = {
  fashion: {
    domain: 'fashion',
    displayName: 'Fashion & Apparel',
    description: 'Fashion retail, apparel manufacturing, and product lifecycle',
    lingo: {
      sku: 'Stock Keeping Unit - unique product identifier',
      style: 'A design or product line',
      colorway: 'A specific color variant of a style',
      sample: 'Pre-production prototype for approval',
      tech_pack: 'Technical specification document for manufacturing',
      grading: 'Adjusting pattern sizes across a size range',
      marker: 'Layout plan for cutting fabric efficiently',
      cmt: 'Cut-Make-Trim - manufacturing process',
      fob: 'Free On Board - shipping term for pricing',
      landed_cost: 'Total cost including shipping and duties',
    },
    entityAliases: {
      task: ['action', 'to-do', 'request'],
      workflow: ['process', 'pipeline', 'flow'],
      project: ['collection', 'line', 'season', 'drop'],
      item: ['style', 'sku', 'product', 'garment'],
      asset: ['sample', 'prototype', 'image', 'tech pack'],
    },
    defaultPatterns: {
      typicalWorkflowStages: [
        'Design',
        'Tech Pack',
        'Sample',
        'Costing',
        'Production',
        'QC',
        'Shipping',
      ],
      commonPriorities: ['sample deadline', 'ship date', 'market week'],
      standardRoles: ['designer', 'merchandiser', 'production manager', 'QC inspector'],
    },
    detectionKeywords: [
      'fashion',
      'apparel',
      'garment',
      'collection',
      'sample',
      'tech pack',
      'colorway',
      'sku',
      'season',
      'style',
    ],
  },

  mro: {
    domain: 'mro',
    displayName: 'MRO & Maintenance',
    description: 'Maintenance, Repair, and Operations',
    lingo: {
      pm: 'Preventive Maintenance - scheduled maintenance',
      cm: 'Corrective Maintenance - reactive repairs',
      mtbf: 'Mean Time Between Failures',
      mttr: 'Mean Time To Repair',
      work_order: 'Formal request for maintenance work',
      downtime: 'Period when equipment is not operational',
      spare_part: 'Replacement component kept in inventory',
      bom: 'Bill of Materials - parts list',
      oem: 'Original Equipment Manufacturer',
      cmms: 'Computerized Maintenance Management System',
    },
    entityAliases: {
      task: ['work order', 'ticket', 'request', 'job'],
      workflow: ['procedure', 'protocol', 'routine'],
      project: ['maintenance program', 'overhaul', 'shutdown'],
      item: ['part', 'component', 'spare', 'consumable'],
      asset: ['equipment', 'machine', 'unit', 'system'],
    },
    defaultPatterns: {
      typicalWorkflowStages: [
        'Request',
        'Triage',
        'Schedule',
        'Execute',
        'Verify',
        'Close',
      ],
      commonPriorities: ['critical', 'urgent', 'routine', 'scheduled'],
      standardRoles: ['technician', 'supervisor', 'planner', 'storekeeper'],
    },
    detectionKeywords: [
      'maintenance',
      'repair',
      'equipment',
      'machine',
      'work order',
      'spare part',
      'downtime',
      'preventive',
      'corrective',
    ],
  },

  warehouse: {
    domain: 'warehouse',
    displayName: 'Warehouse & Logistics',
    description: 'Warehouse operations, inventory, and fulfillment',
    lingo: {
      pick: 'Selecting items from storage for an order',
      pack: 'Preparing items for shipment',
      putaway: 'Placing received goods in storage locations',
      cycle_count: 'Periodic inventory verification',
      wave: 'Group of orders processed together',
      lpn: 'License Plate Number - container identifier',
      wms: 'Warehouse Management System',
      fifo: 'First In First Out - inventory rotation',
      cross_dock: 'Direct transfer from receiving to shipping',
      slotting: 'Optimal placement of items in warehouse',
    },
    entityAliases: {
      task: ['pick', 'pack', 'putaway', 'count', 'move'],
      workflow: ['wave', 'batch', 'process'],
      project: ['inbound', 'outbound', 'transfer', 'return'],
      item: ['sku', 'product', 'case', 'pallet', 'unit'],
      asset: ['location', 'bin', 'zone', 'dock', 'equipment'],
    },
    defaultPatterns: {
      typicalWorkflowStages: ['Receive', 'Putaway', 'Store', 'Pick', 'Pack', 'Ship'],
      commonPriorities: ['same day', 'next day', 'standard', 'backorder'],
      standardRoles: ['picker', 'packer', 'receiver', 'supervisor', 'forklift operator'],
    },
    detectionKeywords: [
      'warehouse',
      'inventory',
      'pick',
      'pack',
      'ship',
      'fulfillment',
      'storage',
      'receiving',
      'logistics',
    ],
  },

  construction: {
    domain: 'construction',
    displayName: 'Construction & Building',
    description: 'Construction projects, trades, and site management',
    lingo: {
      rfi: 'Request For Information',
      submittal: 'Document submitted for approval',
      punch_list: 'List of items to complete before project close',
      change_order: 'Modification to original contract scope',
      daily_log: 'Record of daily site activities',
      safety_meeting: 'Regular safety briefing (toolbox talk)',
      milestone: 'Key project checkpoint',
      retainage: 'Percentage held back until completion',
      substantial_completion: 'Project usable but not fully complete',
      closeout: 'Final project documentation and handover',
    },
    entityAliases: {
      task: ['punch item', 'action', 'issue', 'deficiency'],
      workflow: ['process', 'procedure', 'sequence'],
      project: ['job', 'site', 'building', 'phase'],
      item: ['material', 'equipment', 'tool', 'supply'],
      asset: ['drawing', 'spec', 'submittal', 'document'],
    },
    defaultPatterns: {
      typicalWorkflowStages: [
        'Planning',
        'Permitting',
        'Foundation',
        'Framing',
        'MEP',
        'Finishing',
        'Inspection',
        'Closeout',
      ],
      commonPriorities: ['safety', 'critical path', 'weather dependent', 'standard'],
      standardRoles: [
        'project manager',
        'superintendent',
        'foreman',
        'subcontractor',
        'inspector',
      ],
    },
    detectionKeywords: [
      'construction',
      'building',
      'site',
      'contractor',
      'rfi',
      'submittal',
      'punch list',
      'inspection',
      'trade',
    ],
  },

  multi: {
    domain: 'multi',
    displayName: 'General',
    description: 'Cross-domain or unspecified context',
    lingo: {},
    entityAliases: {
      task: ['task', 'action', 'to-do', 'item'],
      workflow: ['workflow', 'process', 'pipeline'],
      project: ['project', 'initiative'],
      item: ['item', 'thing', 'object'],
      asset: ['asset', 'resource', 'file'],
    },
    defaultPatterns: {
      typicalWorkflowStages: ['Start', 'In Progress', 'Review', 'Complete'],
      commonPriorities: ['high', 'medium', 'low'],
      standardRoles: ['owner', 'assignee', 'reviewer'],
    },
    detectionKeywords: [],
  },
};

/**
 * Detect domain from input text
 */
export function detectDomain(input: string): Domain {
  const normalizedInput = input.toLowerCase();
  let bestMatch: Domain = 'multi';
  let bestScore = 0;

  for (const [domain, pack] of Object.entries(DOMAIN_PACKS)) {
    if (domain === 'multi') continue;

    let score = 0;
    for (const keyword of pack.detectionKeywords) {
      if (normalizedInput.includes(keyword)) {
        score++;
      }
    }
    // Also check lingo terms
    for (const term of Object.keys(pack.lingo)) {
      if (normalizedInput.includes(term.replace('_', ' '))) {
        score += 0.5;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = domain as Domain;
    }
  }

  return bestMatch;
}

/**
 * Get compact lingo summary for injection (keeps tokens low)
 */
export function getCompactLingo(domain: Domain, maxTerms: number = 10): string {
  const pack = DOMAIN_PACKS[domain];
  if (!pack || Object.keys(pack.lingo).length === 0) {
    return '';
  }

  const terms = Object.entries(pack.lingo)
    .slice(0, maxTerms)
    .map(([term, def]) => `- **${term.replace('_', ' ')}**: ${def}`)
    .join('\n');

  return `### ${pack.displayName} Terminology\n${terms}`;
}

/**
 * Resolve domain-specific alias to canonical entity type
 */
export function resolveEntityAlias(alias: string, domain: Domain): string | null {
  const pack = DOMAIN_PACKS[domain];
  const normalizedAlias = alias.toLowerCase();

  for (const [entityType, aliases] of Object.entries(pack.entityAliases)) {
    if (aliases.some((a) => normalizedAlias.includes(a))) {
      return entityType;
    }
  }

  // Fall back to multi domain
  if (domain !== 'multi') {
    return resolveEntityAlias(alias, 'multi');
  }

  return null;
}
