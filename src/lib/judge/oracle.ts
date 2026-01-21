/**
 * Oracle Generator & Evaluator
 *
 * Uses GPT-4o to generate test cases WITH known-good answers (expected outputs).
 * The Gauntlet pipeline is then evaluated against these oracle answers for objective comparison.
 *
 * Flow:
 * 1. Oracle (GPT-4o) generates input + expected outputs (slots, tools, plan)
 * 2. Gauntlet (Llama) processes the input
 * 3. Oracle Evaluator compares Gauntlet output vs expected outputs
 */

import { jsonCompletion } from '../openai/client';
import type { PipelineRunResult } from '../pipeline';
import type { ToolDefinition } from '../tools/types';

// ============================================================================
// Types
// ============================================================================

export interface ExpectedSlot {
  name: string;
  value: string | number | boolean | null;
  confidence: 'high' | 'medium' | 'low';
  source?: string; // Where in the input this was extracted from
}

export interface ExpectedToolCall {
  tool_name: string;
  args: Record<string, unknown>;
  description: string;
  sequence: number;
  critical: boolean; // If missing this tool call, it's a major failure
}

export interface ExpectedQuestion {
  question: string;
  reason: string;
  blocking: boolean;
  priority: 'high' | 'medium' | 'low';
}

export interface OracleTestCase {
  // Input
  input: string;
  domain: 'fashion' | 'construction' | 'mro' | 'warehouse' | 'multi';
  difficulty: 'easy' | 'medium' | 'hard';

  // Metadata
  testCategory: string;
  focusAreas: string[];

  // Expected Outputs (the "oracle" answers)
  expected: {
    // What domain/intent should be detected
    detectedDomain: string;
    contractType: string;
    intentSummary: string;

    // What entities/slots should be extracted
    slots: ExpectedSlot[];

    // What tool calls should be generated
    toolCalls: ExpectedToolCall[];

    // What questions should be asked (if any)
    questions: ExpectedQuestion[];

    // Should it proceed without questions?
    shouldProceedWithoutQuestions: boolean;

    // Key assertions to verify
    assertions: string[];

    // What a correct action plan summary looks like
    planSummary: string;

    // Risk level assessment
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
  };

  // Generation metadata
  generatedBy: string;
  generatedAt: string;
}

export interface OracleGenerateOptions {
  domain?: OracleTestCase['domain'];
  difficulty?: OracleTestCase['difficulty'];
  count?: number;
  focusArea?: string;
  tools?: ToolDefinition[]; // Available tools to choose from
  model?: string;
}

export interface OracleComparisonResult {
  // Overall match score (0-100)
  overallMatch: number;

  // Domain/Intent matching
  domainMatch: boolean;
  contractTypeMatch: boolean;
  intentScore: number;

  // Slot extraction comparison
  slotComparison: {
    expected: number;
    found: number;
    correct: number;
    missing: string[];
    extra: string[];
    incorrect: Array<{ slot: string; expected: unknown; got: unknown }>;
    score: number;
  };

  // Tool call comparison
  toolComparison: {
    expected: number;
    found: number;
    correct: number;
    missing: string[];
    extra: string[];
    incorrectArgs: Array<{ tool: string; issue: string }>;
    criticalMissing: string[];
    score: number;
  };

  // Question comparison
  questionComparison: {
    expected: number;
    found: number;
    relevantAsked: number;
    unnecessaryAsked: number;
    criticalMissing: string[];
    score: number;
  };

  // Assertions
  assertionResults: Array<{
    assertion: string;
    passed: boolean;
    reason: string;
  }>;

  // Summary
  summary: string;
  criticalFailures: string[];
  suggestions: string[];
}

// ============================================================================
// Oracle Generator Prompt
// ============================================================================

