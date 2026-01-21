'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';

interface ResolverRule {
  _id: string;
  rule_id: string;
  name: string;
  description?: string;
  is_active: boolean;
  applies_to_concepts: string[];
  applies_to_slots: string[];
  patterns: Array<{
    type: string;
    value: string;
    weight: number;
    examples?: string[];
  }>;
  required_slots: string[];
  retrieval_plan: Array<{
    tool_name: string;
    args_template: Record<string, unknown>;
    max_results: number;
    purpose: string;
    order: number;
    condition?: string;
  }>;
  ranking: {
    method: string;
    weights: {
      recency: number;
      usage: number;
      tagMatch: number;
      nameMatch: number;
      contextMatch: number;
    };
    llm_prompt_template?: string;
  };
  disambiguation: {
    ask_if_ambiguous: boolean;
    max_candidates: number;
    question_template: string;
    include_previews: boolean;
  };
  thresholds: {
    auto_resolve_min_confidence: number;
    ask_min_confidence: number;
    min_pattern_score?: number;
  };
  examples: Array<{
    input_text: string;
    context?: Record<string, unknown>;
    expected_tool_calls?: Array<{ tool_name: string; args: Record<string, unknown> }>;
    expected_resolution?: {
      resolved_id?: string;
      candidates?: Array<Record<string, unknown>>;
      status: string;
    };
    notes?: string;
  }>;
  version: number;
  domain?: string;
  priority: number;
}

type TabType = 'rules' | 'dry-run' | 'fixtures';

