import { mutation } from './_generated/server';
import { v } from 'convex/values';

// ===== Default Tool Definitions (V0) =====

export interface ToolDefinition {
  tool_name: string;
  title: string;
  description: string;
  args_schema_json: object;
  returns_schema_json: object;
  side_effects: 'none' | 'write_canonical' | 'write_external';
  risk_level: 'low' | 'medium' | 'high';
  required_permissions: string[];
  tags: string[];
  examples: Array<{ args: object; returns: object; description?: string }>;
  version: string;
}

export const DEFAULT_TOOLS_V0: ToolDefinition[] = [
  // ===== Task Tools =====
  {
    tool_name: 'groovy.task.create',
    title: 'Create Task',
    description: 'Creates a new task in the system with specified properties. Tasks can be assigned to users, have due dates, and be associated with workflows.',
    args_schema_json: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Task name/title' },
        description: { type: 'string', description: 'Detailed task description' },
        assignee: { type: 'string', description: 'User ID to assign the task to' },
        due_date: { type: 'string', format: 'date-time', description: 'When the task is due' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'], description: 'Task priority level' },
        workflow_id: { type: 'string', description: 'Optional workflow to associate with' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Tags for categorization' },
        metadata: { type: 'object', description: 'Additional key-value metadata' },
      },
      required: ['name'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: 'Created task ID' },
        status: { type: 'string', description: 'Task status' },
        created_at: { type: 'string', format: 'date-time' },
      },
      required: ['task_id', 'status'],
    },
    side_effects: 'write_canonical',
    risk_level: 'low',
    required_permissions: ['task:create'],
    tags: ['task', 'create', 'core'],
    examples: [
      {
        description: 'Create a simple task',
        args: { name: 'Review PR #123', assignee: 'user_abc', priority: 'high' },
        returns: { task_id: 'task_xyz', status: 'pending', created_at: '2024-01-15T10:00:00Z' },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.task.update',
    title: 'Update Task',
    description: 'Updates an existing task with new property values. Only provided fields are updated.',
    args_schema_json: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: 'ID of the task to update' },
        name: { type: 'string', description: 'New task name' },
        description: { type: 'string', description: 'New description' },
        assignee: { type: 'string', description: 'New assignee user ID' },
        due_date: { type: 'string', format: 'date-time', description: 'New due date' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
        status: { type: 'string', enum: ['pending', 'in_progress', 'completed', 'cancelled'] },
        tags: { type: 'array', items: { type: 'string' } },
        metadata: { type: 'object' },
      },
      required: ['task_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        task_id: { type: 'string' },
        updated_fields: { type: 'array', items: { type: 'string' } },
        updated_at: { type: 'string', format: 'date-time' },
      },
      required: ['task_id', 'updated_fields'],
    },
    side_effects: 'write_canonical',
    risk_level: 'low',
    required_permissions: ['task:update'],
    tags: ['task', 'update', 'core'],
    examples: [
      {
        description: 'Update task priority and due date',
        args: { task_id: 'task_xyz', priority: 'urgent', due_date: '2024-01-20T17:00:00Z' },
        returns: { task_id: 'task_xyz', updated_fields: ['priority', 'due_date'], updated_at: '2024-01-15T10:30:00Z' },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.task.delete',
    title: 'Delete Task',
    description: 'Permanently deletes a task. This action cannot be undone.',
    args_schema_json: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: 'ID of the task to delete' },
        reason: { type: 'string', description: 'Optional reason for deletion' },
      },
      required: ['task_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        deleted_at: { type: 'string', format: 'date-time' },
      },
      required: ['success'],
    },
    side_effects: 'write_canonical',
    risk_level: 'high',
    required_permissions: ['task:delete'],
    tags: ['task', 'delete', 'core', 'destructive'],
    examples: [
      {
        description: 'Delete a cancelled task',
        args: { task_id: 'task_xyz', reason: 'Duplicate task' },
        returns: { success: true, deleted_at: '2024-01-15T11:00:00Z' },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.task.get',
    title: 'Get Task',
    description: 'Retrieves details of a specific task by ID.',
    args_schema_json: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: 'ID of the task to retrieve' },
        include_history: { type: 'boolean', description: 'Include task history/audit log' },
      },
      required: ['task_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        task_id: { type: 'string' },
        name: { type: 'string' },
        description: { type: 'string' },
        assignee: { type: 'string' },
        status: { type: 'string' },
        priority: { type: 'string' },
        due_date: { type: 'string' },
        created_at: { type: 'string' },
        updated_at: { type: 'string' },
        history: { type: 'array', items: { type: 'object' } },
      },
      required: ['task_id', 'name', 'status'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['task:read'],
    tags: ['task', 'read', 'core'],
    examples: [
      {
        description: 'Get task details',
        args: { task_id: 'task_xyz' },
        returns: {
          task_id: 'task_xyz',
          name: 'Review PR #123',
          status: 'pending',
          priority: 'high',
          assignee: 'user_abc',
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.task.list',
    title: 'List Tasks',
    description: 'Lists tasks with optional filtering by status, assignee, workflow, etc.',
    args_schema_json: {
      type: 'object',
      properties: {
        assignee: { type: 'string', description: 'Filter by assignee user ID' },
        status: { type: 'string', enum: ['pending', 'in_progress', 'completed', 'cancelled'] },
        workflow_id: { type: 'string', description: 'Filter by workflow' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
        due_before: { type: 'string', format: 'date-time', description: 'Filter tasks due before this date' },
        due_after: { type: 'string', format: 'date-time', description: 'Filter tasks due after this date' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Filter by tags (any match)' },
        limit: { type: 'number', description: 'Max results to return', default: 50 },
        offset: { type: 'number', description: 'Pagination offset', default: 0 },
      },
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        tasks: { type: 'array', items: { type: 'object' } },
        total: { type: 'number', description: 'Total matching tasks' },
        has_more: { type: 'boolean' },
      },
      required: ['tasks', 'total'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['task:read'],
    tags: ['task', 'list', 'read', 'core'],
    examples: [
      {
        description: 'List pending tasks for user',
        args: { assignee: 'user_abc', status: 'pending', limit: 10 },
        returns: { tasks: [], total: 0, has_more: false },
      },
    ],
    version: 'v1',
  },

  // ===== Workflow Tools =====
  {
    tool_name: 'groovy.workflow.create',
    title: 'Create Workflow',
    description: 'Creates a new workflow definition with stages and transitions.',
    args_schema_json: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Workflow name' },
        description: { type: 'string', description: 'Workflow description' },
        stages: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              stage_id: { type: 'string' },
              name: { type: 'string' },
              description: { type: 'string' },
              order: { type: 'number' },
              required_fields: { type: 'array', items: { type: 'string' } },
              auto_transitions: { type: 'array', items: { type: 'object' } },
            },
            required: ['stage_id', 'name', 'order'],
          },
          description: 'Workflow stages',
        },
        initial_stage: { type: 'string', description: 'Starting stage ID' },
        metadata: { type: 'object' },
      },
      required: ['name', 'stages', 'initial_stage'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string' },
        stage_count: { type: 'number' },
        created_at: { type: 'string', format: 'date-time' },
      },
      required: ['workflow_id'],
    },
    side_effects: 'write_canonical',
    risk_level: 'medium',
    required_permissions: ['workflow:create'],
    tags: ['workflow', 'create', 'core'],
    examples: [
      {
        description: 'Create a simple approval workflow',
        args: {
          name: 'Document Approval',
          stages: [
            { stage_id: 'draft', name: 'Draft', order: 1 },
            { stage_id: 'review', name: 'Review', order: 2 },
            { stage_id: 'approved', name: 'Approved', order: 3 },
          ],
          initial_stage: 'draft',
        },
        returns: { workflow_id: 'wf_abc', stage_count: 3, created_at: '2024-01-15T10:00:00Z' },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.workflow.update',
    title: 'Update Workflow',
    description: 'Updates an existing workflow definition.',
    args_schema_json: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string', description: 'Workflow to update' },
        name: { type: 'string' },
        description: { type: 'string' },
        stages: { type: 'array', items: { type: 'object' } },
        initial_stage: { type: 'string' },
        metadata: { type: 'object' },
      },
      required: ['workflow_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string' },
        updated_fields: { type: 'array', items: { type: 'string' } },
        updated_at: { type: 'string', format: 'date-time' },
      },
      required: ['workflow_id'],
    },
    side_effects: 'write_canonical',
    risk_level: 'medium',
    required_permissions: ['workflow:update'],
    tags: ['workflow', 'update', 'core'],
    examples: [
      {
        description: 'Update workflow name',
        args: { workflow_id: 'wf_abc', name: 'Document Review Process' },
        returns: { workflow_id: 'wf_abc', updated_fields: ['name'], updated_at: '2024-01-15T11:00:00Z' },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.workflow.delete',
    title: 'Delete Workflow',
    description: 'Permanently deletes a workflow definition. Active instances may be affected.',
    args_schema_json: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string', description: 'Workflow to delete' },
        force: { type: 'boolean', description: 'Force delete even if instances exist', default: false },
      },
      required: ['workflow_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        affected_instances: { type: 'number' },
        deleted_at: { type: 'string', format: 'date-time' },
      },
      required: ['success'],
    },
    side_effects: 'write_canonical',
    risk_level: 'high',
    required_permissions: ['workflow:delete'],
    tags: ['workflow', 'delete', 'core', 'destructive'],
    examples: [
      {
        description: 'Delete unused workflow',
        args: { workflow_id: 'wf_old' },
        returns: { success: true, affected_instances: 0, deleted_at: '2024-01-15T12:00:00Z' },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.workflow.get',
    title: 'Get Workflow',
    description: 'Retrieves workflow definition details.',
    args_schema_json: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string', description: 'Workflow to retrieve' },
        include_stats: { type: 'boolean', description: 'Include usage statistics' },
      },
      required: ['workflow_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string' },
        name: { type: 'string' },
        description: { type: 'string' },
        stages: { type: 'array', items: { type: 'object' } },
        initial_stage: { type: 'string' },
        created_at: { type: 'string' },
        stats: { type: 'object' },
      },
      required: ['workflow_id', 'name', 'stages'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['workflow:read'],
    tags: ['workflow', 'read', 'core'],
    examples: [
      {
        description: 'Get workflow details',
        args: { workflow_id: 'wf_abc' },
        returns: {
          workflow_id: 'wf_abc',
          name: 'Document Approval',
          stages: [{ stage_id: 'draft', name: 'Draft', order: 1 }],
          initial_stage: 'draft',
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.workflow.list',
    title: 'List Workflows',
    description: 'Lists available workflow definitions.',
    args_schema_json: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['active', 'archived', 'all'], default: 'active' },
        limit: { type: 'number', default: 50 },
        offset: { type: 'number', default: 0 },
      },
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        workflows: { type: 'array', items: { type: 'object' } },
        total: { type: 'number' },
        has_more: { type: 'boolean' },
      },
      required: ['workflows', 'total'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['workflow:read'],
    tags: ['workflow', 'list', 'read', 'core'],
    examples: [
      {
        description: 'List active workflows',
        args: { status: 'active', limit: 10 },
        returns: { workflows: [], total: 0, has_more: false },
      },
    ],
    version: 'v1',
  },

  // ===== Entity Tools =====
  {
    tool_name: 'groovy.entity.create',
    title: 'Create Entity',
    description: 'Creates a generic entity of a specified type with given properties.',
    args_schema_json: {
      type: 'object',
      properties: {
        entity_type: { type: 'string', description: 'Type of entity (e.g., "project", "order", "sample")' },
        properties: { type: 'object', description: 'Entity properties' },
        parent_id: { type: 'string', description: 'Optional parent entity ID' },
        workflow_id: { type: 'string', description: 'Optional workflow to start' },
      },
      required: ['entity_type', 'properties'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        entity_id: { type: 'string' },
        entity_type: { type: 'string' },
        created_at: { type: 'string', format: 'date-time' },
        workflow_instance_id: { type: 'string' },
      },
      required: ['entity_id', 'entity_type'],
    },
    side_effects: 'write_canonical',
    risk_level: 'low',
    required_permissions: ['entity:create'],
    tags: ['entity', 'create', 'core'],
    examples: [
      {
        description: 'Create a project entity',
        args: {
          entity_type: 'project',
          properties: { name: 'New Collection', season: 'FW24' },
        },
        returns: {
          entity_id: 'proj_xyz',
          entity_type: 'project',
          created_at: '2024-01-15T10:00:00Z',
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.entity.update',
    title: 'Update Entity',
    description: 'Updates properties of an existing entity.',
    args_schema_json: {
      type: 'object',
      properties: {
        entity_id: { type: 'string', description: 'Entity to update' },
        properties: { type: 'object', description: 'Properties to update' },
      },
      required: ['entity_id', 'properties'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        entity_id: { type: 'string' },
        updated_fields: { type: 'array', items: { type: 'string' } },
        updated_at: { type: 'string', format: 'date-time' },
      },
      required: ['entity_id'],
    },
    side_effects: 'write_canonical',
    risk_level: 'low',
    required_permissions: ['entity:update'],
    tags: ['entity', 'update', 'core'],
    examples: [
      {
        description: 'Update project properties',
        args: {
          entity_id: 'proj_xyz',
          properties: { status: 'in_progress' },
        },
        returns: {
          entity_id: 'proj_xyz',
          updated_fields: ['status'],
          updated_at: '2024-01-15T11:00:00Z',
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.entity.delete',
    title: 'Delete Entity',
    description: 'Deletes an entity. May cascade to related entities.',
    args_schema_json: {
      type: 'object',
      properties: {
        entity_id: { type: 'string', description: 'Entity to delete' },
        cascade: { type: 'boolean', description: 'Delete related entities', default: false },
      },
      required: ['entity_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        deleted_count: { type: 'number', description: 'Total entities deleted' },
        deleted_at: { type: 'string', format: 'date-time' },
      },
      required: ['success'],
    },
    side_effects: 'write_canonical',
    risk_level: 'high',
    required_permissions: ['entity:delete'],
    tags: ['entity', 'delete', 'core', 'destructive'],
    examples: [
      {
        description: 'Delete project with cascade',
        args: { entity_id: 'proj_xyz', cascade: true },
        returns: { success: true, deleted_count: 5, deleted_at: '2024-01-15T12:00:00Z' },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.entity.get',
    title: 'Get Entity',
    description: 'Retrieves an entity by ID with optional related data.',
    args_schema_json: {
      type: 'object',
      properties: {
        entity_id: { type: 'string', description: 'Entity to retrieve' },
        include_children: { type: 'boolean', description: 'Include child entities' },
        include_history: { type: 'boolean', description: 'Include change history' },
      },
      required: ['entity_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        entity_id: { type: 'string' },
        entity_type: { type: 'string' },
        properties: { type: 'object' },
        children: { type: 'array', items: { type: 'object' } },
        history: { type: 'array', items: { type: 'object' } },
        created_at: { type: 'string' },
        updated_at: { type: 'string' },
      },
      required: ['entity_id', 'entity_type', 'properties'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['entity:read'],
    tags: ['entity', 'read', 'core'],
    examples: [
      {
        description: 'Get entity with children',
        args: { entity_id: 'proj_xyz', include_children: true },
        returns: {
          entity_id: 'proj_xyz',
          entity_type: 'project',
          properties: { name: 'New Collection' },
          children: [],
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.entity.list',
    title: 'List Entities',
    description: 'Lists entities with filtering.',
    args_schema_json: {
      type: 'object',
      properties: {
        entity_type: { type: 'string', description: 'Filter by entity type' },
        parent_id: { type: 'string', description: 'Filter by parent' },
        workflow_id: { type: 'string', description: 'Filter by workflow' },
        status: { type: 'string', description: 'Filter by workflow status' },
        limit: { type: 'number', default: 50 },
        offset: { type: 'number', default: 0 },
      },
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        entities: { type: 'array', items: { type: 'object' } },
        total: { type: 'number' },
        has_more: { type: 'boolean' },
      },
      required: ['entities', 'total'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['entity:read'],
    tags: ['entity', 'list', 'read', 'core'],
    examples: [
      {
        description: 'List all projects',
        args: { entity_type: 'project', limit: 10 },
        returns: { entities: [], total: 0, has_more: false },
      },
    ],
    version: 'v1',
  },

  // ===== User/Assignment Tools =====
  {
    tool_name: 'groovy.user.lookup',
    title: 'Lookup User',
    description: 'Looks up a user by name, email, or ID.',
    args_schema_json: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query (name, email, or ID)' },
        include_inactive: { type: 'boolean', default: false },
      },
      required: ['query'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        users: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              user_id: { type: 'string' },
              name: { type: 'string' },
              email: { type: 'string' },
              role: { type: 'string' },
              is_active: { type: 'boolean' },
            },
          },
        },
        total: { type: 'number' },
      },
      required: ['users'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['user:read'],
    tags: ['user', 'read', 'lookup'],
    examples: [
      {
        description: 'Lookup user by email',
        args: { query: 'john@example.com' },
        returns: {
          users: [{ user_id: 'user_123', name: 'John Doe', email: 'john@example.com', role: 'developer', is_active: true }],
          total: 1,
        },
      },
    ],
    version: 'v1',
  },

  // ===== Notification Tools =====
  {
    tool_name: 'groovy.notification.send',
    title: 'Send Notification',
    description: 'Sends a notification to one or more users.',
    args_schema_json: {
      type: 'object',
      properties: {
        recipients: { type: 'array', items: { type: 'string' }, description: 'User IDs to notify' },
        channel: { type: 'string', enum: ['email', 'in_app', 'slack', 'all'], default: 'in_app' },
        title: { type: 'string', description: 'Notification title' },
        message: { type: 'string', description: 'Notification body' },
        action_url: { type: 'string', description: 'Optional link to action' },
        priority: { type: 'string', enum: ['low', 'normal', 'high'], default: 'normal' },
      },
      required: ['recipients', 'title', 'message'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        notification_id: { type: 'string' },
        delivered_count: { type: 'number' },
        sent_at: { type: 'string', format: 'date-time' },
      },
      required: ['notification_id', 'delivered_count'],
    },
    side_effects: 'write_external',
    risk_level: 'low',
    required_permissions: ['notification:send'],
    tags: ['notification', 'communication'],
    examples: [
      {
        description: 'Send task reminder',
        args: {
          recipients: ['user_abc'],
          channel: 'email',
          title: 'Task Reminder',
          message: 'Your task "Review PR" is due tomorrow.',
          priority: 'high',
        },
        returns: { notification_id: 'notif_xyz', delivered_count: 1, sent_at: '2024-01-15T10:00:00Z' },
      },
    ],
    version: 'v1',
  },

  // ===== Comment/Attachment Tools =====
  {
    tool_name: 'groovy.comment.add',
    title: 'Add Comment',
    description: 'Adds a comment to an entity (task, workflow instance, etc.).',
    args_schema_json: {
      type: 'object',
      properties: {
        entity_id: { type: 'string', description: 'Entity to comment on' },
        content: { type: 'string', description: 'Comment text (supports markdown)' },
        mentions: { type: 'array', items: { type: 'string' }, description: 'User IDs to mention' },
        parent_comment_id: { type: 'string', description: 'For threaded replies' },
      },
      required: ['entity_id', 'content'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        comment_id: { type: 'string' },
        created_at: { type: 'string', format: 'date-time' },
        notified_users: { type: 'array', items: { type: 'string' } },
      },
      required: ['comment_id'],
    },
    side_effects: 'write_canonical',
    risk_level: 'low',
    required_permissions: ['comment:create'],
    tags: ['comment', 'communication', 'core'],
    examples: [
      {
        description: 'Add comment with mention',
        args: {
          entity_id: 'task_xyz',
          content: 'Please review this @user_abc',
          mentions: ['user_abc'],
        },
        returns: {
          comment_id: 'comm_123',
          created_at: '2024-01-15T10:00:00Z',
          notified_users: ['user_abc'],
        },
      },
    ],
    version: 'v1',
  },

  // ===== Context Lookup Tools (Read-Only) =====
  // These tools are used by the Resolver stage to look up existing entities
  // before planning writes. They are read-only and have no side effects.

  // Workflow Lookups
  {
    tool_name: 'groovy.workflow.search',
    title: 'Search Workflows',
    description: 'Searches workflows by name, description, or tags. Use this to find workflows when user references them by description or partial name.',
    args_schema_json: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query (matches name, description, tags)' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Filter by specific tags' },
        domain: { type: 'string', description: 'Filter by domain (fashion, construction, mro)' },
        limit: { type: 'number', description: 'Max results to return', default: 10 },
      },
      required: ['query'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              description: { type: 'string' },
              tags: { type: 'array', items: { type: 'string' } },
              domain: { type: 'string' },
              updated_at: { type: 'string' },
              usage_score: { type: 'number', description: 'How frequently this workflow is used' },
            },
          },
        },
        total: { type: 'number' },
      },
      required: ['results'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['workflow:read'],
    tags: ['workflow', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Search for photo shoot workflows',
        args: { query: 'photo shoot', domain: 'fashion' },
        returns: {
          results: [
            { id: 'wf_photo_001', name: 'Photo Shoot Workflow', tags: ['photo', 'shoot'], usage_score: 85 },
          ],
          total: 1,
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.workflow.list_recent',
    title: 'List Recent Workflows',
    description: 'Lists recently used or modified workflows. Use when user says "last workflow" or "recent workflow".',
    args_schema_json: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max results', default: 5 },
        team_id: { type: 'string', description: 'Filter by team' },
        user_id: { type: 'string', description: 'Filter by user who used/modified' },
        domain: { type: 'string', description: 'Filter by domain' },
      },
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              last_used_at: { type: 'string' },
              last_modified_at: { type: 'string' },
              usage_count: { type: 'number' },
            },
          },
        },
      },
      required: ['results'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['workflow:read'],
    tags: ['workflow', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Get last 3 workflows for team',
        args: { limit: 3, team_id: 'team_fashion_01' },
        returns: {
          results: [
            { id: 'wf_001', name: 'Sample Approval', last_used_at: '2024-01-15T10:00:00Z', usage_count: 50 },
          ],
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.workflow.get_by_id',
    title: 'Get Workflow by ID',
    description: 'Retrieves full workflow details by ID. Use after resolving a workflow reference to get stage information.',
    args_schema_json: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string', description: 'Workflow ID to retrieve' },
        include_stages: { type: 'boolean', description: 'Include full stage definitions', default: true },
        include_usage_stats: { type: 'boolean', description: 'Include usage statistics', default: false },
      },
      required: ['workflow_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        workflow: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            description: { type: 'string' },
            stages: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  stage_id: { type: 'string' },
                  name: { type: 'string' },
                  order: { type: 'number' },
                  inputs: { type: 'array', items: { type: 'object' } },
                  outputs: { type: 'array', items: { type: 'object' } },
                },
              },
            },
            tags: { type: 'array', items: { type: 'string' } },
            domain: { type: 'string' },
            created_at: { type: 'string' },
            updated_at: { type: 'string' },
          },
        },
      },
      required: ['workflow'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['workflow:read'],
    tags: ['workflow', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Get workflow with stages',
        args: { workflow_id: 'wf_photo_001', include_stages: true },
        returns: {
          workflow: {
            id: 'wf_photo_001',
            name: 'Photo Shoot Workflow',
            stages: [
              { stage_id: 'prep', name: 'Preparation', order: 1 },
              { stage_id: 'shoot', name: 'Shoot Day', order: 2 },
              { stage_id: 'review', name: 'Review', order: 3 },
            ],
          },
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.workflow.get_most_used',
    title: 'Get Most Used Workflows',
    description: 'Returns workflows ranked by usage frequency. Use when user says "the workflow we always use" or "standard workflow".',
    args_schema_json: {
      type: 'object',
      properties: {
        domain: { type: 'string', description: 'Filter by domain' },
        team_id: { type: 'string', description: 'Filter by team' },
        window_days: { type: 'number', description: 'Usage window in days', default: 30 },
        limit: { type: 'number', description: 'Max results', default: 5 },
      },
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              usage_count: { type: 'number' },
              usage_score: { type: 'number', description: 'Normalized score 0-100' },
              last_used_at: { type: 'string' },
            },
          },
        },
      },
      required: ['results'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['workflow:read'],
    tags: ['workflow', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Get most used fashion workflows',
        args: { domain: 'fashion', limit: 3 },
        returns: {
          results: [
            { id: 'wf_photo_001', name: 'Photo Shoot Workflow', usage_count: 150, usage_score: 95 },
            { id: 'wf_sample_001', name: 'Sample Request', usage_count: 120, usage_score: 80 },
          ],
        },
      },
    ],
    version: 'v1',
  },

  // Playbook Lookups
  {
    tool_name: 'groovy.playbook.search',
    title: 'Search Playbooks',
    description: 'Searches playbooks by name, description, or tags. Use to find automation playbooks.',
    args_schema_json: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Filter by tags' },
        domain: { type: 'string', description: 'Filter by domain' },
        trigger_type: { type: 'string', enum: ['manual', 'scheduled', 'event'], description: 'Filter by trigger type' },
        limit: { type: 'number', default: 10 },
      },
      required: ['query'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              description: { type: 'string' },
              tags: { type: 'array', items: { type: 'string' } },
              trigger_type: { type: 'string' },
              usage_score: { type: 'number' },
            },
          },
        },
        total: { type: 'number' },
      },
      required: ['results'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['playbook:read'],
    tags: ['playbook', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Search for sample tracking playbooks',
        args: { query: 'sample tracking' },
        returns: {
          results: [
            { id: 'pb_sample_001', name: 'Sample Tracking Automation', trigger_type: 'event', usage_score: 75 },
          ],
          total: 1,
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.playbook.list_recent',
    title: 'List Recent Playbooks',
    description: 'Lists recently used or modified playbooks. Use when user says "last playbook".',
    args_schema_json: {
      type: 'object',
      properties: {
        limit: { type: 'number', default: 5 },
        team_id: { type: 'string' },
        user_id: { type: 'string' },
        domain: { type: 'string' },
      },
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              last_used_at: { type: 'string' },
              last_run_status: { type: 'string', enum: ['success', 'failed', 'running'] },
              run_count: { type: 'number' },
            },
          },
        },
      },
      required: ['results'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['playbook:read'],
    tags: ['playbook', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Get recent playbooks',
        args: { limit: 3 },
        returns: {
          results: [
            { id: 'pb_001', name: 'Daily Status Report', last_used_at: '2024-01-15T10:00:00Z', last_run_status: 'success' },
          ],
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.playbook.get_by_id',
    title: 'Get Playbook by ID',
    description: 'Retrieves full playbook details by ID including task recipes and triggers.',
    args_schema_json: {
      type: 'object',
      properties: {
        playbook_id: { type: 'string', description: 'Playbook ID' },
        include_run_history: { type: 'boolean', default: false },
      },
      required: ['playbook_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        playbook: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            description: { type: 'string' },
            trigger: { type: 'object' },
            task_recipes: { type: 'array', items: { type: 'object' } },
            tags: { type: 'array', items: { type: 'string' } },
            is_active: { type: 'boolean' },
          },
        },
      },
      required: ['playbook'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['playbook:read'],
    tags: ['playbook', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Get playbook details',
        args: { playbook_id: 'pb_sample_001' },
        returns: {
          playbook: {
            id: 'pb_sample_001',
            name: 'Sample Tracking',
            trigger: { type: 'event', event: 'sample.received' },
            task_recipes: [{ name: 'Update inventory', assignee_rule: 'warehouse_team' }],
          },
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.playbook.get_most_used',
    title: 'Get Most Used Playbooks',
    description: 'Returns playbooks ranked by usage. Use when user says "the playbook we always use".',
    args_schema_json: {
      type: 'object',
      properties: {
        domain: { type: 'string' },
        team_id: { type: 'string' },
        window_days: { type: 'number', default: 30 },
        limit: { type: 'number', default: 5 },
      },
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              run_count: { type: 'number' },
              usage_score: { type: 'number' },
              success_rate: { type: 'number' },
            },
          },
        },
      },
      required: ['results'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['playbook:read'],
    tags: ['playbook', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Get most used playbooks',
        args: { domain: 'fashion', limit: 3 },
        returns: {
          results: [
            { id: 'pb_001', name: 'Sample Tracking', run_count: 200, usage_score: 90, success_rate: 0.95 },
          ],
        },
      },
    ],
    version: 'v1',
  },

  // Task Lookups
  {
    tool_name: 'groovy.task.search',
    title: 'Search Tasks',
    description: 'Searches tasks by name, description, assignee, or tags. Use to find existing tasks.',
    args_schema_json: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
        assignee: { type: 'string', description: 'Filter by assignee user ID' },
        status: { type: 'array', items: { type: 'string' }, description: 'Filter by status(es)' },
        workflow_id: { type: 'string', description: 'Filter by workflow' },
        tags: { type: 'array', items: { type: 'string' } },
        due_before: { type: 'string', format: 'date-time' },
        due_after: { type: 'string', format: 'date-time' },
        limit: { type: 'number', default: 10 },
      },
      required: ['query'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              status: { type: 'string' },
              assignee: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } },
              due_date: { type: 'string' },
              priority: { type: 'string' },
            },
          },
        },
        total: { type: 'number' },
      },
      required: ['results'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['task:read'],
    tags: ['task', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Search for review tasks',
        args: { query: 'review', status: ['pending', 'in_progress'] },
        returns: {
          results: [
            { id: 'task_001', name: 'Review samples', status: 'pending', priority: 'high' },
          ],
          total: 1,
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.task.get_by_id',
    title: 'Get Task by ID',
    description: 'Retrieves full task details by ID.',
    args_schema_json: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: 'Task ID' },
        include_comments: { type: 'boolean', default: false },
        include_history: { type: 'boolean', default: false },
      },
      required: ['task_id'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        task: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            description: { type: 'string' },
            status: { type: 'string' },
            assignee: { type: 'object' },
            due_date: { type: 'string' },
            priority: { type: 'string' },
            workflow_id: { type: 'string' },
            tags: { type: 'array', items: { type: 'string' } },
            comments: { type: 'array', items: { type: 'object' } },
            history: { type: 'array', items: { type: 'object' } },
          },
        },
      },
      required: ['task'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['task:read'],
    tags: ['task', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Get task with comments',
        args: { task_id: 'task_001', include_comments: true },
        returns: {
          task: {
            id: 'task_001',
            name: 'Review samples',
            status: 'pending',
            comments: [{ id: 'c1', content: 'Waiting for shipping' }],
          },
        },
      },
    ],
    version: 'v1',
  },

  // User/Team Lookups
  {
    tool_name: 'groovy.user.search',
    title: 'Search Users',
    description: 'Searches users by name, email, role, or team. Use to resolve user references.',
    args_schema_json: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query (name, email)' },
        role: { type: 'string', description: 'Filter by role' },
        team_id: { type: 'string', description: 'Filter by team' },
        include_inactive: { type: 'boolean', default: false },
        limit: { type: 'number', default: 10 },
      },
      required: ['query'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              email: { type: 'string' },
              role: { type: 'string' },
              team: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } },
              is_active: { type: 'boolean' },
            },
          },
        },
        total: { type: 'number' },
      },
      required: ['results'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['user:read'],
    tags: ['user', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Search for user by name',
        args: { query: 'Sarah' },
        returns: {
          results: [
            { id: 'user_001', name: 'Sarah Johnson', email: 'sarah@example.com', role: 'designer' },
          ],
          total: 1,
        },
      },
    ],
    version: 'v1',
  },
  {
    tool_name: 'groovy.team.search',
    title: 'Search Teams',
    description: 'Searches teams by name or domain. Use to resolve team references.',
    args_schema_json: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query (team name)' },
        domain: { type: 'string', description: 'Filter by domain' },
        include_members: { type: 'boolean', default: false },
        limit: { type: 'number', default: 10 },
      },
      required: ['query'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              domain: { type: 'string' },
              member_count: { type: 'number' },
              members: { type: 'array', items: { type: 'object' } },
            },
          },
        },
        total: { type: 'number' },
      },
      required: ['results'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['team:read'],
    tags: ['team', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Search for design team',
        args: { query: 'design', include_members: true },
        returns: {
          results: [
            { id: 'team_001', name: 'Design Team', domain: 'fashion', member_count: 5 },
          ],
          total: 1,
        },
      },
    ],
    version: 'v1',
  },

  // Item/Inventory Lookups
  {
    tool_name: 'groovy.item.lookup_by_code',
    title: 'Lookup Item by Code',
    description: 'Looks up an item by QR code, barcode, or SKU. Use when user scans or mentions a code.',
    args_schema_json: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'QR code, barcode, or SKU' },
        code_type: { type: 'string', enum: ['qr', 'barcode', 'sku', 'auto'], default: 'auto' },
      },
      required: ['code'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        item: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            code: { type: 'string' },
            code_type: { type: 'string' },
            name: { type: 'string' },
            type: { type: 'string', description: 'Item type (sample, product, material)' },
            status: { type: 'string' },
            location: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } },
            workflow_instance_id: { type: 'string' },
            metadata: { type: 'object' },
          },
        },
        found: { type: 'boolean' },
      },
      required: ['found'],
    },
    side_effects: 'none',
    risk_level: 'low',
    required_permissions: ['item:read'],
    tags: ['item', 'inventory', 'read', 'context_lookup', 'resolver'],
    examples: [
      {
        description: 'Lookup sample by QR code',
        args: { code: 'SAMPLE-2024-001' },
        returns: {
          found: true,
          item: {
            id: 'item_001',
            code: 'SAMPLE-2024-001',
            name: 'FW24 Sample #1',
            type: 'sample',
            status: 'in_transit',
            location: { id: 'loc_ny', name: 'NY Showroom' },
          },
        },
      },
    ],
    version: 'v1',
  },

  // ===== Batch Operations =====
  {
    tool_name: 'groovy.batch.create_tasks',
    title: 'Batch Create Tasks',
    description: 'Creates multiple tasks in a single operation.',
    args_schema_json: {
      type: 'object',
      properties: {
        tasks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              description: { type: 'string' },
              assignee: { type: 'string' },
              due_date: { type: 'string' },
              priority: { type: 'string' },
            },
            required: ['name'],
          },
          description: 'Tasks to create',
        },
        workflow_id: { type: 'string', description: 'Optional workflow for all tasks' },
        fail_on_error: { type: 'boolean', description: 'Stop on first error', default: true },
      },
      required: ['tasks'],
    },
    returns_schema_json: {
      type: 'object',
      properties: {
        created_tasks: { type: 'array', items: { type: 'object' } },
        created_count: { type: 'number' },
        failed_count: { type: 'number' },
        errors: { type: 'array', items: { type: 'object' } },
      },
      required: ['created_tasks', 'created_count'],
    },
    side_effects: 'write_canonical',
    risk_level: 'medium',
    required_permissions: ['task:create', 'batch:execute'],
    tags: ['batch', 'task', 'bulk'],
    examples: [
      {
        description: 'Create multiple review tasks',
        args: {
          tasks: [
            { name: 'Review Section 1', assignee: 'user_a' },
            { name: 'Review Section 2', assignee: 'user_b' },
          ],
        },
        returns: {
          created_tasks: [
            { task_id: 'task_1', name: 'Review Section 1' },
            { task_id: 'task_2', name: 'Review Section 2' },
          ],
          created_count: 2,
          failed_count: 0,
          errors: [],
        },
      },
    ],
    version: 'v1',
  },
];

