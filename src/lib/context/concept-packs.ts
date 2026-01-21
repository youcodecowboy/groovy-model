/**
 * Concept Definition Packs
 *
 * Editable definitions that clarify core Groovy concepts:
 * - Task: One-off, atomic unit of work
 * - Workflow: Multi-stage, repeatable process
 * - Playbook: Automation template that generates Tasks/Workflows
 *
 * These packs are injected into Interpreter + Planner to prevent concept confusion.
 */

export interface ConceptPack {
  /** Unique pack ID */
  packId: string;

  /** Version for tracking */
  version: string;

  /** When this pack was last updated */
  updatedAt: string;

  /** Pack title */
  title: string;

  /** The concept definitions */
  content: string;

  /** Token estimate */
  estimatedTokens: number;
}

// ============================================================================
// GROOVY CORE CONCEPTS PACK
// ============================================================================

export const GROOVY_CONCEPTS_CORE: ConceptPack = {
  packId: 'groovy_concepts_core',
  version: '1.0.0',
  updatedAt: new Date().toISOString(),
  title: 'Groovy Core Concepts',
  estimatedTokens: 800,

  content: `# Groovy Core Concepts

## TASK
A Task is a **single, actionable unit of work**.

**Definition:**
- One-off work item with a clear objective
- Has an owner, optional deadline, and completion criteria
- Is LIVE once created (not a template)
- Trackable: pending → in_progress → completed

**When to use Task:**
- User describes a single action to be done
- "Create a task to review X"
- "I need someone to do Y"
- "Please Z by Friday"

**What Task is NOT:**
- NOT a multi-stage process (that's a Workflow)
- NOT a template for future tasks (that's a Playbook task recipe)
- NOT automatically repeating (Playbooks create recurring tasks)

**Examples:**
- "Review the tech pack" → Task
- "Fix the broken conveyor belt" → Task
- "Approve the sample" → Task

---

## WORKFLOW
A Workflow is a **multi-stage, repeatable process** that items move through.

**Definition:**
- Ordered stages (steps) that define HOW work flows
- Each stage can have inputs, outputs, dependencies
- Can be instantiated multiple times (each instance tracks one item)
- Has an overall purpose and optional trigger

**When to use Workflow:**
- User describes a process with multiple stages
- User mentions "steps", "stages", "pipeline", "process"
- Work needs to flow from stage to stage with handoffs
- Same process will be used for multiple items

**What Workflow is NOT:**
- NOT a single task (use Task for one action)
- NOT an automation that creates tasks (that's a Playbook)
- NOT just a list of tasks (stages have inputs/outputs/transitions)

**Key differentiator:** Does the user describe stages that items move THROUGH?

**Examples:**
- "I need a process for sample approval with Design Review, QC, Final Approval" → Workflow
- "Set up a 5-stage wash process" → Workflow
- "Create a workflow for equipment maintenance" → Workflow

**NOT Workflow:**
- "Review the sample" (single action → Task)
- "Every week create maintenance tasks" (automation → Playbook)

---

## PLAYBOOK
A Playbook is an **automation template** that generates Tasks or Workflows when triggered.

**Definition:**
- Responds to TRIGGERS (events, schedules, conditions)
- Contains TASK RECIPES (templates, not live tasks)
- May spawn Workflow instances
- Is a blueprint, not live work itself

**CRITICAL DISTINCTION:**
- Playbook tasks are **RECIPES**, not live tasks
- When Playbook triggers, it **CREATES** live tasks from recipes
- Same Playbook can trigger multiple times, each creating new instances

**When to use Playbook:**
- User wants automation that creates tasks automatically
- User mentions "every week", "when X happens", "recurring"
- User describes a template or standard procedure to apply repeatedly
- User wants tasks generated from events

**What Playbook is NOT:**
- NOT a live task (Playbook creates tasks)
- NOT the workflow itself (Playbook may START workflows)
- NOT manual work (Playbook is automation)

**Key differentiator:** Does the user want AUTOMATION that creates work?

**Examples:**
- "Every Monday, create maintenance inspection tasks" → Playbook
- "When a sample arrives, generate QC tasks" → Playbook
- "Set up an automation for..." → Playbook

**NOT Playbook:**
- "Create a task to inspect equipment" (one-time → Task)
- "Set up a 5-stage process" (the stages → Workflow)

---

## QUICK DECISION GUIDE

Ask yourself:
1. Is this a **single action**? → Task
2. Is this a **multi-stage process items flow through**? → Workflow
3. Should this **automatically create tasks/workflows when triggered**? → Playbook

**Ambiguity Resolution Questions:**
- "Is this repeatable, or a one-time thing?"
  - One-time → Task or one-time Workflow instance
  - Repeatable template → Playbook (if automation) or Workflow definition
- "Should this trigger automatically based on events/schedules?"
  - Yes → Playbook
  - No → Task or Workflow
- "Does this have stages that items move through?"
  - Yes → Workflow
  - No → Task

---

## CONCEPT HIERARCHY

\`\`\`
Campaign (container)
  └── Project (workstream)
       ├── Workflow (process definition)
       │    └── Stage (step in process)
       │         └── Task (work in that stage)
       └── Playbook (automation template)
            ├── Trigger (when to activate)
            └── TaskRecipe (template for tasks)
\`\`\`

When Playbook triggers:
- TaskRecipe → creates → live Task
- Playbook may also start → Workflow instance
`,
};

