// Seed data for entity contracts and context documents

export const SEED_CONTRACTS = [
  {
    entityType: 'task',
    schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Task name/title' },
        description: { type: 'string', description: 'Detailed task description' },
        workflow_id: { type: 'string', description: 'ID of parent workflow' },
        status: {
          type: 'string',
          enum: ['draft', 'pending', 'in_progress', 'blocked', 'completed', 'cancelled'],
          description: 'Current task status',
        },
        assignee_id: { type: 'string', description: 'User ID of assignee' },
        due_date: { type: 'string', format: 'date-time', description: 'Due date (ISO format)' },
        priority: {
          type: 'string',
          enum: ['low', 'normal', 'high', 'critical'],
          description: 'Task priority level',
        },
        sequence_number: { type: 'number', description: 'Order within workflow' },
        estimated_hours: { type: 'number', description: 'Estimated hours to complete' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Task tags' },
      },
      required: ['name', 'workflow_id', 'status'],
    },
    compactDescription: `Task: A unit of work within a workflow.
Required: name, workflow_id, status (draft|pending|in_progress|blocked|completed|cancelled)
Optional: description, assignee_id, due_date (ISO), priority (low|normal|high|critical), sequence_number, estimated_hours, tags[]
Inference: status defaults to 'draft', priority defaults to 'normal'`,
    fieldDescriptions: {
      name: 'Short descriptive name for the task',
      workflow_id: 'The workflow this task belongs to - required for context',
      status: 'Current state of the task',
      assignee_id: 'Who is responsible - can infer from context or team availability',
      due_date: 'When task should be completed - can derive from workflow timeline',
      priority: 'Urgency level - can infer from keywords like "urgent", "ASAP"',
    },
    inferenceHints: {
      status: { source: 'default', defaultValue: 'draft', confidence: 0.95 },
      priority: { source: 'default', defaultValue: 'normal', confidence: 0.8 },
      assignee_id: { source: 'context', field: 'actor.user_id', confidence: 0.6 },
    },
    description: 'Core task entity for work management',
  },
  {
    entityType: 'workflow',
    schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Workflow name' },
        description: { type: 'string', description: 'Workflow description' },
        stages: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of stage IDs in order',
        },
        playbook_id: { type: 'string', description: 'Source playbook template' },
        owner_id: { type: 'string', description: 'Workflow owner user ID' },
        status: {
          type: 'string',
          enum: ['draft', 'active', 'paused', 'completed', 'archived'],
          description: 'Workflow status',
        },
        project_id: { type: 'string', description: 'Parent project ID' },
        start_date: { type: 'string', format: 'date', description: 'Start date' },
        end_date: { type: 'string', format: 'date', description: 'Target end date' },
      },
      required: ['name', 'stages'],
    },
    compactDescription: `Workflow: A sequence of stages representing a process.
Required: name, stages[] (ordered list of stage IDs)
Optional: description, playbook_id (template source), owner_id, status (draft|active|paused|completed|archived), project_id, start_date, end_date
Inference: status defaults to 'draft', can derive stages from playbook`,
    fieldDescriptions: {
      name: 'Descriptive name for the workflow',
      stages: 'Ordered list of stages - can derive from playbook template',
      playbook_id: 'If based on a template, the source playbook',
      owner_id: 'Process owner - can infer from requester',
    },
    inferenceHints: {
      status: { source: 'default', defaultValue: 'draft', confidence: 0.95 },
      owner_id: { source: 'context', field: 'actor.user_id', confidence: 0.7 },
      stages: { source: 'derive', field: 'playbook.stages', confidence: 0.85 },
    },
    description: 'Workflow entity for process management',
  },
  {
    entityType: 'workflow_stage',
    schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Stage name' },
        workflow_id: { type: 'string', description: 'Parent workflow ID' },
        sequence: { type: 'number', description: 'Order in workflow (1-based)' },
        description: { type: 'string', description: 'Stage description' },
        required_fields: {
          type: 'array',
          items: { type: 'string' },
          description: 'Fields required before advancing',
        },
        validation_rules: { type: 'object', description: 'Custom validation rules' },
        auto_advance: { type: 'boolean', description: 'Auto-advance when conditions met' },
        assignee_role: { type: 'string', description: 'Role responsible for this stage' },
        estimated_duration_hours: { type: 'number', description: 'Expected duration' },
      },
      required: ['name', 'workflow_id', 'sequence'],
    },
    compactDescription: `WorkflowStage: A step within a workflow.
Required: name, workflow_id, sequence (order number)
Optional: description, required_fields[], validation_rules, auto_advance (bool), assignee_role, estimated_duration_hours
Inference: sequence can be derived from position, auto_advance defaults to false`,
    fieldDescriptions: {
      name: 'Stage name - often standardized per domain',
      workflow_id: 'Parent workflow - required context',
      sequence: 'Position in workflow - 1-based index',
      required_fields: 'What must be complete before moving forward',
    },
    inferenceHints: {
      auto_advance: { source: 'default', defaultValue: false, confidence: 0.9 },
      sequence: { source: 'derive', field: 'position', confidence: 0.8 },
    },
    description: 'Individual stage within a workflow',
  },
  {
    entityType: 'project',
    schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Project name' },
        description: { type: 'string', description: 'Project description' },
        domain: {
          type: 'string',
          enum: ['fashion', 'construction', 'mro', 'multi'],
          description: 'Business domain',
        },
        owner_id: { type: 'string', description: 'Project owner user ID' },
        start_date: { type: 'string', format: 'date', description: 'Project start date' },
        end_date: { type: 'string', format: 'date', description: 'Target completion date' },
        status: {
          type: 'string',
          enum: ['planning', 'active', 'on_hold', 'completed', 'cancelled'],
          description: 'Project status',
        },
        team_members: {
          type: 'array',
          items: { type: 'string' },
          description: 'User IDs of team members',
        },
        workflows: {
          type: 'array',
          items: { type: 'string' },
          description: 'Workflow IDs in this project',
        },
        budget: { type: 'number', description: 'Project budget' },
        campaign_id: { type: 'string', description: 'Parent campaign if applicable' },
      },
      required: ['name', 'domain'],
    },
    compactDescription: `Project: A collection of workflows and work items.
Required: name, domain (fashion|construction|mro|multi)
Optional: description, owner_id, start_date, end_date, status (planning|active|on_hold|completed|cancelled), team_members[], workflows[], budget, campaign_id
Inference: domain from context, status defaults to 'planning', owner from requester`,
    fieldDescriptions: {
      name: 'Project name - should be unique and descriptive',
      domain: 'Business domain - critical for routing and context',
      owner_id: 'Project lead - can infer from requester',
      team_members: 'Team roster - can infer from organizational context',
    },
    inferenceHints: {
      domain: { source: 'context', field: 'domain', confidence: 0.95 },
      status: { source: 'default', defaultValue: 'planning', confidence: 0.9 },
      owner_id: { source: 'context', field: 'actor.user_id', confidence: 0.75 },
    },
    description: 'Project entity for work organization',
  },
  {
    entityType: 'campaign',
    schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Campaign name' },
        description: { type: 'string', description: 'Campaign description' },
        domain: {
          type: 'string',
          enum: ['fashion', 'construction', 'mro', 'multi'],
          description: 'Business domain',
        },
        type: {
          type: 'string',
          enum: ['product_launch', 'marketing', 'production', 'maintenance', 'seasonal'],
          description: 'Campaign type',
        },
        start_date: { type: 'string', format: 'date', description: 'Campaign start' },
        end_date: { type: 'string', format: 'date', description: 'Campaign end' },
        budget: { type: 'number', description: 'Total budget' },
        owner_id: { type: 'string', description: 'Campaign owner' },
        projects: {
          type: 'array',
          items: { type: 'string' },
          description: 'Project IDs in campaign',
        },
        status: {
          type: 'string',
          enum: ['draft', 'planned', 'active', 'completed', 'cancelled'],
          description: 'Campaign status',
        },
        targets: { type: 'object', description: 'Campaign goals/KPIs' },
      },
      required: ['name', 'domain', 'type'],
    },
    compactDescription: `Campaign: A coordinated initiative spanning multiple projects.
Required: name, domain (fashion|construction|mro|multi), type (product_launch|marketing|production|maintenance|seasonal)
Optional: description, start_date, end_date, budget, owner_id, projects[], status (draft|planned|active|completed|cancelled), targets
Inference: domain from context, status defaults to 'draft'
Fashion: Often called "drops" - spring/summer/fall/winter collections`,
    fieldDescriptions: {
      name: 'Campaign name - often includes season/year for fashion',
      domain: 'Business domain - determines available types',
      type: 'Campaign type - varies by domain',
      targets: 'Goals and KPIs for the campaign',
    },
    inferenceHints: {
      domain: { source: 'context', field: 'domain', confidence: 0.95 },
      status: { source: 'default', defaultValue: 'draft', confidence: 0.9 },
      owner_id: { source: 'context', field: 'actor.user_id', confidence: 0.7 },
    },
    description: 'Campaign entity for initiative management',
  },
  {
    entityType: 'playbook',
    schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Playbook name' },
        description: { type: 'string', description: 'Playbook description' },
        domain: {
          type: 'string',
          enum: ['fashion', 'construction', 'mro', 'multi'],
          description: 'Target domain',
        },
        workflow_template: {
          type: 'object',
          description: 'Template workflow structure with stages',
        },
        version: { type: 'string', description: 'Playbook version' },
        triggers: {
          type: 'array',
          items: { type: 'string' },
          description: 'Keywords/conditions that trigger this playbook',
        },
        default_values: { type: 'object', description: 'Default field values' },
        owner_id: { type: 'string', description: 'Playbook maintainer' },
        is_active: { type: 'boolean', description: 'Whether playbook is available' },
      },
      required: ['name', 'domain', 'workflow_template'],
    },
    compactDescription: `Playbook: A reusable template for creating workflows.
Required: name, domain (fashion|construction|mro|multi), workflow_template (stages, default tasks)
Optional: description, version, triggers[] (activation keywords), default_values, owner_id, is_active
Inference: domain from context, is_active defaults to true`,
    fieldDescriptions: {
      name: 'Template name - should indicate use case',
      domain: 'Which domain this template applies to',
      workflow_template: 'The template structure with stages and default tasks',
      triggers: 'Keywords that suggest this playbook should be used',
    },
    inferenceHints: {
      domain: { source: 'context', field: 'domain', confidence: 0.95 },
      is_active: { source: 'default', defaultValue: true, confidence: 0.95 },
    },
    description: 'Playbook entity for workflow templates',
  },
  {
    entityType: 'item',
    schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Item name' },
        description: { type: 'string', description: 'Item description' },
        type: {
          type: 'string',
          enum: ['product', 'material', 'component', 'sku', 'deliverable'],
          description: 'Item type',
        },
        project_id: { type: 'string', description: 'Parent project ID' },
        status: {
          type: 'string',
          enum: ['draft', 'active', 'on_hold', 'completed', 'archived'],
          description: 'Item status',
        },
        metadata: { type: 'object', description: 'Domain-specific metadata' },
        parent_id: { type: 'string', description: 'Parent item ID for hierarchy' },
        quantity: { type: 'number', description: 'Quantity if applicable' },
        sku: { type: 'string', description: 'SKU/part number' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Item tags' },
      },
      required: ['name', 'type', 'project_id'],
    },
    compactDescription: `Item: A product, material, or deliverable being managed.
Required: name, type (product|material|component|sku|deliverable), project_id
Optional: description, status (draft|active|on_hold|completed|archived), metadata, parent_id, quantity, sku, tags[]
Inference: status defaults to 'active', type can often be inferred from context
Fashion: Often tracks garments, fabrics, trims
Construction: Tracks materials, equipment
MRO: Tracks parts, components`,
    fieldDescriptions: {
      name: 'Item name or identifier',
      type: 'Category of item - domain-specific',
      project_id: 'Which project this item belongs to',
      sku: 'Stock keeping unit or part number',
    },
    inferenceHints: {
      status: { source: 'default', defaultValue: 'active', confidence: 0.85 },
      type: { source: 'context', field: 'domain', confidence: 0.6 },
    },
    description: 'Item entity for inventory and deliverable tracking',
  },
  {
    entityType: 'asset',
    schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Asset name' },
        description: { type: 'string', description: 'Asset description' },
        asset_type: {
          type: 'string',
          enum: ['equipment', 'vehicle', 'aircraft', 'facility', 'tool', 'machine'],
          description: 'Type of asset',
        },
        identifier: { type: 'string', description: 'Unique identifier (tail number, serial, etc.)' },
        location: { type: 'string', description: 'Current location' },
        status: {
          type: 'string',
          enum: ['operational', 'maintenance', 'out_of_service', 'retired'],
          description: 'Asset status',
        },
        metadata: { type: 'object', description: 'Asset-specific metadata' },
        parent_asset_id: { type: 'string', description: 'Parent asset for hierarchy' },
        maintenance_schedule: { type: 'object', description: 'Maintenance schedule info' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Asset tags' },
        last_inspection_date: { type: 'string', format: 'date', description: 'Last inspection' },
        next_maintenance_date: { type: 'string', format: 'date', description: 'Next scheduled maintenance' },
      },
      required: ['name', 'asset_type', 'identifier'],
    },
    compactDescription: `Asset: Physical equipment, vehicles, or facilities being managed.
Required: name, asset_type (equipment|vehicle|aircraft|facility|tool|machine), identifier (unique ID like tail number)
Optional: description, location, status (operational|maintenance|out_of_service|retired), metadata, parent_asset_id, maintenance_schedule, tags[], last_inspection_date, next_maintenance_date
Inference: status defaults to 'operational'
MRO: Aircraft identified by tail number (e.g., "A6-XYZ")
Construction: Heavy equipment, site facilities`,
    fieldDescriptions: {
      name: 'Asset name or model',
      asset_type: 'Category of physical asset',
      identifier: 'Unique ID - tail number for aircraft, serial for equipment',
      location: 'Where the asset is currently',
      maintenance_schedule: 'When maintenance is due',
    },
    inferenceHints: {
      status: { source: 'default', defaultValue: 'operational', confidence: 0.8 },
      asset_type: { source: 'context', field: 'domain', confidence: 0.65 },
    },
    description: 'Asset entity for physical resource management',
  },
];

