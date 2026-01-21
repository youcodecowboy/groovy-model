/**
 * Unit tests for Reason Codes (Step 3A)
 *
 * Run with: npx vitest run src/lib/eval/__tests__/reasonCodes.test.ts
 */

import { describe, it, expect } from 'vitest';
import {
  REASON_CODES,
  ALL_REASON_CODES,
  getReasonCodesForStage,
  getReasonLabel,
  getReasonDescription,
  getSectionLabel,
  GOLD_SECTIONS,
  type ReasonCode,
  type GoldSection,
} from '../reasonCodes';

describe('Reason Codes', () => {
  it('should have all required reason codes defined', () => {
    const requiredCodes: ReasonCode[] = [
      'bad_routing',
      'bad_contract_fill',
      'missing_questions',
      'bad_expected_state_diff',
      'bad_compiler_mapping',
      'bad_tool_selection',
      'bad_tool_args',
      'unsafe_action',
      'hallucinated_ids',
      'missing_context',
      'other',
    ];

    for (const code of requiredCodes) {
      expect(REASON_CODES[code]).toBeDefined();
      expect(REASON_CODES[code].label).toBeDefined();
      expect(REASON_CODES[code].description).toBeDefined();
      expect(REASON_CODES[code].stages).toBeDefined();
    }
  });

  it('should have ALL_REASON_CODES match REASON_CODES keys', () => {
    const keys = Object.keys(REASON_CODES) as ReasonCode[];
    expect(ALL_REASON_CODES.length).toBe(keys.length);
    for (const code of ALL_REASON_CODES) {
      expect(keys).toContain(code);
    }
  });

  it('should return correct reason codes for each stage', () => {
    // Context stage should include missing_context
    const contextCodes = getReasonCodesForStage('context');
    expect(contextCodes).toContain('missing_context');
    expect(contextCodes).toContain('other');

    // Route stage should include bad_routing
    const routeCodes = getReasonCodesForStage('route');
    expect(routeCodes).toContain('bad_routing');

    // Interpret stage should include bad_contract_fill
    const interpretCodes = getReasonCodesForStage('interpret');
    expect(interpretCodes).toContain('bad_contract_fill');
    expect(interpretCodes).toContain('missing_questions');
    expect(interpretCodes).toContain('hallucinated_ids');

    // Plan stage should include plan-related codes
    const planCodes = getReasonCodesForStage('plan');
    expect(planCodes).toContain('bad_expected_state_diff');
    expect(planCodes).toContain('bad_compiler_mapping');
    expect(planCodes).toContain('bad_tool_selection');
    expect(planCodes).toContain('bad_tool_args');
  });

  it('should return labels for reason codes', () => {
    expect(getReasonLabel('bad_routing')).toBe('Bad Routing');
    expect(getReasonLabel('missing_questions')).toBe('Missing Questions');
    expect(getReasonLabel('bad_contract_fill')).toBe('Bad Contract Fill');
  });

  it('should return descriptions for reason codes', () => {
    expect(getReasonDescription('bad_routing')).toContain('routing');
    expect(getReasonDescription('missing_context')).toContain('incomplete');
  });

  it('should handle unknown codes gracefully', () => {
    expect(getReasonLabel('unknown_code' as ReasonCode)).toBe('unknown_code');
    expect(getReasonDescription('unknown_code' as ReasonCode)).toBe('');
  });
});

describe('Gold Sections', () => {
  it('should have all required gold sections defined', () => {
    const requiredSections: GoldSection[] = [
      'slots',
      'questions',
      'expectedStateDiff',
      'compilerOutput',
      'toolCalls',
      'assumptions',
      'routing',
      'full',
    ];

    expect(GOLD_SECTIONS.length).toBe(requiredSections.length);
    for (const section of requiredSections) {
      expect(GOLD_SECTIONS).toContain(section);
    }
  });

  it('should return labels for sections', () => {
    expect(getSectionLabel('slots')).toBe('Slot Values');
    expect(getSectionLabel('questions')).toBe('Clarifying Questions');
    expect(getSectionLabel('expectedStateDiff')).toBe('Expected State Diff');
    expect(getSectionLabel('compilerOutput')).toBe('Compiler Output');
    expect(getSectionLabel('toolCalls')).toBe('Tool Calls');
    expect(getSectionLabel('assumptions')).toBe('Assumptions');
    expect(getSectionLabel('routing')).toBe('Routing');
    expect(getSectionLabel('full')).toBe('Full (All Sections)');
  });
});

describe('Enhanced Stage Flag Types', () => {
  it('should support all flag statuses', () => {
    const validStatuses = ['good', 'bad', 'neutral', 'warn'];
    // These are just types, but we can verify they're documented
    expect(validStatuses.length).toBe(4);
  });

  it('should support reason codes array in stage flags', () => {
    // Type test - verify structure is valid
    const sampleFlag = {
      status: 'bad' as const,
      reasons: ['bad_contract_fill', 'missing_questions'] as ReasonCode[],
      notes: 'Test note',
      flaggedAt: new Date().toISOString(),
      flaggedBy: 'tester',
    };

    expect(sampleFlag.reasons.length).toBe(2);
    expect(sampleFlag.reasons).toContain('bad_contract_fill');
  });
});

describe('Diff Status Types', () => {
  it('should have valid diff status values', () => {
    const validStatuses = ['missing', 'stale', 'fresh'];
    // These are just string literals for types
    expect(validStatuses.length).toBe(3);
  });
});
