'use client';

import { useState, useEffect } from 'react';
import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { OracleTestCase } from '@/lib/judge/oracle';

export type Domain = 'fashion' | 'construction' | 'mro' | 'warehouse' | 'multi';

export interface PipelineOptions {
  modelId?: string;
  stopAt?: 'context' | 'interpret' | 'assess' | 'gaps' | 'prompt' | 'plan' | 'verify';
  skipAssessment?: boolean;
  toolsetId?: string;
}

export interface GeneratedScenario {
  expectedBehavior: string;
  testCategory: string;
  difficulty: string;
  // Oracle test case with expected outputs (optional, only when oracle mode used)
  oracleTestCase?: OracleTestCase;
}

export interface InputPanelProps {
  onSubmit: (input: string, domain: Domain, options: PipelineOptions, generatedScenario?: GeneratedScenario) => void;
  isLoading: boolean;
  disabled?: boolean;
  initialInput?: string;
  initialDomain?: Domain;
  initialToolsetId?: string;
}

const DOMAIN_OPTIONS: { value: Domain; label: string }[] = [
  { value: 'fashion', label: 'Fashion' },
  { value: 'construction', label: 'Construction' },
  { value: 'mro', label: 'MRO' },
  { value: 'warehouse', label: 'Warehouse' },
  { value: 'multi', label: 'Multi-domain' },
];

const EXAMPLE_INPUTS: Record<Domain, string[]> = {
  fashion: [
    'Set up production for the next denim drop',
    'Bin 12 is priority. QC should hold patch defects',
  ],
  construction: [
    'Pour is delayed. Re-sequence inspections.',
    'Create punch list for Zone C inspection',
  ],
  mro: [
    'Create a C-check campaign for tail A6-XYZ',
    'Sign off task 42 and move to next stage',
  ],
  warehouse: [
    'Sync inventory systems across warehouses',
    'Move holiday inventory to overflow warehouse',
  ],
  multi: [
    'Set up cross-domain coordination meeting',
  ],
};