// ============================================================================
// TASK CONCEPTS EXTENDED PACK
// ============================================================================

export const TASK_CONCEPTS_EXTENDED: ConceptPack = {
  packId: 'task_concepts_extended',
  version: '1.0.0',
  updatedAt: new Date().toISOString(),
  title: 'Task Concepts Extended',
  estimatedTokens: 300,

  content: `# Task Concepts Extended

## Task Operations
- **task.create**: Create a new standalone task
- **task.update**: Update task properties (objective, notes, status)
- **task.assign**: Change who owns the task
- **task.reschedule**: Change the deadline

## Task vs TaskRecipe
| Aspect | Task | TaskRecipe (in Playbook) |
|--------|------|-------------------------|
| Status | Live, trackable | Template, not live |
| Created | Immediately | When Playbook triggers |
| Instance | One task | Creates new task each trigger |
| Example | "Review tech pack now" | "Every week: Review tech pack" |

## Task Slots
- **task_objective**: What needs to be done (required)
- **owner_ref**: Who does it (optional but recommended)
- **due_date**: When it's due (optional)
- **priority**: Urgency level (optional, defaults to medium)
- **definition_of_done**: Completion criteria (optional)

## Signals User Wants a Task
- Single action verb: "review", "fix", "approve", "create", "send"
- Specific target: "the tech pack", "order 123", "this sample"
- Immediate or near-term deadline
- No mention of repetition or automation
`,
};

// ============================================================================
// WORKFLOW CONCEPTS EXTENDED PACK
// ============================================================================

export const WORKFLOW_CONCEPTS_EXTENDED: ConceptPack = {
  packId: 'workflow_concepts_extended',
  version: '1.0.0',
  updatedAt: new Date().toISOString(),
  title: 'Workflow Concepts Extended',
  estimatedTokens: 350,

  content: `# Workflow Concepts Extended

## Workflow Operations
- **workflow.create**: Create a workflow definition with stages
- **workflow.update**: Update workflow properties
- **workflow.stage.add**: Add a new stage
- **workflow.stage.io.set**: Configure stage inputs/outputs/dependencies

## Workflow Structure
\`\`\`
Workflow
  ├── name: "Sample Approval"
  ├── purpose: "Ensure sample quality"
  ├── trigger: "When sample arrives"
  └── stages: [
       ├── Stage 1: "Design Review" (inputs, outputs, assignee)
       ├── Stage 2: "QC Check" (depends on Stage 1)
       └── Stage 3: "Final Approval" (depends on Stage 2)
      ]
\`\`\`

## Workflow vs Sequence of Tasks
| Aspect | Workflow | Task Sequence |
|--------|----------|---------------|
| Structure | Defined stages with I/O | Just a list |
| Transitions | Explicit handoffs | Manual |
| Tracking | Items flow through stages | Separate task tracking |
| Reusability | Same workflow, many instances | Ad-hoc |

## Signals User Wants a Workflow
- Process language: "stages", "steps", "pipeline", "flow"
- Multi-step description: "first... then... finally"
- Handoff language: "passes to", "goes to", "moves to"
- Reusability: "for all orders", "every time a sample arrives"
`,
};

// ============================================================================
// PLAYBOOK CONCEPTS EXTENDED PACK
// ============================================================================

