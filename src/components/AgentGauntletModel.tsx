'use client';

// Agent Gauntlet Model - Visual representation of the multi-agent pipeline
// Update GAUNTLET_VERSION when the structure changes

const GAUNTLET_VERSION = '2.0.0';

interface StageNode {
  id: string;
  name: string;
  shortName: string;
  description: string;
  color: string;
}

interface ConnectionProps {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}

const STAGES: StageNode[] = [
  {
    id: 'context',
    name: 'Context Drafter',
    shortName: 'Context',
    description: 'Drafts initial context pack from raw input',
    color: 'blue',
  },
  {
    id: 'route',
    name: 'Contract Router',
    shortName: 'Router',
    description: 'Routes to appropriate contract type based on input patterns',
    color: 'purple',
  },
  {
    id: 'interpret',
    name: 'Interpreter',
    shortName: 'Interpret',
    description: 'Interprets user intent and drafts contract slots',
    color: 'cyan',
  },
  {
    id: 'resolve',
    name: 'Resolver',
    shortName: 'Resolve',
    description: 'Resolves fuzzy entity references to explicit IDs using context lookup tools',
    color: 'indigo',
  },
  {
    id: 'assess',
    name: 'Critic',
    shortName: 'Critic',
    description: 'Assesses interpretation quality and contract completeness',
    color: 'yellow',
  },
  {
    id: 'gaps',
    name: 'Gap Detector',
    shortName: 'Gaps',
    description: 'Identifies missing information and blocking questions',
    color: 'orange',
  },
  {
    id: 'prompt',
    name: 'User Prompter',
    shortName: 'Prompt',
    description: 'Generates clarifying questions for user',
    color: 'amber',
  },
  {
    id: 'plan',
    name: 'Planner',
    shortName: 'Plan',
    description: 'Creates executable action plan with tool calls',
    color: 'green',
  },
  {
    id: 'verify',
    name: 'Verifier',
    shortName: 'Verify',
    description: 'Validates plan safety and correctness',
    color: 'emerald',
  },
  {
    id: 'approve',
    name: 'Approval Gate',
    shortName: 'Approve',
    description: 'User approval checkpoint for high-risk operations',
    color: 'teal',
  },
  {
    id: 'execute',
    name: 'Executor',
    shortName: 'Execute',
    description: 'Executes approved tool calls and captures results',
    color: 'rose',
  },
];

const CONNECTIONS: ConnectionProps[] = [
  { from: 'input', to: 'context' },
  { from: 'context', to: 'route' },
  { from: 'route', to: 'interpret' },
  { from: 'interpret', to: 'resolve' },
  { from: 'resolve', to: 'assess' },
  { from: 'assess', to: 'gaps' },
  { from: 'gaps', to: 'prompt', dashed: true, label: 'if gaps' },
  { from: 'prompt', to: 'user', dashed: true },
  { from: 'gaps', to: 'plan', label: 'if clear' },
  { from: 'plan', to: 'verify' },
  { from: 'verify', to: 'approve' },
  { from: 'approve', to: 'execute' },
  { from: 'execute', to: 'output' },
];

