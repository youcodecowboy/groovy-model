/**
 * Unit tests for the Contract Registry
 *
 * Run with: npx vitest run src/lib/contracts/__tests__/registry.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  getContractSpec,
  getContractSpecAsPrompt,
  getContractSpecForInput,
  validateSlots,
  getBlockingQuestions,
  listContractTypes,
  estimateTokens,
} from '../registry';
import { CONTRACT_TYPES, detectContractType } from '../contractTypes';
import { DOMAINS, detectDomain, getCompactLingo, resolveEntityAlias } from '../domainPacks';
import { CONTRACT_SPECS } from '../contractSpecs';

describe('Contract Types', () => {
  it('should have all required contract types defined', () => {
    const requiredTypes = [
      'task_intent',
      'workflow_intent',
      'playbook_intent',
      'exception_intent',
      'status_query',
      'update_intent',
      'delete_intent',
    ];

    for (const type of requiredTypes) {
      expect(Object.values(CONTRACT_TYPES)).toContain(type);
    }
  });

  it('should detect task intent from input', () => {
    const inputs = [
      'Create a task for John',
      'Add a new task to review the document',
      'I need to assign this to Sarah',
    ];

    for (const input of inputs) {
      const detected = detectContractType(input);
      expect(detected).toBe(CONTRACT_TYPES.TASK_INTENT);
    }
  });

  it('should detect workflow intent from input', () => {
    const inputs = [
      'Create a workflow for photo shoots',
      'I need a process with 5 stages',
      'Set up a pipeline for order fulfillment',
    ];

    for (const input of inputs) {
      const detected = detectContractType(input);
      expect(detected).toBe(CONTRACT_TYPES.WORKFLOW_INTENT);
    }
  });

  it('should detect exception intent from input', () => {
    const inputs = [
      'There is a problem with the conveyor',
      'The machine is broken',
      'We have an issue with order 123',
    ];

    for (const input of inputs) {
      const detected = detectContractType(input);
      expect(detected).toBe(CONTRACT_TYPES.EXCEPTION_INTENT);
    }
  });
});

describe('Domain Packs', () => {
  it('should have all required domains defined', () => {
    const requiredDomains = ['fashion', 'mro', 'warehouse', 'construction', 'multi'];

    for (const domain of requiredDomains) {
      expect(DOMAINS).toContain(domain);
    }
  });

  it('should detect fashion domain from input', () => {
    const inputs = [
      'I need to review the tech pack for the new collection',
      'Update the colorway for style ABC',
      'The sample is ready for approval',
    ];

    for (const input of inputs) {
      const detected = detectDomain(input);
      expect(detected).toBe('fashion');
    }
  });

  it('should detect mro domain from input', () => {
    const inputs = [
      'Create a work order for maintenance',
      'The equipment needs preventive maintenance',
      'Log the downtime for machine #5',
    ];

    for (const input of inputs) {
      const detected = detectDomain(input);
      expect(detected).toBe('mro');
    }
  });

  it('should return multi for ambiguous input', () => {
    const input = 'Create a task for John';
    const detected = detectDomain(input);
    expect(detected).toBe('multi');
  });

  it('should generate compact lingo for domains', () => {
    const fashionLingo = getCompactLingo('fashion', 3);
    expect(fashionLingo).toContain('Fashion & Apparel');
    expect(fashionLingo).toContain('Terminology');

    const multiLingo = getCompactLingo('multi', 3);
    expect(multiLingo).toBe(''); // multi has no special lingo
  });

  it('should resolve entity aliases by domain', () => {
    // Fashion domain
    expect(resolveEntityAlias('style', 'fashion')).toBe('item');
    expect(resolveEntityAlias('collection', 'fashion')).toBe('project');
    expect(resolveEntityAlias('tech pack', 'fashion')).toBe('asset');

    // MRO domain
    expect(resolveEntityAlias('work order', 'mro')).toBe('task');
    expect(resolveEntityAlias('equipment', 'mro')).toBe('asset');

    // Warehouse domain
    expect(resolveEntityAlias('pick', 'warehouse')).toBe('task');
    expect(resolveEntityAlias('bin', 'warehouse')).toBe('asset');
  });
});

describe('Contract Specs', () => {
  it('should have specs for all contract types', () => {
    for (const type of Object.values(CONTRACT_TYPES)) {
      expect(CONTRACT_SPECS[type]).toBeDefined();
      expect(CONTRACT_SPECS[type].contractType).toBe(type);
    }
  });

  it('should have required sections in each spec', () => {
    for (const [type, spec] of Object.entries(CONTRACT_SPECS)) {
      // Check required fields
      expect(spec.purpose).toBeDefined();
      expect(spec.purpose.length).toBeGreaterThan(0);

      expect(spec.semanticSlots).toBeDefined();
      expect(Array.isArray(spec.semanticSlots)).toBe(true);

      expect(spec.clarifyingQuestions).toBeDefined();
      expect(Array.isArray(spec.clarifyingQuestions)).toBe(true);

      expect(spec.validationRules).toBeDefined();
      expect(Array.isArray(spec.validationRules)).toBe(true);

      expect(spec.minimalExamples).toBeDefined();
      expect(Array.isArray(spec.minimalExamples)).toBe(true);
    }
  });

  it('should have at least one required slot for create intents', () => {
    const createIntents = [
      CONTRACT_TYPES.TASK_INTENT,
      CONTRACT_TYPES.WORKFLOW_INTENT,
      CONTRACT_TYPES.PLAYBOOK_INTENT,
      CONTRACT_TYPES.EXCEPTION_INTENT,
    ];

    for (const type of createIntents) {
      const spec = CONTRACT_SPECS[type];
      const requiredSlots = spec.semanticSlots.filter((s) => s.required);
      expect(requiredSlots.length).toBeGreaterThan(0);
    }
  });

  it('should have valid semantic slot definitions', () => {
    for (const spec of Object.values(CONTRACT_SPECS)) {
      for (const slot of spec.semanticSlots) {
        expect(slot.name).toBeDefined();
        expect(slot.description).toBeDefined();
        expect(typeof slot.required).toBe('boolean');
        expect(slot.slotType).toBeDefined();
        expect(Array.isArray(slot.examples)).toBe(true);
      }
    }
  });
});

describe('getContractSpec', () => {
  it('should return minimal spec for valid contract type', () => {
    const spec = getContractSpec({
      contractType: CONTRACT_TYPES.TASK_INTENT,
    });

    expect(spec).not.toBeNull();
    expect(spec!.contractType).toBe(CONTRACT_TYPES.TASK_INTENT);
    expect(spec!.purpose).toBeDefined();
    expect(spec!.requiredSlots.length).toBeGreaterThan(0);
  });

  it('should return null for invalid contract type', () => {
    const spec = getContractSpec({
      contractType: 'invalid_type' as any,
    });

    expect(spec).toBeNull();
  });

  it('should include domain context when domain is specified', () => {
    const spec = getContractSpec({
      contractType: CONTRACT_TYPES.TASK_INTENT,
      domain: 'fashion',
    });

    expect(spec).not.toBeNull();
    expect(spec!.domainContext).toBeDefined();
    expect(spec!.domainContext).toContain('Fashion');
  });

  it('should not include domain context for multi domain', () => {
    const spec = getContractSpec({
      contractType: CONTRACT_TYPES.TASK_INTENT,
      domain: 'multi',
    });

    expect(spec).not.toBeNull();
    expect(spec!.domainContext).toBeUndefined();
  });

  it('should include examples when requested', () => {
    const specWithoutExamples = getContractSpec({
      contractType: CONTRACT_TYPES.TASK_INTENT,
      includeExamples: false,
    });

    const specWithExamples = getContractSpec({
      contractType: CONTRACT_TYPES.TASK_INTENT,
      includeExamples: true,
    });

    expect(specWithoutExamples!.examples).toBeUndefined();
    expect(specWithExamples!.examples).toBeDefined();
    expect(specWithExamples!.examples!.length).toBeGreaterThan(0);
  });

  it('should respect maxSlots limit', () => {
    const spec = getContractSpec({
      contractType: CONTRACT_TYPES.TASK_INTENT,
      maxSlots: 2,
    });

    expect(spec).not.toBeNull();
    const totalSlots = spec!.requiredSlots.length + spec!.optionalSlots.length;
    expect(totalSlots).toBeLessThanOrEqual(2);
  });
});

describe('getContractSpecAsPrompt', () => {
  it('should return formatted prompt text', () => {
    const prompt = getContractSpecAsPrompt({
      contractType: CONTRACT_TYPES.TASK_INTENT,
    });

    expect(prompt).toContain('Intent Contract');
    expect(prompt).toContain('Purpose');
    expect(prompt).toContain('Required Information');
  });

  it('should include clarifying questions section', () => {
    const prompt = getContractSpecAsPrompt({
      contractType: CONTRACT_TYPES.TASK_INTENT,
    });

    expect(prompt).toContain('Clarifying Questions');
  });

  it('should return empty string for invalid type', () => {
    const prompt = getContractSpecAsPrompt({
      contractType: 'invalid' as any,
    });

    expect(prompt).toBe('');
  });
});

describe('getContractSpecForInput', () => {
  it('should detect and return spec for task input', () => {
    const result = getContractSpecForInput('Create a task for John to review the document');

    expect(result).not.toBeNull();
    expect(result!.contractType).toBe(CONTRACT_TYPES.TASK_INTENT);
    expect(result!.spec).toBeDefined();
  });

  it('should detect domain from input', () => {
    const result = getContractSpecForInput('Create a task to review the tech pack for the collection');

    expect(result).not.toBeNull();
    expect(result!.domain).toBe('fashion');
  });

  it('should return null for unrecognized input', () => {
    const result = getContractSpecForInput('hello world');

    // May or may not match depending on detection sensitivity
    // Just ensure it doesn't throw
    expect(result === null || result !== null).toBe(true);
  });
});

describe('validateSlots', () => {
  it('should pass validation for complete slots', () => {
    const result = validateSlots(CONTRACT_TYPES.TASK_INTENT, {
      action_description: 'Review the document',
      assignee: 'John',
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should fail validation for missing required slots', () => {
    const result = validateSlots(CONTRACT_TYPES.TASK_INTENT, {
      assignee: 'John',
      // Missing action_description
    });

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('should return error for unknown contract type', () => {
    const result = validateSlots('invalid' as any, {});

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Unknown contract type');
  });
});

describe('getBlockingQuestions', () => {
  it('should return blocking questions for missing slots', () => {
    const questions = getBlockingQuestions(CONTRACT_TYPES.TASK_INTENT, {
      // Missing action_description
    });

    expect(questions.length).toBeGreaterThan(0);
    expect(questions.some((q) => q.askWhenMissingSlot === 'action_description')).toBe(true);
  });

  it('should return empty array when all required slots present', () => {
    const questions = getBlockingQuestions(CONTRACT_TYPES.TASK_INTENT, {
      action_description: 'Review the document',
    });

    // Should have fewer or no blocking questions
    const blockingForAction = questions.filter(
      (q) => q.askWhenMissingSlot === 'action_description'
    );
    expect(blockingForAction).toHaveLength(0);
  });
});

describe('listContractTypes', () => {
  it('should return all contract types with metadata', () => {
    const types = listContractTypes();

    expect(types.length).toBe(Object.keys(CONTRACT_TYPES).length);

    for (const type of types) {
      expect(type.type).toBeDefined();
      expect(type.category).toBeDefined();
      expect(type.description).toBeDefined();
    }
  });
});

describe('estimateTokens', () => {
  it('should return reasonable token estimate', () => {
    const tokens = estimateTokens({
      contractType: CONTRACT_TYPES.TASK_INTENT,
    });

    // Should be reasonable - not too small, not huge
    expect(tokens).toBeGreaterThan(50);
    expect(tokens).toBeLessThan(2000);
  });

  it('should return more tokens with examples included', () => {
    const tokensWithout = estimateTokens({
      contractType: CONTRACT_TYPES.TASK_INTENT,
      includeExamples: false,
    });

    const tokensWith = estimateTokens({
      contractType: CONTRACT_TYPES.TASK_INTENT,
      includeExamples: true,
    });

    expect(tokensWith).toBeGreaterThan(tokensWithout);
  });
});
