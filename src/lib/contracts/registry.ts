/**
 * Contract Registry Module
 *
 * Provides semantic contract specifications for intent understanding.
 * Unlike entity contracts (which define data structures), these define
 * how to interpret and validate user intents.
 */

import {
  CONTRACT_TYPES,
  type ContractType,
  detectContractType,
  CONTRACT_TYPE_META,
} from './contractTypes';
import { type Domain, DOMAIN_PACKS, detectDomain, getCompactLingo } from './domainPacks';
import {
  CONTRACT_SPECS,
  type ContractSpec,
  type SemanticSlot,
  type ClarifyingQuestion,
} from './contractSpecs';

/**
 * Options for retrieving a contract spec
 */
export interface GetContractSpecOptions {
  contractType: ContractType;
  domain?: Domain;
  version?: string;
  includeExamples?: boolean; // Default false for minimal injection
  maxSlots?: number; // Limit slots for token efficiency
}

/**
 * Minimal contract spec for injection (token-efficient)
 */
export interface MinimalContractSpec {
  contractType: ContractType;
  purpose: string;
  requiredSlots: Array<{ name: string; description: string; examples: string[] }>;
  optionalSlots: Array<{ name: string; description: string }>;
  clarifyingQuestions: Array<{ slot: string; question: string; priority: string }>;
  validationSummary: string[];
  domainContext?: string; // Domain-specific lingo if applicable
  examples?: Array<{ input: string; slots: Record<string, string | string[]> }>;
}

/**
 * Get a minimal contract spec for injection into agent prompts.
 * Returns a token-efficient representation suitable for LLM context.
 */
export function getContractSpec(options: GetContractSpecOptions): MinimalContractSpec | null {
  const { contractType, domain = 'multi', includeExamples = false, maxSlots } = options;

  const spec = CONTRACT_SPECS[contractType];
  if (!spec) {
    return null;
  }

  // Separate required and optional slots
  let requiredSlots = spec.semanticSlots.filter((s) => s.required);
  let optionalSlots = spec.semanticSlots.filter((s) => !s.required);

  // Apply slot limit if specified
  if (maxSlots !== undefined) {
    const requiredCount = Math.min(requiredSlots.length, maxSlots);
    const optionalCount = Math.max(0, maxSlots - requiredCount);
    requiredSlots = requiredSlots.slice(0, requiredCount);
    optionalSlots = optionalSlots.slice(0, optionalCount);
  }

  // Build minimal representation
  const minimal: MinimalContractSpec = {
    contractType,
    purpose: spec.purpose,
    requiredSlots: requiredSlots.map((s) => ({
      name: s.name,
      description: s.description,
      examples: s.examples.slice(0, 2), // Limit examples
    })),
    optionalSlots: optionalSlots.map((s) => ({
      name: s.name,
      description: s.description,
    })),
    clarifyingQuestions: spec.clarifyingQuestions
      .filter((q) => q.priority === 'blocking' || q.priority === 'recommended')
      .map((q) => ({
        slot: q.askWhenMissingSlot,
        question: q.template,
        priority: q.priority,
      })),
    validationSummary: spec.validationRules
      .filter((r) => r.severity === 'error')
      .map((r) => r.description),
  };

  // Add domain context if not 'multi'
  if (domain !== 'multi') {
    const lingo = getCompactLingo(domain, 5);
    if (lingo) {
      minimal.domainContext = lingo;
    }
  }

  // Add examples if requested
  if (includeExamples && spec.minimalExamples.length > 0) {
    minimal.examples = spec.minimalExamples.slice(0, 2).map((ex) => ({
      input: ex.input,
      slots: ex.extractedSlots,
    }));
  }

  return minimal;
}

/**
 * Get contract spec formatted as injectable prompt text
 */
