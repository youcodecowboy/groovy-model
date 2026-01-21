import { NextRequest, NextResponse } from 'next/server';
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../../../../convex/_generated/api';

const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// GET - List versions for an agent or all agents
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agentName = searchParams.get('agent');

    if (agentName) {
      // Get version history for specific agent
      const versions = await convex.query(api.agentPrompts.getVersionHistory, {
        agentName,
      });

      const activePrompt = await convex.query(api.agentPrompts.getActivePrompt, {
        agentName,
      });

      return NextResponse.json({
        agentName,
        activeVersion: activePrompt?.version || null,
        versions: versions.map(v => ({
          version: v.version,
          versionLabel: v.versionLabel,
          isActive: v.isActive,
          createdAt: v.createdAt,
          createdBy: v.createdBy,
          description: v.description,
          stats: v.stats,
          promptPreview: v.systemPrompt.slice(0, 200) + (v.systemPrompt.length > 200 ? '...' : ''),
        })),
      });
    }

    // List all agents
    const agents = await convex.query(api.agentPrompts.listAllAgents, {});

    return NextResponse.json({ agents });
  } catch (error) {
    console.error('Error fetching prompts:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch prompts' },
      { status: 500 }
    );
  }
}

// POST - Create a new version
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { agentName, systemPrompt, description, createdBy, activateImmediately } = body;

    if (!agentName || !systemPrompt) {
      return NextResponse.json(
        { error: 'agentName and systemPrompt are required' },
        { status: 400 }
      );
    }

    const result = await convex.mutation(api.agentPrompts.createVersion, {
      agentName,
      systemPrompt,
      description,
      createdBy,
      activateImmediately: activateImmediately ?? false,
    });

    return NextResponse.json({
      success: true,
      promptId: result.promptId,
      version: result.version,
      message: `Created version ${result.version} for ${agentName}`,
    });
  } catch (error) {
    console.error('Error creating prompt version:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create prompt version' },
      { status: 500 }
    );
  }
}

// PATCH - Set active version
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { agentName, version } = body;

    if (!agentName || version === undefined) {
      return NextResponse.json(
        { error: 'agentName and version are required' },
        { status: 400 }
      );
    }

    const result = await convex.mutation(api.agentPrompts.setActiveVersion, {
      agentName,
      version,
    });

    return NextResponse.json({
      success: true,
      activated: result.activated,
      version: result.version,
      message: `Activated version ${version} for ${agentName}`,
    });
  } catch (error) {
    console.error('Error setting active version:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to set active version' },
      { status: 500 }
    );
  }
}

// DELETE - Delete a version
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agentName = searchParams.get('agent');
    const version = searchParams.get('version');

    if (!agentName || !version) {
      return NextResponse.json(
        { error: 'agent and version query params are required' },
        { status: 400 }
      );
    }

    await convex.mutation(api.agentPrompts.deleteVersion, {
      agentName,
      version: parseInt(version, 10),
    });

    return NextResponse.json({
      success: true,
      message: `Deleted version ${version} for ${agentName}`,
    });
  } catch (error) {
    console.error('Error deleting version:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to delete version' },
      { status: 500 }
    );
  }
}