const COLOR_MAP: Record<string, { bg: string; border: string; text: string }> = {
  blue: {
    bg: 'bg-blue-100 dark:bg-blue-900/30',
    border: 'border-blue-300 dark:border-blue-700',
    text: 'text-blue-700 dark:text-blue-300',
  },
  purple: {
    bg: 'bg-purple-100 dark:bg-purple-900/30',
    border: 'border-purple-300 dark:border-purple-700',
    text: 'text-purple-700 dark:text-purple-300',
  },
  cyan: {
    bg: 'bg-cyan-100 dark:bg-cyan-900/30',
    border: 'border-cyan-300 dark:border-cyan-700',
    text: 'text-cyan-700 dark:text-cyan-300',
  },
  indigo: {
    bg: 'bg-indigo-100 dark:bg-indigo-900/30',
    border: 'border-indigo-300 dark:border-indigo-700',
    text: 'text-indigo-700 dark:text-indigo-300',
  },
  yellow: {
    bg: 'bg-yellow-100 dark:bg-yellow-900/30',
    border: 'border-yellow-300 dark:border-yellow-700',
    text: 'text-yellow-700 dark:text-yellow-300',
  },
  orange: {
    bg: 'bg-orange-100 dark:bg-orange-900/30',
    border: 'border-orange-300 dark:border-orange-700',
    text: 'text-orange-700 dark:text-orange-300',
  },
  amber: {
    bg: 'bg-amber-100 dark:bg-amber-900/30',
    border: 'border-amber-300 dark:border-amber-700',
    text: 'text-amber-700 dark:text-amber-300',
  },
  green: {
    bg: 'bg-green-100 dark:bg-green-900/30',
    border: 'border-green-300 dark:border-green-700',
    text: 'text-green-700 dark:text-green-300',
  },
  emerald: {
    bg: 'bg-emerald-100 dark:bg-emerald-900/30',
    border: 'border-emerald-300 dark:border-emerald-700',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  teal: {
    bg: 'bg-teal-100 dark:bg-teal-900/30',
    border: 'border-teal-300 dark:border-teal-700',
    text: 'text-teal-700 dark:text-teal-300',
  },
  rose: {
    bg: 'bg-rose-100 dark:bg-rose-900/30',
    border: 'border-rose-300 dark:border-rose-700',
    text: 'text-rose-700 dark:text-rose-300',
  },
};

function StageBox({ stage }: { stage: StageNode }) {
  const colors = COLOR_MAP[stage.color];
  return (
    <div
      className={`px-3 py-2 rounded-lg border-2 ${colors.bg} ${colors.border} min-w-[90px] text-center`}
      title={stage.description}
    >
      <div className={`text-xs font-semibold ${colors.text}`}>{stage.shortName}</div>
    </div>
  );
}

function Arrow({ dashed, label }: { dashed?: boolean; label?: string }) {
  return (
    <div className="flex items-center gap-1">
      <div
        className={`w-6 h-0.5 ${dashed ? 'border-t-2 border-dashed border-zinc-400' : 'bg-zinc-400 dark:bg-zinc-600'}`}
      />
      {label && <span className="text-[10px] text-zinc-500 whitespace-nowrap">{label}</span>}
      <svg className="w-2 h-2 text-zinc-400 dark:text-zinc-600" fill="currentColor" viewBox="0 0 8 8">
        <path d="M0 0 L8 4 L0 8 Z" />
      </svg>
    </div>
  );
}

function DownArrow() {
  return (
    <div className="flex flex-col items-center">
      <div className="w-0.5 h-4 bg-zinc-400 dark:bg-zinc-600" />
      <svg className="w-2 h-2 text-zinc-400 dark:text-zinc-600" fill="currentColor" viewBox="0 0 8 8">
        <path d="M0 0 L4 8 L8 0 Z" />
      </svg>
    </div>
  );
}

export function AgentGauntletModel() {
  const contextStage = STAGES.find((s) => s.id === 'context')!;
  const routeStage = STAGES.find((s) => s.id === 'route')!;
  const interpretStage = STAGES.find((s) => s.id === 'interpret')!;
  const resolveStage = STAGES.find((s) => s.id === 'resolve')!;
  const assessStage = STAGES.find((s) => s.id === 'assess')!;
  const gapsStage = STAGES.find((s) => s.id === 'gaps')!;
  const promptStage = STAGES.find((s) => s.id === 'prompt')!;
  const planStage = STAGES.find((s) => s.id === 'plan')!;
  const verifyStage = STAGES.find((s) => s.id === 'verify')!;
  const approveStage = STAGES.find((s) => s.id === 'approve')!;
  const executeStage = STAGES.find((s) => s.id === 'execute')!;

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Agent Gauntlet</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Multi-agent pipeline architecture</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-zinc-500 dark:text-zinc-400">version</span>
          <span className="px-2 py-0.5 text-xs font-mono bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded">
            v{GAUNTLET_VERSION}
          </span>
        </div>
      </div>

      {/* Flow Chart */}
      <div className="overflow-x-auto">
        <div className="min-w-[750px] py-2">
          {/* Main Flow Row 1: Input -> Context -> Route -> Interpret */}
          <div className="flex items-center justify-center gap-2 mb-3">
            <div className="px-3 py-2 rounded-lg border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Input</div>
            </div>
            <Arrow />
            <StageBox stage={contextStage} />
            <Arrow />
            <StageBox stage={routeStage} />
            <Arrow />
            <StageBox stage={interpretStage} />
          </div>

          {/* Down Arrow to Resolution */}
          <div className="flex justify-center mb-2">
            <DownArrow />
          </div>

          {/* Resolution Box */}
          <div className="flex justify-center mb-3">
            <div className="border-2 border-dashed border-indigo-300 dark:border-indigo-700 rounded-lg p-3 bg-indigo-50/50 dark:bg-indigo-900/10">
              <div className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400 mb-2 text-center">
                Reference Resolution
              </div>
              <div className="flex items-center gap-2">
                <StageBox stage={resolveStage} />
                <Arrow dashed label="lookup" />
                <div className="px-2 py-1 rounded border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50">
                  <div className="text-[10px] text-zinc-500">Context Tools</div>
                </div>
              </div>
              <div className="text-[9px] text-indigo-500 dark:text-indigo-400 mt-2 text-center">
                Resolves &quot;the workflow we always use&quot; → wf_123
              </div>
            </div>
          </div>

          {/* Down Arrow to Assessment Loop */}
          <div className="flex justify-center mb-2">
            <DownArrow />
          </div>

          {/* Assessment Loop Box */}
          <div className="flex justify-center mb-3">
            <div className="border-2 border-dashed border-yellow-300 dark:border-yellow-700 rounded-lg p-3 bg-yellow-50/50 dark:bg-yellow-900/10">
              <div className="text-[10px] font-medium text-yellow-600 dark:text-yellow-400 mb-2 text-center">
                Assessment Loop
              </div>
              <div className="flex items-center gap-2">
                <StageBox stage={assessStage} />
                <Arrow />
                <StageBox stage={gapsStage} />
                <Arrow dashed label="if gaps" />
                <StageBox stage={promptStage} />
                <Arrow dashed />
                <div className="px-2 py-1 rounded border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50">
                  <div className="text-[10px] text-zinc-500">User</div>
                </div>
              </div>
            </div>
          </div>

          {/* Down Arrow from Assessment */}
          <div className="flex justify-center mb-2">
            <div className="flex flex-col items-center">
              <span className="text-[10px] text-zinc-500 mb-1">if clear</span>
              <DownArrow />
            </div>
          </div>

          {/* Main Flow Row 2: Plan -> Verify -> Approve -> Execute -> Output */}
          <div className="flex items-center justify-center gap-2">
            <StageBox stage={planStage} />
            <Arrow />
            <StageBox stage={verifyStage} />
            <Arrow />
            <StageBox stage={approveStage} />
            <Arrow dashed label="if approved" />
            <StageBox stage={executeStage} />
            <Arrow />
            <div className="px-3 py-2 rounded-lg border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Output</div>
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-4 pt-3 border-t border-zinc-200 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-4 text-[10px] text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-1">
            <div className="w-4 h-0.5 bg-zinc-400" />
            <span>Flow</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-4 h-0.5 border-t-2 border-dashed border-zinc-400" />
            <span>Conditional</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 border-2 border-dashed border-zinc-400 rounded" />
            <span>I/O</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 border-2 border-indigo-400 rounded bg-indigo-100 dark:bg-indigo-900/30" />
            <span>Resolution</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 border-2 border-yellow-400 rounded bg-yellow-100 dark:bg-yellow-900/30" />
            <span>Loop</span>
          </div>
        </div>
      </div>
    </div>
  );
}