// Context lookup tools (for Resolver stage)
export const CONTEXT_LOOKUP_TOOL_NAMES = [
  'groovy.workflow.search',
  'groovy.workflow.list_recent',
  'groovy.workflow.get_by_id',
  'groovy.workflow.get_most_used',
  'groovy.playbook.search',
  'groovy.playbook.list_recent',
  'groovy.playbook.get_by_id',
  'groovy.playbook.get_most_used',
  'groovy.task.search',
  'groovy.task.get_by_id',
  'groovy.user.search',
  'groovy.team.search',
  'groovy.item.lookup_by_code',
];

// Default toolset containing all v0 tools (including lookup tools)
export const DEFAULT_TOOLSET_V0 = {
  toolset_id: 'toolset_groovy_v0',
  name: 'Groovy Core V0',
  description: 'Default toolset containing all core Groovy tools for task, workflow, and entity management.',
  tool_names: DEFAULT_TOOLS_V0.map(t => t.tool_name),
  is_default: true,
  domain: undefined, // Global default
};

// Context Lookup Toolset (read-only tools for Resolver stage)
export const CONTEXT_LOOKUP_TOOLSET = {
  toolset_id: 'toolset_context_lookup_v1',
  name: 'Context Lookup V1',
  description: 'Read-only lookup tools for the Resolver stage to resolve entity references before planning writes.',
  tool_names: CONTEXT_LOOKUP_TOOL_NAMES,
  is_default: false,
  domain: undefined, // Global
};