export function InputPanel({
  onSubmit,
  isLoading,
  disabled,
  initialInput,
  initialDomain,
  initialToolsetId,
}: InputPanelProps) {
  const [input, setInput] = useState(initialInput || '');
  const [domain, setDomain] = useState<Domain>(initialDomain || 'fashion');
  const [selectedToolsetId, setSelectedToolsetId] = useState<string | undefined>(initialToolsetId);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedScenario, setGeneratedScenario] = useState<GeneratedScenario | null>(null);

  // Query toolsets
  const toolsets = useQuery(api.tools.listToolsets, {});
  const defaultToolset = useQuery(api.tools.getDefaultToolset, {});

  // Query tools for the selected toolset (for Oracle generation)
  const toolsetWithTools = useQuery(
    api.tools.getToolsetWithTools,
    selectedToolsetId ? { toolset_id: selectedToolsetId } : 'skip'
  );

  // Set default toolset when loaded (only if no initial toolset)
  useEffect(() => {
    if (defaultToolset && !selectedToolsetId && !initialToolsetId) {
      setSelectedToolsetId(defaultToolset.toolset_id);
    }
  }, [defaultToolset, selectedToolsetId, initialToolsetId]);

  // Update state when initial values change (e.g., from URL params)
  useEffect(() => {
    if (initialInput) setInput(initialInput);
  }, [initialInput]);

  useEffect(() => {
    if (initialDomain) setDomain(initialDomain);
  }, [initialDomain]);

  useEffect(() => {
    if (initialToolsetId) setSelectedToolsetId(initialToolsetId);
  }, [initialToolsetId]);

  // Build options with toolset
  const options: PipelineOptions = {
    toolsetId: selectedToolsetId,
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isLoading && !disabled) {
      onSubmit(input.trim(), domain, options, generatedScenario || undefined);
      setGeneratedScenario(null);
    }
  };

  const handleGenerate = async (useOracle = false) => {
    setIsGenerating(true);
    try {
      if (useOracle) {
        // Get tools from the selected toolset for Oracle context
        const tools = toolsetWithTools?.tools?.map(t => ({
          tool_name: t.tool_name,
          description: t.description,
          args_schema_json: t.args_schema_json,
        })) || [];

        // Oracle mode - generates input WITH expected outputs
        const response = await fetch('/api/judge/oracle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'generate',
            options: {
              domain: domain,
              count: 1,
              difficulty: 'mixed',
              tools, // Pass actual tools from the toolset
            },
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to generate oracle test');
        }

        if (data.testCases && data.testCases.length > 0) {
          const testCase = data.testCases[0] as OracleTestCase;
          setInput(testCase.input);
          setDomain(testCase.domain as Domain);
          setGeneratedScenario({
            expectedBehavior: testCase.expected.intentSummary,
            testCategory: testCase.testCategory,
            difficulty: testCase.difficulty,
            oracleTestCase: testCase,
          });
        }
      } else {
        // Basic mode - just generates input
        const response = await fetch('/api/judge/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            domain: domain,
            count: 1,
            difficulty: 'mixed',
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to generate test');
        }

        if (data.testCases && data.testCases.length > 0) {
          const testCase = data.testCases[0];
          setInput(testCase.input);
          setDomain(testCase.domain);
          setGeneratedScenario({
            expectedBehavior: testCase.expectedBehavior,
            testCategory: testCase.testCategory,
            difficulty: testCase.difficulty,
          });
        }
      }
    } catch (err) {
      console.error('Failed to generate test:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    // Clear generated scenario if user modifies the input
    if (generatedScenario) {
      setGeneratedScenario(null);
    }
  };

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">INPUT</h2>
        <div className="flex-1" />
        {/* Toolset Selector */}
        <div className="flex items-center gap-1">
          <svg className="w-3.5 h-3.5 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <select
            value={selectedToolsetId || ''}
            onChange={(e) => setSelectedToolsetId(e.target.value || undefined)}
            className="text-sm bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded px-2 py-1 text-zinc-900 dark:text-zinc-100"
            disabled={isLoading || disabled}
            title="Select toolset for this run"
          >
            {!toolsets?.length && <option value="">Loading...</option>}
            {toolsets?.map((ts) => (
              <option key={ts.toolset_id} value={ts.toolset_id}>
                {ts.name} {ts.is_default ? '(default)' : ''}
              </option>
            ))}
          </select>
        </div>
        {/* Domain Selector */}
        <select
          value={domain}
          onChange={(e) => setDomain(e.target.value as Domain)}
          className="text-sm bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded px-2 py-1 text-zinc-900 dark:text-zinc-100"
          disabled={isLoading || disabled}
        >
          {DOMAIN_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="relative">
          <textarea
            value={input}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="Describe what you want to do..."
            className="w-full h-24 p-3 text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 text-zinc-900 dark:text-zinc-100"
            disabled={isLoading || disabled}
          />
          {generatedScenario && (
            <span className={`absolute top-2 right-2 px-1.5 py-0.5 text-[10px] rounded ${
              generatedScenario.oracleTestCase
                ? 'bg-purple-600 text-white'
                : 'bg-zinc-600 text-white'
            }`}>
              {generatedScenario.oracleTestCase ? '🎯 Oracle Test' : 'AI Generated'}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between mt-3">
          <div className="flex gap-2 items-center">
            {EXAMPLE_INPUTS[domain].slice(0, 2).map((example, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => { setInput(example); setGeneratedScenario(null); }}
                className="text-xs px-2 py-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 truncate max-w-[150px]"
                disabled={isLoading || disabled}
              >
                {example}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleGenerate(false)}
              disabled={isLoading || disabled || isGenerating}
              className="text-xs px-2 py-1 bg-zinc-600 text-white rounded hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
              title="Generate basic test input"
            >
              {isGenerating ? (
                <>
                  <div className="animate-spin h-3 w-3 border border-white border-t-transparent rounded-full" />
                  ...
                </>
              ) : (
                <>
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  Basic
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleGenerate(true)}
              disabled={isLoading || disabled || isGenerating}
              className="text-xs px-2 py-1 bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
              title="Generate oracle test with expected outputs for objective comparison"
            >
              {isGenerating ? (
                <>
                  <div className="animate-spin h-3 w-3 border border-white border-t-transparent rounded-full" />
                  ...
                </>
              ) : (
                <>
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Oracle
                </>
              )}
            </button>
          </div>

          <button
            type="submit"
            disabled={!input.trim() || isLoading || disabled}
            className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? 'Running...' : 'Run Pipeline'}
          </button>
        </div>
      </form>
    </div>
  );
}