const ORACLE_GENERATOR_PROMPT = `You are an expert test case generator for an INDUSTRIAL WORKFLOW MANAGEMENT AI pipeline.

CRITICAL CONTEXT: This is NOT a consumer shopping application. This is an enterprise B2B system used by:
- Factory production managers
- Construction site managers
- MRO (Maintenance, Repair, Operations) supervisors
- Warehouse operations managers

The users are industrial professionals managing complex workflows, purchase orders, production schedules, team assignments, and resource allocation.

## Domain Descriptions

**FASHION (Manufacturing)**
Users are production managers at garment/textile factories handling:
- Purchase Orders (POs) for bulk production runs
- Production workflow stages: cutting, sewing, finishing, QC, packing
- Team assignments: cutting team, sewing operators, QC inspectors
- Material requirements: fabric rolls, trims, labels, packaging
- Timelines: delivery deadlines, stage completion targets
Example: "PO #4521 came in for 2,000 units of style SKU-JACKET-001. Fabric is arriving next Monday. Need to run through cutting, sewing, finishing, and QC. Deadline is March 15th. Assign teams accordingly."

**CONSTRUCTION**
Users are project/site managers handling:
- Project phases: foundation, framing, electrical, plumbing, finishing
- Work orders and change orders
- Crew assignments: concrete crew, framing crew, electricians
- Material deliveries and equipment scheduling
- Safety compliance and inspections
- Timeline management with dependencies
Example: "Starting Phase 2 of the Riverside Plaza project. Need to coordinate framing crew with electrical rough-in. Steel delivery scheduled for Thursday. Inspector coming Friday for foundation sign-off."

**MRO (Maintenance, Repair, Operations)**
Users are maintenance supervisors handling:
- Preventive maintenance schedules
- Equipment repair work orders
- Spare parts inventory and procurement
- Technician assignments
- Downtime tracking and production impact
Example: "Line 3 conveyor motor showing high vibration readings. Schedule preventive maintenance before it fails. Check spare motor inventory. If none available, expedite procurement. Cannot afford unplanned downtime during peak season."

**WAREHOUSE**
Users are warehouse/logistics managers handling:
- Inbound/outbound shipment scheduling
- Pick/pack/ship workflows
- Inventory allocation and transfers
- Dock scheduling and carrier coordination
- Labor planning for shifts
Example: "Large inbound shipment arriving tomorrow - 15 pallets from Supplier ABC. Need to schedule dock door, receiving team, and put-away crew. Also have 3 outbound orders that need to ship by EOD."

## Pipeline Stages
1. Router - Detects domain (fashion/construction/mro/warehouse) and routes to appropriate contract type
2. Interpreter - Extracts slots/entities from the industrial prompt (PO numbers, quantities, SKUs, teams, timelines, etc.)
3. Gap Detector - Identifies missing required information for the workflow
4. Planner - Generates tool calls and action plan for the workflow
5. Verifier - Validates the plan is complete and safe to execute

## Your Task
Generate realistic INDUSTRIAL inputs along with EXACTLY what the correct outputs should be.
The inputs should sound like actual messages from factory managers, site supervisors, or operations leads.

Include specific details like:
- PO/Work Order numbers
- SKU codes, part numbers
- Quantities with units
- Team/crew names
- Specific dates and deadlines
- Stage/phase references
- Equipment or material names

For each test case, provide:
1. A realistic industrial prompt (NOT consumer/shopping language)
2. The EXACT correct outputs:
   - Which domain should be detected
   - Which contract type should be identified
   - What slots/entities should be extracted (PO numbers, quantities, teams, dates, etc.)
   - What tool calls should be generated (scheduling, assignment, inventory checks, etc.)
   - What clarifying questions should be asked (missing info for workflow execution)
   - Key assertions that must be true for a correct result

Be precise and deterministic. The expected outputs are the "ground truth" we compare against.

Return JSON with this structure:
{
  "testCases": [
    {
      "input": "The realistic INDUSTRIAL user input (factory manager, site manager, etc.)",
      "domain": "fashion|construction|mro|warehouse|multi",
      "difficulty": "easy|medium|hard",
      "testCategory": "slot_extraction|tool_selection|gap_detection|planning|edge_case",
      "focusAreas": ["specific", "aspects", "to", "test"],
      "expected": {
        "detectedDomain": "fashion",
        "contractType": "production_order|work_order|maintenance_request|shipment_task",
        "intentSummary": "Brief description of the industrial workflow being requested",
        "slots": [
          { "name": "po_number", "value": "PO-4521", "confidence": "high", "source": "PO #4521" },
          { "name": "quantity", "value": 2000, "confidence": "high", "source": "2,000 units" },
          { "name": "deadline", "value": "2024-03-15", "confidence": "high", "source": "March 15th" }
        ],
        "toolCalls": [
          { "tool_name": "schedule_production_stage", "args": { "stage": "cutting", "po_number": "PO-4521" }, "description": "Schedule cutting stage", "sequence": 1, "critical": true }
        ],
        "questions": [
          { "question": "Which cutting team should be assigned - Team A or Team B?", "reason": "Multiple teams available, need assignment", "blocking": true, "priority": "high" }
        ],
        "shouldProceedWithoutQuestions": false,
        "assertions": [
          "The plan must include all production stages in correct sequence",
          "Team assignments must be validated against availability"
        ],
        "planSummary": "Overall description of the production/workflow plan",
        "riskLevel": "low|medium|high|critical"
      }
    }
  ]
}`;