// ===== Seed Mutation =====

export const seedDefaultToolsV0 = mutation({
  args: {
    force: v.optional(v.boolean()), // Force re-seed even if tools exist
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();
    const results = {
      toolsCreated: 0,
      toolsSkipped: 0,
      toolsetCreated: false,
      toolsetSkipped: false,
      errors: [] as string[],
    };

    // Seed tools
    for (const toolDef of DEFAULT_TOOLS_V0) {
      const existing = await ctx.db
        .query('tools')
        .withIndex('by_tool_name', (q) => q.eq('tool_name', toolDef.tool_name))
        .first();

      if (existing && !args.force) {
        results.toolsSkipped++;
        continue;
      }

      if (existing && args.force) {
        // Update existing tool
        await ctx.db.patch(existing._id, {
          ...toolDef,
          is_active: true,
          updated_at: now,
        });
        results.toolsCreated++;
      } else {
        // Create new tool
        await ctx.db.insert('tools', {
          ...toolDef,
          is_active: true,
          created_at: now,
          updated_at: now,
        });
        results.toolsCreated++;
      }
    }

    // Seed default toolset
    const existingToolset = await ctx.db
      .query('toolsets')
      .withIndex('by_toolset_id', (q) => q.eq('toolset_id', DEFAULT_TOOLSET_V0.toolset_id))
      .first();

    if (existingToolset && !args.force) {
      results.toolsetSkipped = true;
    } else if (existingToolset && args.force) {
      await ctx.db.patch(existingToolset._id, {
        ...DEFAULT_TOOLSET_V0,
        updated_at: now,
      });
      results.toolsetCreated = true;
    } else {
      await ctx.db.insert('toolsets', {
        ...DEFAULT_TOOLSET_V0,
        created_at: now,
        updated_at: now,
      });
      results.toolsetCreated = true;
    }

    // Seed context lookup toolset
    const existingContextToolset = await ctx.db
      .query('toolsets')
      .withIndex('by_toolset_id', (q) => q.eq('toolset_id', CONTEXT_LOOKUP_TOOLSET.toolset_id))
      .first();

    if (!existingContextToolset) {
      await ctx.db.insert('toolsets', {
        ...CONTEXT_LOOKUP_TOOLSET,
        created_at: now,
        updated_at: now,
      });
    } else if (args.force) {
      await ctx.db.patch(existingContextToolset._id, {
        ...CONTEXT_LOOKUP_TOOLSET,
        updated_at: now,
      });
    }

    return results;
  },
});

