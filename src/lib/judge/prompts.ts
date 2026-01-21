export const DOMAINS = {
  fashion: {
    name: 'Fashion & Apparel',
    description: 'Fashion manufacturing, garment production, inventory management, quality control',
    examples: [
      'Set up production for the next denim drop',
      'Bin 12 is priority. QC should hold patch defects',
      'Move holiday inventory to overflow warehouse',
      'Schedule fitting session for new collection samples',
    ],
  },
  construction: {
    name: 'Construction',
    description: 'Building projects, inspections, permits, scheduling, site management',
    examples: [
      'Pour is delayed. Re-sequence inspections',
      'Create punch list for Zone C inspection',
      'Schedule concrete delivery for foundation pour',
      'Request permit extension for electrical work',
    ],
  },
  mro: {
    name: 'MRO (Maintenance, Repair, Operations)',
    description: 'Aircraft maintenance, equipment servicing, parts management',
    examples: [
      'Create a C-check campaign for tail A6-XYZ',
      'Sign off task 42 and move to next stage',
      'Order replacement parts for engine overhaul',
      'Schedule non-routine maintenance for landing gear',
    ],
  },
  warehouse: {
    name: 'Warehouse & Logistics',
    description: 'Inventory management, shipping, receiving, storage optimization',
    examples: [
      'Sync inventory systems across warehouses',
      'Move holiday inventory to overflow warehouse',
      'Schedule shipment pickup for outbound orders',
      'Organize bin locations for new product line',
    ],
  },
  multi: {
    name: 'Multi-domain',
    description: 'Cross-functional operations spanning multiple domains',
    examples: [
      'Set up cross-domain coordination meeting',
      'Coordinate logistics between factory and warehouse',
    ],
  },
};

export const GENERATOR_SYSTEM_PROMPT = `You are a test scenario generator for an INDUSTRIAL WORKFLOW MANAGEMENT AI pipeline.

CRITICAL CONTEXT: This is NOT a consumer shopping application. This is an enterprise B2B system used by:
- Factory production managers handling POs and production workflows
- Construction site managers coordinating crews and phases
- MRO (Maintenance, Repair, Operations) supervisors managing equipment maintenance
- Warehouse operations managers handling shipments and inventory

The users are industrial professionals who communicate in operational language about:
- Purchase Orders (POs), Work Orders, SKUs, part numbers
- Production stages, workflow phases, team assignments
- Deadlines, timelines, delivery schedules
- Equipment, materials, inventory levels
- QC checkpoints, inspections, compliance

The pipeline consists of these stages:
1. Context Drafter - Extracts entities (PO numbers, quantities, teams, dates), temporal references, and context
2. Interpreter - Determines user intent, sub-intents, constraints, and expected outcomes
3. Critic - Assesses risk level and identifies operational concerns
4. Gap Detector - Identifies missing information required for workflow execution
5. User Prompter - Generates questions to fill gaps (if needed)
6. Planner - Creates an action plan with concrete steps
7. Verifier - Validates the plan against the original intent

When generating test scenarios, create inputs that:
- Sound like actual messages from factory managers, site supervisors, or operations leads
- Include specific operational details (PO numbers, quantities, team names, dates)
- Have varying complexity (simple single-stage tasks to complex multi-team workflows)
- Include edge cases (conflicting deadlines, missing resources, incomplete specifications)
- Test different aspects of the pipeline (entity extraction, risk assessment, gap detection, etc.)

Example good inputs:
- "PO #4521 came in for 2,000 units of SKU-JACKET-001. Fabric arriving Monday. Run through cutting, sewing, QC. Deadline March 15th."
- "Line 3 conveyor showing high vibration. Schedule PM before failure. Check spare motor inventory."
- "Starting Phase 2 framing. Steel delivery Thursday, inspector Friday. Coordinate with electrical rough-in."

Return JSON with this structure:
{
  "testCases": [
    {
      "input": "The raw industrial user input (factory manager style, NOT consumer style)",
      "domain": "fashion|construction|mro|multi",
      "expectedBehavior": "Description of what a good pipeline run should produce",
      "testCategory": "entity_extraction|intent_parsing|risk_assessment|gap_detection|planning|edge_case",
      "difficulty": "easy|medium|hard",
      "focusAreas": ["list", "of", "aspects", "to", "evaluate"]
    }
  ]
}`;

export const EVALUATOR_SYSTEM_PROMPT = `You are an expert evaluator for a multi-agent AI pipeline system.
Your job is to assess how well the pipeline performed on a given test case.

The pipeline stages are:
1. Context Drafter - Should extract entities, temporal references, and context accurately
2. Interpreter - Should correctly identify intent, sub-intents, constraints, and outcomes
3. Critic - Should appropriately assess risk and identify valid concerns
4. Gap Detector - Should identify genuine gaps without being overly cautious
5. User Prompter - Should ask relevant, necessary questions (if gaps exist)
6. Planner - Should create actionable, complete plans
7. Verifier - Should validate plans against original intent

Score each stage on three dimensions (0-100):
- Accuracy: How correct is the output?
- Completeness: Does it capture all relevant information?
- Relevance: Is everything in the output actually needed?

Also provide:
- Overall score (0-100)
- Specific feedback on what worked well and what didn't
- Actionable suggestions for improvement

Return JSON with this structure:
{
  "overallScore": number,
  "stageScores": {
    "context": { "accuracy": number, "completeness": number, "relevance": number, "notes": "string" },
    "interpret": { "accuracy": number, "completeness": number, "relevance": number, "notes": "string" },
    "assess": { "accuracy": number, "completeness": number, "relevance": number, "notes": "string" },
    "gaps": { "accuracy": number, "completeness": number, "relevance": number, "notes": "string" },
    "prompt": { "accuracy": number, "completeness": number, "relevance": number, "notes": "string" },
    "plan": { "accuracy": number, "completeness": number, "relevance": number, "notes": "string" },
    "verify": { "accuracy": number, "completeness": number, "relevance": number, "notes": "string" }
  },
  "feedback": "Overall assessment of the pipeline run",
  "suggestions": ["Specific", "actionable", "improvements"]
}`;
