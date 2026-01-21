/**
 * Unit tests for Concept Packs (STEP 3B)
 *
 * Run with: npx vitest run src/lib/context/__tests__/concept-packs.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  CONCEPT_PACKS,
  GROOVY_CONCEPTS_CORE,
  TASK_CONCEPTS_EXTENDED,
  WORKFLOW_CONCEPTS_EXTENDED,
  PLAYBOOK_CONCEPTS_EXTENDED,
  getConceptPack,
  getCoreConceptsContent,
  getExtendedConceptContent,
  getConceptPackContent,
  CONCEPT_PACKS_VERSION,
} from '../concept-packs';

describe('Concept Packs Registry', () => {
  it('should have version defined', () => {
    expect(CONCEPT_PACKS_VERSION).toBeDefined();
    expect(typeof CONCEPT_PACKS_VERSION).toBe('string');
  });

  it('should have all required concept packs', () => {
    expect(CONCEPT_PACKS.groovy_concepts_core).toBeDefined();
    expect(CONCEPT_PACKS.task_concepts_extended).toBeDefined();
    expect(CONCEPT_PACKS.workflow_concepts_extended).toBeDefined();
    expect(CONCEPT_PACKS.playbook_concepts_extended).toBeDefined();
  });

  it('should have valid structure for all packs', () => {
    for (const pack of Object.values(CONCEPT_PACKS)) {
      expect(pack.packId).toBeDefined();
      expect(pack.version).toBeDefined();
      expect(pack.title).toBeDefined();
      expect(pack.content).toBeDefined();
      expect(pack.estimatedTokens).toBeGreaterThan(0);
    }
  });
});

describe('GROOVY_CONCEPTS_CORE', () => {
  it('should define Task concept', () => {
    expect(GROOVY_CONCEPTS_CORE.content).toContain('## TASK');
    expect(GROOVY_CONCEPTS_CORE.content).toContain('single, actionable unit of work');
  });

  it('should define Workflow concept', () => {
    expect(GROOVY_CONCEPTS_CORE.content).toContain('## WORKFLOW');
    expect(GROOVY_CONCEPTS_CORE.content).toContain('multi-stage');
  });

  it('should define Playbook concept', () => {
    expect(GROOVY_CONCEPTS_CORE.content).toContain('## PLAYBOOK');
    expect(GROOVY_CONCEPTS_CORE.content).toContain('automation');
  });

  it('should include the critical distinction about playbook tasks', () => {
    expect(GROOVY_CONCEPTS_CORE.content).toContain('RECIPES');
    expect(GROOVY_CONCEPTS_CORE.content).toContain('not live tasks');
  });

  it('should include quick decision guide', () => {
    expect(GROOVY_CONCEPTS_CORE.content).toContain('QUICK DECISION GUIDE');
  });

  it('should include what each concept is NOT', () => {
    expect(GROOVY_CONCEPTS_CORE.content).toContain('What Task is NOT');
    expect(GROOVY_CONCEPTS_CORE.content).toContain('What Workflow is NOT');
    expect(GROOVY_CONCEPTS_CORE.content).toContain('What Playbook is NOT');
  });
});

describe('Extended Concept Packs', () => {
  it('TASK_CONCEPTS_EXTENDED should have operation details', () => {
    expect(TASK_CONCEPTS_EXTENDED.content).toContain('task.create');
    expect(TASK_CONCEPTS_EXTENDED.content).toContain('task.update');
    expect(TASK_CONCEPTS_EXTENDED.content).toContain('task.assign');
  });

  it('TASK_CONCEPTS_EXTENDED should explain Task vs TaskRecipe', () => {
    expect(TASK_CONCEPTS_EXTENDED.content).toContain('Task vs TaskRecipe');
    expect(TASK_CONCEPTS_EXTENDED.content).toContain('Live');
    expect(TASK_CONCEPTS_EXTENDED.content).toContain('Template');
  });

  it('WORKFLOW_CONCEPTS_EXTENDED should have stage operations', () => {
    expect(WORKFLOW_CONCEPTS_EXTENDED.content).toContain('workflow.create');
    expect(WORKFLOW_CONCEPTS_EXTENDED.content).toContain('workflow.stage.add');
  });

  it('WORKFLOW_CONCEPTS_EXTENDED should explain Workflow vs Sequence', () => {
    expect(WORKFLOW_CONCEPTS_EXTENDED.content).toContain('Workflow vs Sequence');
  });

  it('PLAYBOOK_CONCEPTS_EXTENDED should explain triggers', () => {
    expect(PLAYBOOK_CONCEPTS_EXTENDED.content).toContain('Trigger Types');
    expect(PLAYBOOK_CONCEPTS_EXTENDED.content).toContain('Event');
    expect(PLAYBOOK_CONCEPTS_EXTENDED.content).toContain('Schedule');
  });

  it('PLAYBOOK_CONCEPTS_EXTENDED should explain task recipe variables', () => {
    expect(PLAYBOOK_CONCEPTS_EXTENDED.content).toContain('Task Recipe Variables');
  });
});

describe('getConceptPack', () => {
  it('should return pack for valid ID', () => {
    const pack = getConceptPack('groovy_concepts_core');
    expect(pack).not.toBeNull();
    expect(pack!.packId).toBe('groovy_concepts_core');
  });

  it('should return null for invalid ID', () => {
    const pack = getConceptPack('invalid_pack');
    expect(pack).toBeNull();
  });
});

describe('getCoreConceptsContent', () => {
  it('should return core concepts content', () => {
    const content = getCoreConceptsContent();
    expect(content).toBe(GROOVY_CONCEPTS_CORE.content);
    expect(content).toContain('## TASK');
  });
});

describe('getExtendedConceptContent', () => {
  it('should return task extended content', () => {
    const content = getExtendedConceptContent('task');
    expect(content).toBe(TASK_CONCEPTS_EXTENDED.content);
  });

  it('should return workflow extended content', () => {
    const content = getExtendedConceptContent('workflow');
    expect(content).toBe(WORKFLOW_CONCEPTS_EXTENDED.content);
  });

  it('should return playbook extended content', () => {
    const content = getExtendedConceptContent('playbook');
    expect(content).toBe(PLAYBOOK_CONCEPTS_EXTENDED.content);
  });
});

describe('getConceptPackContent', () => {
  it('should return core content by default', () => {
    const result = getConceptPackContent({});

    expect(result.content).toContain('## TASK');
    expect(result.packsIncluded).toContain('groovy_concepts_core');
    expect(result.estimatedTokens).toBeGreaterThan(0);
  });

  it('should include extended packs when specified', () => {
    const result = getConceptPackContent({
      includeExtended: ['task', 'workflow'],
    });

    expect(result.content).toContain('## TASK'); // From core
    expect(result.content).toContain('task.create'); // From task extended
    expect(result.content).toContain('workflow.stage.add'); // From workflow extended
    expect(result.packsIncluded).toContain('task_concepts_extended');
    expect(result.packsIncluded).toContain('workflow_concepts_extended');
  });

  it('should respect token budget', () => {
    const result = getConceptPackContent({
      includeExtended: ['task', 'workflow', 'playbook'],
      maxTokens: 500, // Very low budget
    });

    // Should at least include core
    expect(result.packsIncluded).toContain('groovy_concepts_core');
    expect(result.estimatedTokens).toBeLessThanOrEqual(500 + GROOVY_CONCEPTS_CORE.estimatedTokens);
  });

  it('should not exceed max tokens significantly', () => {
    const result = getConceptPackContent({
      includeExtended: ['task', 'workflow', 'playbook'],
      maxTokens: 2000,
    });

    expect(result.estimatedTokens).toBeLessThanOrEqual(2000);
  });
});

describe('Concept Pack Content Quality', () => {
  it('core pack should have consistent formatting', () => {
    const content = GROOVY_CONCEPTS_CORE.content;

    // Should have markdown headers
    expect(content).toMatch(/^# /m);
    expect(content).toMatch(/^## /m);

    // Should have consistent section separators
    expect(content.split('---').length).toBeGreaterThan(1);
  });

  it('all packs should have reasonable token estimates', () => {
    for (const pack of Object.values(CONCEPT_PACKS)) {
      // Rough validation: ~4 chars per token
      const estimatedFromLength = Math.ceil(pack.content.length / 4);

      // Estimate should be within 50% of rough calculation
      expect(pack.estimatedTokens).toBeGreaterThan(estimatedFromLength * 0.5);
      expect(pack.estimatedTokens).toBeLessThan(estimatedFromLength * 1.5);
    }
  });
});