// Query to check seed status
export const getSeedStatus = mutation({
  args: {},
  handler: async (ctx) => {
    const toolCount = (await ctx.db.query('tools').collect()).length;
    const toolsetCount = (await ctx.db.query('toolsets').collect()).length;

    const defaultToolset = await ctx.db
      .query('toolsets')
      .withIndex('by_toolset_id', (q) => q.eq('toolset_id', DEFAULT_TOOLSET_V0.toolset_id))
      .first();

    const contextLookupToolset = await ctx.db
      .query('toolsets')
      .withIndex('by_toolset_id', (q) => q.eq('toolset_id', CONTEXT_LOOKUP_TOOLSET.toolset_id))
      .first();

    // Count context lookup tools
    const contextLookupToolCount = CONTEXT_LOOKUP_TOOL_NAMES.length;

    return {
      totalTools: toolCount,
      totalToolsets: toolsetCount,
      expectedTools: DEFAULT_TOOLS_V0.length,
      expectedContextLookupTools: contextLookupToolCount,
      hasDefaultToolset: !!defaultToolset,
      hasContextLookupToolset: !!contextLookupToolset,
      defaultToolsetId: DEFAULT_TOOLSET_V0.toolset_id,
      contextLookupToolsetId: CONTEXT_LOOKUP_TOOLSET.toolset_id,
      needsSeed: toolCount === 0 || !defaultToolset || !contextLookupToolset,
    };
  },
});