// ============================================================================
// Oracle Generator
// ============================================================================

export async function generateOracleTestCases(
  options: OracleGenerateOptions = {}
): Promise<{ testCases: OracleTestCase[]; model: string }> {
  const {
    domain,
    difficulty,
    count = 3,
    focusArea,
    tools,
    model = 'gpt-4o',
  } = options;

  // Build context
  const domainContext = domain
    ? `Focus on the ${domain} domain.`
    : 'Generate tests across different domains.';

  const difficultyContext = difficulty
    ? `Generate ${difficulty} difficulty test cases.`
    : 'Include a mix of easy, medium, and hard cases.';

  const focusContext = focusArea
    ? `Pay special attention to testing: ${focusArea}`
    : '';

  // Include available tools if provided - CRITICAL for realistic test cases
  const toolsContext = tools?.length
    ? `\n\n## AVAILABLE TOOLS (USE ONLY THESE)
The following tools are available in the system. Your expected toolCalls MUST use ONLY these tool names with valid arguments:

${tools.map(t =>
        `### ${t.tool_name}
Description: ${t.description}
Args Schema: ${JSON.stringify(t.args_schema_json, null, 2)}`
      ).join('\n\n')}

IMPORTANT: Do NOT invent tool names. Only use the tools listed above in your expected toolCalls.`
    : `\n\nNOTE: No tools provided. Generate expected toolCalls using generic tool patterns like:
- create_task, update_task, get_task
- schedule_stage, assign_team
- check_inventory, create_order
These are placeholders - actual tool names will vary by deployment.`;

  const userPrompt = `Generate ${count} oracle test cases.

${domainContext}
${difficultyContext}
${focusContext}
${toolsContext}

REQUIREMENTS:
1. Create realistic INDUSTRIAL inputs (factory manager, site supervisor style)
2. Provide EXACT expected outputs that serve as ground truth
3. For toolCalls, use ONLY the tool names listed above with valid argument structures
4. If the input is ambiguous, include expected clarifying questions
5. Include assertions that can be objectively verified`;

  const result = await jsonCompletion<{ testCases: Omit<OracleTestCase, 'generatedBy' | 'generatedAt'>[] }>(
    [
      { role: 'system', content: ORACLE_GENERATOR_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    { model, temperature: 0.7 }
  );

  // Add metadata
  const testCases: OracleTestCase[] = result.data.testCases.map(tc => ({
    ...tc,
    generatedBy: model,
    generatedAt: new Date().toISOString(),
  }));

  return { testCases, model };
}

// ============================================================================
// Oracle Evaluator Prompt
// ============================================================================

const ORACLE_EVALUATOR_PROMPT = `You are an expert evaluator comparing pipeline outputs against expected "oracle" answers.

Given:
1. The original input
2. The expected outputs (oracle ground truth)
3. The actual pipeline outputs

Your job is to objectively compare how well the pipeline matched the expected outputs.

Compare:
- Domain detection: Did it identify the correct domain?
- Contract type: Did it select the right contract type?
- Slot extraction: Did it extract the expected slots with correct values?
- Tool calls: Did it generate the expected tool calls with correct arguments?
- Questions: Did it ask appropriate clarifying questions?
- Assertions: Do the key assertions pass?

Be objective and precise. Calculate match scores based on:
- Exact matches get full credit
- Partial matches (similar but not exact) get partial credit
- Missing required items are penalized
- Extra unnecessary items are minor penalties

Return JSON with detailed comparison results.`;

// ============================================================================
// Oracle Evaluator
// ============================================================================

export async function evaluateAgainstOracle(
  oracleTestCase: OracleTestCase,
  pipelineResult: PipelineRunResult,
  options: { model?: string } = {}
): Promise<OracleComparisonResult> {
  const { model = 'gpt-4o' } = options;

  const userPrompt = `Compare the pipeline output against the oracle expected outputs.

## Original Input
${oracleTestCase.input}

## Expected Outputs (Oracle Ground Truth)
${JSON.stringify(oracleTestCase.expected, null, 2)}

## Actual Pipeline Output
${JSON.stringify({
  contextPack: pipelineResult.contextPack,
  intentSpec: pipelineResult.intentSpec,
  actionPlan: pipelineResult.actionPlan,
  gapReport: pipelineResult.gapReport,
  userQuestions: pipelineResult.userQuestions,
  verificationReport: pipelineResult.verificationReport,
}, null, 2)}

Provide a detailed comparison with scores for each aspect.
Return JSON with this structure:
{
  "overallMatch": number (0-100),
  "domainMatch": boolean,
  "contractTypeMatch": boolean,
  "intentScore": number (0-100),
  "slotComparison": {
    "expected": number,
    "found": number,
    "correct": number,
    "missing": ["slot names"],
    "extra": ["slot names"],
    "incorrect": [{ "slot": "name", "expected": value, "got": value }],
    "score": number (0-100)
  },
  "toolComparison": {
    "expected": number,
    "found": number,
    "correct": number,
    "missing": ["tool names"],
    "extra": ["tool names"],
    "incorrectArgs": [{ "tool": "name", "issue": "description" }],
    "criticalMissing": ["critical tool names that were expected but missing"],
    "score": number (0-100)
  },
  "questionComparison": {
    "expected": number,
    "found": number,
    "relevantAsked": number,
    "unnecessaryAsked": number,
    "criticalMissing": ["questions that should have been asked"],
    "score": number (0-100)
  },
  "assertionResults": [
    { "assertion": "text", "passed": boolean, "reason": "why passed/failed" }
  ],
  "summary": "Overall assessment of how well the pipeline performed",
  "criticalFailures": ["List of critical issues that must be fixed"],
  "suggestions": ["Specific improvements to make"]
}`;

  const result = await jsonCompletion<OracleComparisonResult>(
    [
      { role: 'system', content: ORACLE_EVALUATOR_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    { model, temperature: 0.2 }
  );

  return result.data;
}

// ============================================================================
// Deterministic Comparison Helpers (for quick checks without LLM)
// ============================================================================

export function quickSlotComparison(
  expected: ExpectedSlot[],
  actual: Record<string, unknown>
): { score: number; missing: string[]; extra: string[] } {
  const expectedNames = new Set(expected.map(s => s.name.toLowerCase()));
  const actualNames = new Set(Object.keys(actual).map(k => k.toLowerCase()));

  const missing = [...expectedNames].filter(n => !actualNames.has(n));
  const extra = [...actualNames].filter(n => !expectedNames.has(n));

  const matchCount = expected.filter(s =>
    actualNames.has(s.name.toLowerCase())
  ).length;

  const score = expected.length > 0
    ? Math.round((matchCount / expected.length) * 100)
    : 100;

  return { score, missing, extra };
}

export function quickToolComparison(
  expected: ExpectedToolCall[],
  actual: Array<{ tool_name?: string; tool?: string }>
): { score: number; missing: string[]; extra: string[]; criticalMissing: string[] } {
  const expectedTools = new Set(expected.map(t => t.tool_name.toLowerCase()));
  const actualTools = new Set(actual.map(t => (t.tool_name || t.tool || '').toLowerCase()));

  const missing = [...expectedTools].filter(t => !actualTools.has(t));
  const extra = [...actualTools].filter(t => !expectedTools.has(t));

  const criticalMissing = expected
    .filter(t => t.critical && !actualTools.has(t.tool_name.toLowerCase()))
    .map(t => t.tool_name);

  const matchCount = expected.filter(t =>
    actualTools.has(t.tool_name.toLowerCase())
  ).length;

  const score = expected.length > 0
    ? Math.round((matchCount / expected.length) * 100)
    : 100;

  return { score, missing, extra, criticalMissing };
}