export const PLAYBOOK_CONCEPTS_EXTENDED: ConceptPack = {
  packId: 'playbook_concepts_extended',
  version: '1.0.0',
  updatedAt: new Date().toISOString(),
  title: 'Playbook Concepts Extended',
  estimatedTokens: 400,

  content: `# Playbook Concepts Extended

## Playbook Operations
- **playbook.create**: Create automation template
- **playbook.update**: Update playbook properties
- **playbook.trigger.set**: Configure trigger condition
- **playbook.task_recipe.add**: Add task template
- **playbook.task_recipe.update**: Update task template

## Playbook Structure
\`\`\`
Playbook
  ├── name: "Weekly Maintenance"
  ├── trigger: { type: "schedule", value: "every Monday 8am" }
  └── task_recipes: [
       ├── Recipe 1: "Inspect {equipment_name}" (template)
       └── Recipe 2: "Log inspection results" (template)
      ]

When triggered → creates:
  ├── Task: "Inspect Conveyor Belt A"
  └── Task: "Log inspection results"
\`\`\`

## Trigger Types
- **Event**: "When sample.arrived", "When order.placed"
- **Schedule**: "Every Monday at 8am", "Daily at 6pm"
- **Condition**: "When inventory < 100"
- **Manual**: User-initiated but still creates from recipes

## Task Recipe Variables
Task recipes can include variables resolved at trigger time:
- \`{equipment_name}\` → actual equipment name
- \`{trigger.item_id}\` → ID of triggering item
- \`{trigger.requester}\` → who requested

## Signals User Wants a Playbook
- Automation language: "automatically", "whenever", "every time"
- Schedule: "every Monday", "weekly", "daily"
- Event response: "when X happens, create tasks"
- Template language: "standard procedure", "protocol", "SOP"
`,
};

// ============================================================================
// Registry & Utilities
// ============================================================================

/**
 * All available concept packs
 */
export const CONCEPT_PACKS: Record<string, ConceptPack> = {
  groovy_concepts_core: GROOVY_CONCEPTS_CORE,
  task_concepts_extended: TASK_CONCEPTS_EXTENDED,
  workflow_concepts_extended: WORKFLOW_CONCEPTS_EXTENDED,
  playbook_concepts_extended: PLAYBOOK_CONCEPTS_EXTENDED,
};

/**
 * Get a concept pack by ID
 */
export function getConceptPack(packId: string): ConceptPack | null {
  return CONCEPT_PACKS[packId] || null;
}

/**
 * Get the core concepts pack content
 */
export function getCoreConceptsContent(): string {
  return GROOVY_CONCEPTS_CORE.content;
}

/**
 * Get extended pack for a specific concept
 */
export function getExtendedConceptContent(concept: 'task' | 'workflow' | 'playbook'): string {
  const packMap: Record<string, string> = {
    task: 'task_concepts_extended',
    workflow: 'workflow_concepts_extended',
    playbook: 'playbook_concepts_extended',
  };

  const pack = CONCEPT_PACKS[packMap[concept]];
  return pack?.content || '';
}

/**
 * Get combined concept content for injection
 * - Always includes core concepts
 * - Optionally includes extended packs based on detected concepts
 */
export function getConceptPackContent(options: {
  includeExtended?: ('task' | 'workflow' | 'playbook')[];
  maxTokens?: number;
}): {
  content: string;
  packsIncluded: string[];
  estimatedTokens: number;
} {
  const { includeExtended = [], maxTokens = 2000 } = options;

  const packsIncluded: string[] = ['groovy_concepts_core'];
  let content = GROOVY_CONCEPTS_CORE.content;
  let estimatedTokens = GROOVY_CONCEPTS_CORE.estimatedTokens;

  // Add extended packs if within budget
  for (const concept of includeExtended) {
    const extendedContent = getExtendedConceptContent(concept);
    const pack = CONCEPT_PACKS[`${concept}_concepts_extended`];

    if (pack && estimatedTokens + pack.estimatedTokens <= maxTokens) {
      content += '\n\n---\n\n' + extendedContent;
      packsIncluded.push(`${concept}_concepts_extended`);
      estimatedTokens += pack.estimatedTokens;
    }
  }

  return {
    content,
    packsIncluded,
    estimatedTokens,
  };
}

/**
 * Current version of the concept packs
 */
export const CONCEPT_PACKS_VERSION = '1.0.0';