export function getContractSpecAsPrompt(options: GetContractSpecOptions): string {
  const spec = getContractSpec(options);
  if (!spec) {
    return '';
  }

  const parts: string[] = [
    `## Intent Contract: ${spec.contractType}`,
    `**Purpose:** ${spec.purpose}`,
    '',
    '### Required Information',
  ];

  for (const slot of spec.requiredSlots) {
    parts.push(`- **${slot.name}**: ${slot.description}`);
    if (slot.examples.length > 0) {
      parts.push(`  - Examples: ${slot.examples.join(', ')}`);
    }
  }

  if (spec.optionalSlots.length > 0) {
    parts.push('', '### Optional Information');
    for (const slot of spec.optionalSlots) {
      parts.push(`- **${slot.name}**: ${slot.description}`);
    }
  }

  if (spec.clarifyingQuestions.length > 0) {
    parts.push('', '### Clarifying Questions');
    for (const q of spec.clarifyingQuestions) {
      parts.push(`- If missing **${q.slot}**: "${q.question}"`);
    }
  }

  if (spec.validationSummary.length > 0) {
    parts.push('', '### Validation Rules');
    for (const rule of spec.validationSummary) {
      parts.push(`- ${rule}`);
    }
  }

  if (spec.domainContext) {
    parts.push('', spec.domainContext);
  }

  if (spec.examples && spec.examples.length > 0) {
    parts.push('', '### Examples');
    for (const ex of spec.examples) {
      parts.push(`Input: "${ex.input}"`);
      parts.push(`Extracted: ${JSON.stringify(ex.slots)}`);
      parts.push('');
    }
  }

  return parts.join('\n');
}

/**
 * Detect contract type and domain from input, then get appropriate spec
 */
export function getContractSpecForInput(
  input: string,
  options?: Partial<Omit<GetContractSpecOptions, 'contractType'>>
): { spec: MinimalContractSpec; contractType: ContractType; domain: Domain } | null {
  const contractType = detectContractType(input);
  if (!contractType) {
    return null;
  }

  const domain = options?.domain || detectDomain(input);
  const spec = getContractSpec({
    contractType,
    domain,
    ...options,
  });

  if (!spec) {
    return null;
  }

  return { spec, contractType, domain };
}

/**
 * Get all available contract types with their metadata
 */
export function listContractTypes(): Array<{
  type: ContractType;
  category: string;
  description: string;
}> {
  return Object.entries(CONTRACT_TYPE_META).map(([type, meta]) => ({
    type: type as ContractType,
    category: meta.category,
    description: meta.description,
  }));
}

/**
 * Validate extracted slots against a contract spec
 */
export function validateSlots(
  contractType: ContractType,
  extractedSlots: Record<string, unknown>
): { valid: boolean; errors: string[]; warnings: string[] } {
  const spec = CONTRACT_SPECS[contractType];
  if (!spec) {
    return { valid: false, errors: ['Unknown contract type'], warnings: [] };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  for (const rule of spec.validationRules) {
    if (rule.check) {
      const { slot, condition } = rule.check;

      if (slot && condition === 'not_empty') {
        const value = extractedSlots[slot];
        const isEmpty = value === undefined || value === null || value === '';

        if (isEmpty) {
          if (rule.severity === 'error') {
            errors.push(rule.description);
          } else if (rule.severity === 'warning') {
            warnings.push(rule.description);
          }
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Get blocking clarifying questions for missing slots
 */
export function getBlockingQuestions(
  contractType: ContractType,
  extractedSlots: Record<string, unknown>
): ClarifyingQuestion[] {
  const spec = CONTRACT_SPECS[contractType];
  if (!spec) {
    return [];
  }

  return spec.clarifyingQuestions.filter((q) => {
    if (q.priority !== 'blocking') return false;
    if (!q.askWhenMissingSlot) return false;

    const slotValue = extractedSlots[q.askWhenMissingSlot];
    return slotValue === undefined || slotValue === null || slotValue === '';
  });
}

/**
 * Estimate token count for a contract spec injection
 */
export function estimateTokens(options: GetContractSpecOptions): number {
  const prompt = getContractSpecAsPrompt(options);
  return Math.ceil(prompt.length / 4);
}
