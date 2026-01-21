import type { DetectedEntity, EntityType } from './types';

// Patterns for detecting entity types from user input
const ENTITY_PATTERNS: Record<EntityType, RegExp[]> = {
  task: [
    /\b(task|tasks|todo|todos|action item|action items|work item|work items)\b/i,
    /\b(assign|complete|finish|do)\s+(the|a|this)\s+\w+/i,
  ],
  workflow: [
    /\b(workflow|workflows|process|processes|procedure|procedures|flow|flows)\b/i,
    /\b(step|steps|stage|stages|phase|phases)\s+in\s+(the|a)/i,
  ],
  workflow_stage: [
    /\b(stage|stages|step|steps|phase|phases)\b/i,
    /\b(move|advance|progress)\s+to\s+(next|previous)/i,
    /\b(current|next|previous)\s+stage/i,
  ],
  project: [
    /\b(project|projects|initiative|initiatives)\b/i,
    /\b(create|start|launch|kick off)\s+(a|the|new)\s+project/i,
  ],
  campaign: [
    /\b(campaign|campaigns|drop|drops|launch|launches|collection|collections)\b/i,
    /\b(marketing|sales|production)\s+campaign/i,
    /\b(spring|summer|fall|winter|holiday)\s+(drop|collection|campaign)/i,
  ],
  playbook: [
    /\b(playbook|playbooks|template|templates|blueprint|blueprints|runbook|runbooks)\b/i,
    /\b(standard|default)\s+(process|workflow|procedure)/i,
  ],
  item: [
    /\b(item|items|product|products|sku|skus|unit|units)\b/i,
    /\b(inventory|stock|material|materials)\b/i,
  ],
  asset: [
    /\b(asset|assets|equipment|machine|machines|tool|tools|vehicle|vehicles)\b/i,
    /\b(tail|aircraft|plane|fleet)\b/i, // MRO-specific
    /\b(facility|facilities|site|sites|location|locations)\b/i,
  ],
};

// Domain-specific boosters - increase confidence when domain matches
const DOMAIN_BOOSTERS: Record<string, Partial<Record<EntityType, number>>> = {
  fashion: {
    campaign: 0.2, // "drop" is common in fashion
    item: 0.15, // "SKU" is common
  },
  construction: {
    project: 0.2, // Construction is project-centric
    task: 0.1,
    workflow_stage: 0.1, // Phases are important
  },
  mro: {
    asset: 0.25, // Aircraft/equipment focus
    workflow: 0.15, // Work packages
    task: 0.1,
  },
};

export class EntityDetector {
  /**
   * Detect entity types mentioned in user input
   * Returns entities sorted by confidence
   */
  detect(input: string, domain?: string): DetectedEntity[] {
    const detected: DetectedEntity[] = [];
    const inputLower = input.toLowerCase();

    for (const [entityType, patterns] of Object.entries(ENTITY_PATTERNS)) {
      const matchedTerms: string[] = [];
      let baseConfidence = 0;

      for (const pattern of patterns) {
        const matches = inputLower.match(pattern);
        if (matches) {
          matchedTerms.push(matches[0]);
          // First pattern match = 0.6, additional matches add 0.15 each
          baseConfidence = baseConfidence === 0 ? 0.6 : Math.min(baseConfidence + 0.15, 0.95);
        }
      }

      if (matchedTerms.length > 0) {
        // Apply domain booster
        let confidence = baseConfidence;
        if (domain && DOMAIN_BOOSTERS[domain]?.[entityType as EntityType]) {
          confidence = Math.min(confidence + DOMAIN_BOOSTERS[domain][entityType as EntityType]!, 0.98);
        }

        detected.push({
          entityType,
          confidence,
          matchedTerms: [...new Set(matchedTerms)], // Dedupe
        });
      }
    }

    // Sort by confidence descending
    detected.sort((a, b) => b.confidence - a.confidence);

    return detected;
  }

  /**
   * Get just the entity type names (for convenience)
   */
  detectTypes(input: string, domain?: string): string[] {
    return this.detect(input, domain).map((e) => e.entityType);
  }

  /**
   * Check if a specific entity type is mentioned
   */
  hasEntity(input: string, entityType: EntityType): boolean {
    const patterns = ENTITY_PATTERNS[entityType];
    if (!patterns) return false;

    const inputLower = input.toLowerCase();
    return patterns.some((pattern) => pattern.test(inputLower));
  }

  /**
   * Get high-confidence entities only (confidence >= threshold)
   */
  detectHighConfidence(input: string, domain?: string, threshold = 0.7): DetectedEntity[] {
    return this.detect(input, domain).filter((e) => e.confidence >= threshold);
  }
}

// Singleton instance for convenience
export const entityDetector = new EntityDetector();
