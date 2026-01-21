import { NextResponse } from 'next/server';
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../../../../../convex/_generated/api';

// Import all static prompts
import { CONTEXT_DRAFTER_SYSTEM_PROMPT } from '@/lib/prompts/context-drafter';
import { INTERPRETER_SYSTEM_PROMPT } from '@/lib/prompts/interpreter';
import { CRITIC_SYSTEM_PROMPT } from '@/lib/prompts/critic';
import { GAP_DETECTOR_SYSTEM_PROMPT } from '@/lib/prompts/gap-detector';
import { USER_PROMPTER_SYSTEM_PROMPT } from '@/lib/prompts/user-prompter';
import { PLANNER_SYSTEM_PROMPT } from '@/lib/prompts/planner';
import { VERIFIER_SYSTEM_PROMPT } from '@/lib/prompts/verifier';

const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// All agent prompts to seed
const INITIAL_PROMPTS = [
  {
    agentName: 'context-drafter',
    systemPrompt: CONTEXT_DRAFTER_SYSTEM_PROMPT,
    description: 'Enriches raw input with contextual information about the actor, domain, and environment.',
  },
  {
    agentName: 'interpreter',
    systemPrompt: INTERPRETER_SYSTEM_PROMPT,
    description: 'Interprets user intent and generates a structured IntentSpec from the ContextPack.',
  },
  {
    agentName: 'critic',
    systemPrompt: CRITIC_SYSTEM_PROMPT,
    description: 'Evaluates the IntentSpec for feasibility, safety, and alignment with user intent.',
  },
  {
    agentName: 'gap-detector',
    systemPrompt: GAP_DETECTOR_SYSTEM_PROMPT,
    description: 'Identifies missing information and context gaps needed to execute the plan.',
  },
  {
    agentName: 'user-prompter',
    systemPrompt: USER_PROMPTER_SYSTEM_PROMPT,
    description: 'Generates clarifying questions to fill identified gaps in user intent.',
  },
  {
    agentName: 'planner',
    systemPrompt: PLANNER_SYSTEM_PROMPT,
    description: 'Creates a detailed ActionPlan with executable steps from the validated IntentSpec.',
  },
  {
    agentName: 'verifier',
    systemPrompt: VERIFIER_SYSTEM_PROMPT,
    description: 'Validates the ActionPlan against policies, safety checks, and conflict detection.',
  },
];

export async function POST() {
  try {
    const results = await convex.mutation(api.agentPrompts.seedInitialPrompts, {
      prompts: INITIAL_PROMPTS,
    });

    return NextResponse.json({
      success: true,
      message: `Seeded ${results.length} agent prompts`,
      results,
    });
  } catch (error) {
    console.error('Failed to seed prompts:', error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    message: 'POST to this endpoint to seed initial v1 prompts for all agents',
    agents: INITIAL_PROMPTS.map(p => p.agentName),
  });
}