export function ResolverEditor() {
  const [activeTab, setActiveTab] = useState<TabType>('rules');
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDomain, setFilterDomain] = useState<string>('all');
  const [filterConcept, setFilterConcept] = useState<string>('all');

  // Queries
  const rules = useQuery(api.resolverRules.listRules, {
    activeOnly: false,
    domain: filterDomain === 'all' ? undefined : filterDomain,
    concept: filterConcept === 'all' ? undefined : filterConcept,
  });

  const fixtures = useQuery(api.resolverRules.listFixtures, {
    activeOnly: false,
  });

  // Mutations
  const activateRule = useMutation(api.resolverRules.activateRule);
  const deactivateRule = useMutation(api.resolverRules.deactivateRule);
  const seedRules = useMutation(api.seedResolverRules.seedDefaultResolverRules);

  // Filter rules by search
  const filteredRules = (rules || []).filter((rule) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      rule.name.toLowerCase().includes(query) ||
      rule.rule_id.toLowerCase().includes(query) ||
      rule.description?.toLowerCase().includes(query)
    );
  });

  const selectedRule = selectedRuleId
    ? filteredRules.find((r) => r.rule_id === selectedRuleId)
    : null;

  const handleSeedRules = async () => {
    try {
      const result = await seedRules({ force: false });
      alert(`Seeded ${result.rulesCreated} rules, ${result.fixturesCreated} fixtures`);
    } catch (error) {
      alert(`Error seeding: ${error}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="flex gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg w-fit">
        {(['rules', 'dry-run', 'fixtures'] as TabType[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm rounded-md transition-colors ${
              activeTab === tab
                ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            {tab === 'rules' && 'Resolver Rules'}
            {tab === 'dry-run' && 'Dry Run'}
            {tab === 'fixtures' && 'Test Fixtures'}
          </button>
        ))}
      </div>

      {activeTab === 'rules' && (
        <div className="grid grid-cols-3 gap-6">
          {/* Rules List */}
          <div className="col-span-1 space-y-4">
            {/* Search and Filters */}
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Search rules..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-900"
              />
              <div className="flex gap-2">
                <select
                  value={filterDomain}
                  onChange={(e) => setFilterDomain(e.target.value)}
                  className="flex-1 px-2 py-1.5 text-xs border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-900"
                >
                  <option value="all">All Domains</option>
                  <option value="fashion">Fashion</option>
                  <option value="construction">Construction</option>
                  <option value="mro">MRO</option>
                </select>
                <select
                  value={filterConcept}
                  onChange={(e) => setFilterConcept(e.target.value)}
                  className="flex-1 px-2 py-1.5 text-xs border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-900"
                >
                  <option value="all">All Concepts</option>
                  <option value="workflow">Workflow</option>
                  <option value="playbook">Playbook</option>
                  <option value="task">Task</option>
                </select>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              <button
                onClick={handleSeedRules}
                className="px-3 py-1.5 text-xs bg-purple-600 text-white rounded hover:bg-purple-700"
              >
                Seed Default Rules
              </button>
            </div>

            {/* Rules List */}
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {filteredRules.length === 0 ? (
                <div className="p-4 text-sm text-zinc-500 text-center">
                  No rules found. Click &quot;Seed Default Rules&quot; to add defaults.
                </div>
              ) : (
                filteredRules.map((rule) => (
                  <RuleListItem
                    key={rule._id}
                    rule={rule as unknown as ResolverRule}
                    isSelected={rule.rule_id === selectedRuleId}
                    onClick={() => setSelectedRuleId(rule.rule_id)}
                    onToggleActive={async () => {
                      if (rule.is_active) {
                        await deactivateRule({ rule_id: rule.rule_id });
                      } else {
                        await activateRule({ rule_id: rule.rule_id });
                      }
                    }}
                  />
                ))
              )}
            </div>
          </div>

          {/* Rule Detail */}
          <div className="col-span-2">
            {selectedRule ? (
              <RuleDetail rule={selectedRule as unknown as ResolverRule} />
            ) : (
              <div className="h-full flex items-center justify-center text-zinc-500">
                <div className="text-center">
                  <p className="text-lg">Select a rule to view details</p>
                  <p className="text-sm mt-1">
                    Or seed default rules to get started
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'dry-run' && <DryRunPanel fixtures={fixtures || []} />}

      {activeTab === 'fixtures' && <FixturesPanel fixtures={fixtures || []} />}
    </div>
  );
}

// Rule List Item Component
function RuleListItem({
  rule,
  isSelected,
  onClick,
  onToggleActive,
}: {
  rule: ResolverRule;
  isSelected: boolean;
  onClick: () => void;
  onToggleActive: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`p-3 rounded-lg border cursor-pointer transition-colors ${
        isSelected
          ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20'
          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-purple-300'
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm text-zinc-900 dark:text-zinc-100 truncate">
              {rule.name}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-500 rounded">
              v{rule.version}
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5 truncate">{rule.rule_id}</p>
          <div className="flex flex-wrap gap-1 mt-2">
            {rule.applies_to_concepts.slice(0, 2).map((concept) => (
              <span
                key={concept}
                className="text-[10px] px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded"
              >
                {concept}
              </span>
            ))}
            {rule.patterns.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-500 rounded">
                {rule.patterns.length} patterns
              </span>
            )}
          </div>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleActive();
          }}
          className={`ml-2 w-10 h-5 rounded-full transition-colors ${
            rule.is_active ? 'bg-green-500' : 'bg-zinc-300 dark:bg-zinc-600'
          }`}
        >
          <div
            className={`w-4 h-4 bg-white rounded-full shadow transition-transform ${
              rule.is_active ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>
    </div>
  );
}

// Rule Detail Component
function RuleDetail({ rule }: { rule: ResolverRule }) {
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(['overview', 'patterns'])
  );

  const toggleSection = (section: string) => {
    const newSet = new Set(expandedSections);
    if (newSet.has(section)) {
      newSet.delete(section);
    } else {
      newSet.add(section);
    }
    setExpandedSections(newSet);
  };

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {rule.name}
            </h3>
            <p className="text-sm text-zinc-500 font-mono">{rule.rule_id}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs px-2 py-1 bg-zinc-200 dark:bg-zinc-700 rounded">
              Priority: {rule.priority}
            </span>
            <span
              className={`text-xs px-2 py-1 rounded ${
                rule.is_active
                  ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                  : 'bg-zinc-100 dark:bg-zinc-700 text-zinc-500'
              }`}
            >
              {rule.is_active ? 'Active' : 'Inactive'}
            </span>
          </div>
        </div>
        {rule.description && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2">
            {rule.description}
          </p>
        )}
      </div>

      {/* Sections */}
      <div className="divide-y divide-zinc-200 dark:divide-zinc-700">
        {/* Overview */}
        <CollapsibleSection
          title="Overview"
          isOpen={expandedSections.has('overview')}
          onToggle={() => toggleSection('overview')}
        >
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-zinc-500 uppercase">
                Applies to Concepts
              </label>
              <div className="flex flex-wrap gap-1 mt-1">
                {rule.applies_to_concepts.map((c) => (
                  <span
                    key={c}
                    className="text-xs px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-zinc-500 uppercase">
                Applies to Slots
              </label>
              <div className="flex flex-wrap gap-1 mt-1">
                {rule.applies_to_slots.map((s) => (
                  <span
                    key={s}
                    className="text-xs px-2 py-1 bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 rounded font-mono"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-zinc-500 uppercase">
                Required Slots
              </label>
              <div className="flex flex-wrap gap-1 mt-1">
                {rule.required_slots.map((s) => (
                  <span
                    key={s}
                    className="text-xs px-2 py-1 bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 rounded font-mono"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-zinc-500 uppercase">Domain</label>
              <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-1">
                {rule.domain || 'All domains'}
              </p>
            </div>
          </div>
        </CollapsibleSection>

        {/* Patterns */}
        <CollapsibleSection
          title="Patterns"
          badge={`${rule.patterns.length} patterns`}
          isOpen={expandedSections.has('patterns')}
          onToggle={() => toggleSection('patterns')}
        >
          <div className="space-y-2">
            {rule.patterns.map((pattern, i) => (
              <div
                key={i}
                className="p-2 bg-zinc-50 dark:bg-zinc-800 rounded border border-zinc-200 dark:border-zinc-700"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded ${
                      pattern.type === 'phrase'
                        ? 'bg-green-100 dark:bg-green-900/30 text-green-700'
                        : pattern.type === 'regex'
                        ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700'
                        : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700'
                    }`}
                  >
                    {pattern.type}
                  </span>
                  <code className="text-sm text-zinc-700 dark:text-zinc-300">
                    {pattern.value}
                  </code>
                  <span className="text-xs text-zinc-500 ml-auto">
                    weight: {pattern.weight}
                  </span>
                </div>
                {pattern.examples && pattern.examples.length > 0 && (
                  <div className="mt-1 text-xs text-zinc-500">
                    Examples: {pattern.examples.join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </CollapsibleSection>

        {/* Retrieval Plan */}
        <CollapsibleSection
          title="Retrieval Plan"
          badge={`${rule.retrieval_plan.length} steps`}
          isOpen={expandedSections.has('retrieval')}
          onToggle={() => toggleSection('retrieval')}
        >
          <div className="space-y-2">
            {rule.retrieval_plan
              .sort((a, b) => a.order - b.order)
              .map((step, i) => (
                <div
                  key={i}
                  className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded border border-zinc-200 dark:border-zinc-700"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 flex items-center justify-center text-xs bg-purple-100 dark:bg-purple-900/30 text-purple-700 rounded-full">
                      {step.order}
                    </span>
                    <code className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      {step.tool_name}
                    </code>
                    <span className="text-xs text-zinc-500 ml-auto">
                      max: {step.max_results}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 mt-1">{step.purpose}</p>
                  {step.condition && (
                    <p className="text-xs text-yellow-600 mt-1">
                      Condition: {step.condition}
                    </p>
                  )}
                  <pre className="mt-2 p-2 text-xs bg-zinc-100 dark:bg-zinc-900 rounded overflow-x-auto">
                    {JSON.stringify(step.args_template, null, 2)}
                  </pre>
                </div>
              ))}
          </div>
        </CollapsibleSection>

        {/* Ranking */}
        <CollapsibleSection
          title="Ranking Configuration"
          isOpen={expandedSections.has('ranking')}
          onToggle={() => toggleSection('ranking')}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <span className="text-xs text-zinc-500 uppercase">Method:</span>
              <span className="text-sm px-2 py-1 bg-zinc-100 dark:bg-zinc-800 rounded">
                {rule.ranking.method}
              </span>
            </div>
            <div>
              <label className="text-xs text-zinc-500 uppercase mb-2 block">
                Weights
              </label>
              <div className="space-y-2">
                {Object.entries(rule.ranking.weights).map(([key, value]) => (
                  <div key={key} className="flex items-center gap-2">
                    <span className="text-xs w-24 text-zinc-600 dark:text-zinc-400">
                      {key}
                    </span>
                    <div className="flex-1 h-2 bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-purple-500"
                        style={{ width: `${value * 100}%` }}
                      />
                    </div>
                    <span className="text-xs w-10 text-right">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CollapsibleSection>

        {/* Thresholds */}
        <CollapsibleSection
          title="Thresholds"
          isOpen={expandedSections.has('thresholds')}
          onToggle={() => toggleSection('thresholds')}
        >
          <div className="grid grid-cols-2 gap-4">
            <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded">
              <label className="text-xs text-green-700 dark:text-green-300 uppercase">
                Auto-resolve if ≥
              </label>
              <p className="text-2xl font-bold text-green-600 dark:text-green-400">
                {(rule.thresholds.auto_resolve_min_confidence * 100).toFixed(0)}%
              </p>
            </div>
            <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded">
              <label className="text-xs text-yellow-700 dark:text-yellow-300 uppercase">
                Ask if ≥
              </label>
              <p className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">
                {(rule.thresholds.ask_min_confidence * 100).toFixed(0)}%
              </p>
            </div>
          </div>
        </CollapsibleSection>

        {/* Disambiguation */}
        <CollapsibleSection
          title="Disambiguation"
          isOpen={expandedSections.has('disambiguation')}
          onToggle={() => toggleSection('disambiguation')}
        >
          <div className="space-y-3">
            <div className="flex items-center gap-4">
              <span className="text-xs text-zinc-500">Ask if ambiguous:</span>
              <span
                className={`text-xs px-2 py-1 rounded ${
                  rule.disambiguation.ask_if_ambiguous
                    ? 'bg-green-100 text-green-700'
                    : 'bg-zinc-100 text-zinc-500'
                }`}
              >
                {rule.disambiguation.ask_if_ambiguous ? 'Yes' : 'No'}
              </span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-xs text-zinc-500">Max candidates:</span>
              <span className="text-sm">{rule.disambiguation.max_candidates}</span>
            </div>
            <div>
              <label className="text-xs text-zinc-500 uppercase">
                Question Template
              </label>
              <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-1 p-2 bg-zinc-50 dark:bg-zinc-800 rounded">
                {rule.disambiguation.question_template}
              </p>
            </div>
          </div>
        </CollapsibleSection>

        {/* Examples */}
        {rule.examples.length > 0 && (
          <CollapsibleSection
            title="Examples"
            badge={`${rule.examples.length} examples`}
            isOpen={expandedSections.has('examples')}
            onToggle={() => toggleSection('examples')}
          >
            <div className="space-y-3">
              {rule.examples.map((example, i) => (
                <div
                  key={i}
                  className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded border border-zinc-200 dark:border-zinc-700"
                >
                  <p className="text-sm text-zinc-700 dark:text-zinc-300">
                    &quot;{example.input_text}&quot;
                  </p>
                  {example.expected_resolution && (
                    <div className="mt-2 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          example.expected_resolution.status === 'resolved'
                            ? 'bg-green-100 text-green-700'
                            : example.expected_resolution.status === 'ambiguous'
                            ? 'bg-yellow-100 text-yellow-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {example.expected_resolution.status}
                      </span>
                      {example.expected_resolution.resolved_id && (
                        <span className="ml-2 text-zinc-500">
                          → {example.expected_resolution.resolved_id}
                        </span>
                      )}
                    </div>
                  )}
                  {example.notes && (
                    <p className="mt-2 text-xs text-zinc-500">{example.notes}</p>
                  )}
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}
      </div>
    </div>
  );
}

// Collapsible Section Component
function CollapsibleSection({
  title,
  badge,
  isOpen,
  onToggle,
  children,
}: {
  title: string;
  badge?: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <button
        onClick={onToggle}
        className="w-full px-4 py-3 flex items-center justify-between hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
      >
        <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {title}
        </span>
        <div className="flex items-center gap-2">
          {badge && <span className="text-xs text-zinc-500">{badge}</span>}
          <span className="text-zinc-400">{isOpen ? '−' : '+'}</span>
        </div>
      </button>
      {isOpen && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

// Dry Run Panel
function DryRunPanel({ fixtures }: { fixtures: Array<{ fixture_id: string; name: string; domain?: string }> }) {
  const [inputText, setInputText] = useState('Start the workflow we always use for photo shoots');
  const [domain, setDomain] = useState('fashion');
  const [selectedFixture, setSelectedFixture] = useState<string>('fixture_fashion_demo');
  const [result, setResult] = useState<unknown>(null);
  const [isRunning, setIsRunning] = useState(false);

  const rules = useQuery(api.resolverRules.listRules, { activeOnly: true });
  const fixture = useQuery(api.resolverRules.getFixture, { fixture_id: selectedFixture });

  const handleDryRun = async () => {
    setIsRunning(true);
    try {
      // Import resolver engine dynamically
      const { resolveReferences, createMockToolExecutor } = await import('@/lib/resolver');

      const mockDraft = {
        contractType: 'workflow_intent',
        confidence: 0.8,
        slotValues: {
          workflow_ref: { reference_text: inputText, needs_resolution: true },
        },
        entities: [
          { type: 'workflow', reference_text: inputText, needs_resolution: true },
        ],
        conceptClassification: { chosenConcept: 'workflow', rationale: 'test', confidence: 0.9 },
        openQuestions: [],
        assumptions: [],
      };

      // Map Convex rules to resolver input format
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const typedRules = (rules || []).map((rule) => ({
        ...rule,
        rule_id: rule._id,
      })) as any;

      const output = await resolveReferences(
        {
          contractDrafts: [mockDraft],
          context: {
            domain,
            user_id: 'user_test',
            team_id: 'team_test',
          },
          rules: typedRules,
          fixtures: fixture || undefined,
        },
        createMockToolExecutor(fixture || undefined)
      );

      setResult(output);
    } catch (error) {
      setResult({ error: String(error) });
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="grid grid-cols-2 gap-6">
      {/* Input Panel */}
      <div className="space-y-4">
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 p-4">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
            Test Input
          </h3>
          <div className="space-y-4">
            <div>
              <label className="text-xs text-zinc-500 uppercase block mb-1">
                Input Text
              </label>
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="w-full h-24 px-3 py-2 text-sm border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-900 resize-none"
                placeholder="Enter text with entity references..."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-500 uppercase block mb-1">
                  Domain
                </label>
                <select
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-900"
                >
                  <option value="fashion">Fashion</option>
                  <option value="construction">Construction</option>
                  <option value="mro">MRO</option>
                  <option value="multi">Multi</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-zinc-500 uppercase block mb-1">
                  Fixture
                </label>
                <select
                  value={selectedFixture}
                  onChange={(e) => setSelectedFixture(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-900"
                >
                  {fixtures.map((f) => (
                    <option key={f.fixture_id} value={f.fixture_id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              onClick={handleDryRun}
              disabled={isRunning || !rules}
              className="w-full px-4 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50"
            >
              {isRunning ? 'Running...' : 'Run Resolver'}
            </button>
          </div>
        </div>

        {/* Quick Examples */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 p-4">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
            Quick Examples
          </h3>
          <div className="space-y-2">
            {[
              'Start the workflow we always use',
              'Run the same playbook as last time',
              'Update the status for SAMPLE-2024-001',
              'Assign this to Sarah',
              'Change step 3 in the photo shoot workflow',
            ].map((example) => (
              <button
                key={example}
                onClick={() => setInputText(example)}
                className="w-full text-left px-3 py-2 text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded"
              >
                &quot;{example}&quot;
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Result Panel */}
      <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 p-4">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
          Resolution Result
        </h3>
        {result ? (
          <DryRunResult result={result} />
        ) : (
          <div className="h-64 flex items-center justify-center text-zinc-500 text-sm">
            Run the resolver to see results
          </div>
        )}
      </div>
    </div>
  );
}

// Dry Run Result Display
function DryRunResult({ result }: { result: unknown }) {
  const output = result as {
    resolved_refs?: Array<{
      slot_name: string;
      status: string;
      resolved_id?: string;
      confidence: number;
      candidates?: Array<{ id: string; name: string; score: number; why: string }>;
      tool_calls_made: Array<{ tool_name: string; result_count?: number }>;
      rule_used?: string;
      blocking_question?: { question: string };
    }>;
    rules_matched?: string[];
    total_tool_calls?: number;
    total_duration_ms?: number;
    all_resolved?: boolean;
    error?: string;
  };

  if (output.error) {
    return (
      <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded">
        <p className="text-sm text-red-700 dark:text-red-300">{output.error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded text-center">
          <p className="text-xs text-zinc-500 uppercase">Status</p>
          <p
            className={`text-lg font-bold ${
              output.all_resolved
                ? 'text-green-600'
                : 'text-yellow-600'
            }`}
          >
            {output.all_resolved ? 'Resolved' : 'Needs Input'}
          </p>
        </div>
        <div className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded text-center">
          <p className="text-xs text-zinc-500 uppercase">Tool Calls</p>
          <p className="text-lg font-bold text-zinc-700 dark:text-zinc-300">
            {output.total_tool_calls}
          </p>
        </div>
        <div className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded text-center">
          <p className="text-xs text-zinc-500 uppercase">Duration</p>
          <p className="text-lg font-bold text-zinc-700 dark:text-zinc-300">
            {output.total_duration_ms}ms
          </p>
        </div>
      </div>

      {/* Rules Matched */}
      {output.rules_matched && output.rules_matched.length > 0 && (
        <div>
          <p className="text-xs text-zinc-500 uppercase mb-2">Rules Matched</p>
          <div className="flex flex-wrap gap-2">
            {output.rules_matched.map((rule) => (
              <span
                key={rule}
                className="text-xs px-2 py-1 bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 rounded"
              >
                {rule}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Resolved Refs */}
      {output.resolved_refs && output.resolved_refs.length > 0 && (
        <div>
          <p className="text-xs text-zinc-500 uppercase mb-2">Resolved References</p>
          <div className="space-y-2">
            {output.resolved_refs.map((ref, i) => (
              <div
                key={i}
                className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded border border-zinc-200 dark:border-zinc-700"
              >
                <div className="flex items-center justify-between">
                  <code className="text-sm text-zinc-700 dark:text-zinc-300">
                    {ref.slot_name}
                  </code>
                  <span
                    className={`text-xs px-2 py-0.5 rounded ${
                      ref.status === 'resolved'
                        ? 'bg-green-100 text-green-700'
                        : ref.status === 'ambiguous'
                        ? 'bg-yellow-100 text-yellow-700'
                        : ref.status === 'missing'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {ref.status}
                  </span>
                </div>

                {ref.resolved_id && (
                  <p className="text-sm text-green-600 mt-1">
                    → {ref.resolved_id}
                  </p>
                )}

                {ref.confidence > 0 && (
                  <p className="text-xs text-zinc-500 mt-1">
                    Confidence: {(ref.confidence * 100).toFixed(0)}%
                  </p>
                )}

                {ref.candidates && ref.candidates.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs text-zinc-500 mb-1">Candidates:</p>
                    <div className="space-y-1">
                      {ref.candidates.slice(0, 3).map((c) => (
                        <div
                          key={c.id}
                          className="text-xs flex items-center justify-between"
                        >
                          <span className="text-zinc-700 dark:text-zinc-300">
                            {c.name}
                          </span>
                          <span className="text-zinc-500">
                            {(c.score * 100).toFixed(0)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {ref.blocking_question && (
                  <div className="mt-2 p-2 bg-yellow-50 dark:bg-yellow-900/20 rounded">
                    <p className="text-xs text-yellow-700 dark:text-yellow-300">
                      {ref.blocking_question.question}
                    </p>
                  </div>
                )}

                {ref.tool_calls_made.length > 0 && (
                  <div className="mt-2 text-xs text-zinc-500">
                    Tools: {ref.tool_calls_made.map((t) => t.tool_name).join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Fixtures Panel
function FixturesPanel({ fixtures }: { fixtures: Array<{ _id: string; fixture_id: string; name: string; description?: string; domain?: string; workflows?: unknown[]; playbooks?: unknown[]; users?: unknown[]; items?: unknown[] }> }) {
  const [selectedFixtureId, setSelectedFixtureId] = useState<string | null>(null);
  const selectedFixture = selectedFixtureId
    ? fixtures.find((f) => f.fixture_id === selectedFixtureId)
    : null;

  return (
    <div className="grid grid-cols-3 gap-6">
      {/* Fixture List */}
      <div className="space-y-2">
        {fixtures.length === 0 ? (
          <div className="p-4 text-sm text-zinc-500 text-center">
            No fixtures found. Seed default rules to add test fixtures.
          </div>
        ) : (
          fixtures.map((fixture) => (
            <div
              key={fixture._id}
              onClick={() => setSelectedFixtureId(fixture.fixture_id)}
              className={`p-3 rounded-lg border cursor-pointer ${
                fixture.fixture_id === selectedFixtureId
                  ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-purple-300'
              }`}
            >
              <p className="font-medium text-sm text-zinc-900 dark:text-zinc-100">
                {fixture.name}
              </p>
              <p className="text-xs text-zinc-500">{fixture.fixture_id}</p>
              {fixture.domain && (
                <span className="text-xs px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 rounded mt-1 inline-block">
                  {fixture.domain}
                </span>
              )}
            </div>
          ))
        )}
      </div>

      {/* Fixture Detail */}
      <div className="col-span-2">
        {selectedFixture ? (
          <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 p-4">
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
              {selectedFixture.name}
            </h3>
            {selectedFixture.description && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-4">
                {selectedFixture.description}
              </p>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded">
                <p className="text-xs text-zinc-500 uppercase mb-2">Workflows</p>
                <p className="text-2xl font-bold text-zinc-700 dark:text-zinc-300">
                  {(selectedFixture.workflows || []).length}
                </p>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded">
                <p className="text-xs text-zinc-500 uppercase mb-2">Playbooks</p>
                <p className="text-2xl font-bold text-zinc-700 dark:text-zinc-300">
                  {(selectedFixture.playbooks || []).length}
                </p>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded">
                <p className="text-xs text-zinc-500 uppercase mb-2">Users</p>
                <p className="text-2xl font-bold text-zinc-700 dark:text-zinc-300">
                  {(selectedFixture.users || []).length}
                </p>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded">
                <p className="text-xs text-zinc-500 uppercase mb-2">Items</p>
                <p className="text-2xl font-bold text-zinc-700 dark:text-zinc-300">
                  {(selectedFixture.items || []).length}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <pre className="p-4 bg-zinc-50 dark:bg-zinc-800 rounded text-xs overflow-auto max-h-96">
                {JSON.stringify(selectedFixture, null, 2)}
              </pre>
            </div>
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-zinc-500">
            Select a fixture to view details
          </div>
        )}
      </div>
    </div>
  );
}