export const SEED_CONTEXT_DOCUMENTS = [
  {
    documentId: 'fashion-terminology',
    documentType: 'domain',
    domain: 'fashion',
    title: 'Fashion Domain Terminology',
    content: `# Fashion Industry Terminology

## Production Terms
- **Drop**: A product release/collection launch, often seasonal (Spring, Summer, Fall, Winter)
- **Bin**: A production batch or container grouping items for processing
- **SKU**: Stock Keeping Unit - unique product identifier
- **QC Hold**: Quality Control hold - items paused for inspection
- **Wash**: Fabric treatment process (stonewash, acid wash, etc.)
- **Dye Lot**: Batch of fabric dyed together for color consistency

## Workflow Stages (Typical)
1. Design → 2. Sampling → 3. Sourcing → 4. Production → 5. QC → 6. Finishing → 7. Shipping

## Common Operations
- "Set up production" = Create workflow for a new production run
- "Bin priority" = Adjust processing order for a batch
- "Hold for QC" = Pause items for quality inspection
- "Release hold" = Clear QC hold, allow items to proceed`,
    categories: ['terminology', 'workflows'],
    tags: ['fashion', 'production', 'qc', 'bins'],
    priority: 100,
  },
  {
    documentId: 'construction-terminology',
    documentType: 'domain',
    domain: 'construction',
    title: 'Construction Domain Terminology',
    content: `# Construction Industry Terminology

## Project Terms
- **Pour**: Concrete pouring operation - often a scheduling milestone
- **Punch List**: List of items to fix/complete before sign-off
- **Zone**: Defined area of a construction site
- **Phase**: Major project stage (Foundation, Framing, MEP, Finishing)
- **RFI**: Request for Information
- **CO**: Change Order

## Workflow Stages (Typical)
1. Planning → 2. Permitting → 3. Site Prep → 4. Foundation → 5. Structure → 6. MEP → 7. Finishing → 8. Inspection → 9. Closeout

## Common Operations
- "Pour is delayed" = Concrete work rescheduled, impacts downstream
- "Re-sequence inspections" = Adjust inspection order
- "Create punch list" = Generate completion items for a zone
- "Close out zone" = Mark zone as complete after final inspection`,
    categories: ['terminology', 'workflows'],
    tags: ['construction', 'inspections', 'scheduling'],
    priority: 100,
  },
  {
    documentId: 'mro-terminology',
    documentType: 'domain',
    domain: 'mro',
    title: 'MRO (Aviation Maintenance) Terminology',
    content: `# MRO Industry Terminology

## Aircraft Maintenance Terms
- **Tail Number**: Aircraft identifier (e.g., A6-XYZ)
- **C-Check**: Major maintenance inspection (~18-24 months)
- **A-Check**: Light maintenance check (~400-600 flight hours)
- **Work Package**: Collection of tasks for a maintenance event
- **Sign-off**: Formal approval of completed work
- **MEL**: Minimum Equipment List - deferred maintenance items
- **AOG**: Aircraft On Ground - urgent priority

## Workflow Stages (Typical C-Check)
1. Induction → 2. Access → 3. Inspection → 4. Repair → 5. Parts → 6. Testing → 7. Restoration → 8. Release

## Common Operations
- "Create C-check campaign" = Set up maintenance event for aircraft
- "Sign off task" = Approve completed maintenance task
- "Move to next stage" = Advance work package through workflow
- "Flag AOG" = Mark as urgent aircraft-on-ground priority`,
    categories: ['terminology', 'workflows'],
    tags: ['mro', 'aviation', 'maintenance', 'aircraft'],
    priority: 100,
  },
  {
    documentId: 'multi-domain-principles',
    documentType: 'domain',
    domain: 'multi',
    title: 'Cross-Domain Principles',
    content: `# Cross-Domain Operating Principles

## Universal Concepts
- **Workflow**: A sequence of stages/tasks to complete an objective
- **Stage**: A step in a workflow with entry/exit criteria
- **Task**: A unit of work assigned to a person
- **Approval**: Sign-off required before proceeding
- **Escalation**: Raising an issue to higher authority

## Priority Levels
- **Critical**: Immediate attention, blocking operations
- **High**: Same-day resolution needed
- **Normal**: Standard priority, scheduled work
- **Low**: Can be deferred if needed

## Status Conventions
- **Draft**: Not yet started, still being defined
- **Active/In Progress**: Currently being worked
- **Blocked/On Hold**: Waiting for something
- **Completed**: Work finished
- **Cancelled/Archived**: No longer active`,
    categories: ['terminology', 'procedures'],
    tags: ['general', 'principles'],
    priority: 50,
  },
];
