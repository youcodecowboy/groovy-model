'use client';

import { useState } from 'react';
import type { InjectionPlanV1 } from '@/lib/context/injection-plan';

interface InjectionPlanViewerProps {
  injectionPlan: InjectionPlanV1;
  compact?: boolean;
}

export function InjectionPlanViewer({ injectionPlan, compact = false }: InjectionPlanViewerProps) {
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['packs']));
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  const toggleSection = (section: string) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(section)) {
      newExpanded.delete(section);
    } else {
      newExpanded.add(section);
    }
    setExpandedSections(newExpanded);
  };

  const copyToClipboard = async (text: string, section: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedSection(section);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const plan = injectionPlan;

  if (compact) {
    return (
      <div className="p-3 bg-zinc-50 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Injection Plan v{plan.version}
          </span>
          <span className="text-xs text-zinc-500">
            {plan.assemblyStats.tokenEstimateTotal} tokens
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="blue">
            {plan.routingInfo.domain}
          </Badge>
          <Badge variant="green">
            {plan.selectedContracts.length} contracts
          </Badge>
          {plan.includedPacks.toolsetBundle && (
            <Badge variant="purple">
              {plan.includedPacks.toolsetBundle.toolNames.length} tools
            </Badge>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
      {/* Header */}
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Injection Plan
          </h3>
          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-500">
              v{plan.version}
            </span>
            <span className="px-2 py-0.5 text-xs font-mono bg-zinc-100 dark:bg-zinc-800 rounded">
              {plan.assemblyStats.tokenEstimateTotal} tokens
            </span>
          </div>
        </div>
        <p className="text-xs text-zinc-500 mt-1">
          Run: {plan.runId} | Created: {new Date(plan.createdAt).toLocaleTimeString()}
        </p>
      </div>

      {/* Routing Section */}
      <CollapsibleSection
        title="Routing"
        isOpen={expandedSections.has('routing')}
        onToggle={() => toggleSection('routing')}
        badge={`${(plan.routingInfo.confidence * 100).toFixed(0)}% confidence`}
      >
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-500">Domain:</span>
            <Badge variant="blue">{plan.routingInfo.domain}</Badge>
            {plan.routingInfo.ambiguous && (
              <Badge variant="yellow">Ambiguous</Badge>
            )}
            {plan.routingInfo.llmFallbackUsed && (
              <Badge variant="orange">LLM Fallback</Badge>
            )}
          </div>
          <div className="mt-2">
            <span className="text-xs text-zinc-500">Candidates:</span>
            <div className="mt-1 space-y-1">
              {plan.routingInfo.routerCandidates.slice(0, 5).map((c, i) => (
                <div key={i} className="flex items-center justify-between text-xs">
                  <code className="text-zinc-700 dark:text-zinc-300">{c.contractKey}</code>
                  <span className="text-zinc-500">{(c.score * 100).toFixed(0)}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </CollapsibleSection>

      {/* Included Packs Section */}
      <CollapsibleSection
        title="Included Packs"
        isOpen={expandedSections.has('packs')}
        onToggle={() => toggleSection('packs')}
        badge={`${countIncludedPacks(plan)} packs`}
      >
        <div className="space-y-2">
          <PackRow
            name="Groovy Concepts Core"
            included={plan.includedPacks.groovyConceptsCore.included}
            version={plan.includedPacks.groovyConceptsCore.version}
            tokens={plan.includedPacks.groovyConceptsCore.tokenEstimate}
          />
          {plan.includedPacks.extendedConceptPacks.map((pack) => (
            <PackRow
              key={pack.packId}
              name={formatPackName(pack.packId)}
              included={pack.included}
              version={pack.version}
              tokens={pack.tokenEstimate}
            />
          ))}
          <PackRow
            name="Tool Semantics"
            included={plan.includedPacks.toolSemanticsPack.included}
            version={plan.includedPacks.toolSemanticsPack.version}
            tokens={plan.includedPacks.toolSemanticsPack.tokenEstimate}
          />
          {plan.includedPacks.domainPack && (
            <PackRow
              name={`Domain: ${plan.includedPacks.domainPack.domain}`}
              included={plan.includedPacks.domainPack.included}
              version={plan.includedPacks.domainPack.version}
              tokens={plan.includedPacks.domainPack.tokenEstimate}
            />
          )}
          {plan.includedPacks.toolsetBundle && (
            <PackRow
              name={`Toolset: ${plan.includedPacks.toolsetBundle.toolsetName}`}
              included={true}
              version=""
              tokens={plan.includedPacks.toolsetBundle.tokenEstimate}
              extra={`${plan.includedPacks.toolsetBundle.toolNames.length} tools`}
            />
          )}
        </div>
      </CollapsibleSection>

      {/* Selected Contracts Section */}
      <CollapsibleSection
        title="Selected Contracts"
        isOpen={expandedSections.has('contracts')}
        onToggle={() => toggleSection('contracts')}
        badge={`${plan.selectedContracts.length} contracts`}
      >
        <div className="space-y-2">
          {plan.selectedContracts.map((contract, i) => (
            <div
              key={contract.contractId}
              className="p-2 bg-zinc-50 dark:bg-zinc-800 rounded text-xs"
            >
              <div className="flex items-center justify-between">
                <code className="font-medium text-zinc-700 dark:text-zinc-300">
                  {contract.contractId}
                </code>
                <span className="text-zinc-500">v{contract.version}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <ReasonBadge reason={contract.reason} />
                {contract.evidence && (
                  <span className="text-zinc-500 truncate" title={contract.evidence}>
                    {contract.evidence.slice(0, 50)}...
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </CollapsibleSection>

      {/* Token Estimates Section */}
      <CollapsibleSection
        title="Token Estimates"
        isOpen={expandedSections.has('tokens')}
        onToggle={() => toggleSection('tokens')}
        badge={`${plan.assemblyStats.tokenEstimateTotal} total`}
      >
        <div className="space-y-2">
          <TokenRow label="Groovy Concepts Core" tokens={plan.assemblyStats.perSectionEstimates.groovyConceptsCore} />
          <TokenRow label="Extended Concepts" tokens={plan.assemblyStats.perSectionEstimates.extendedConceptPacks} />
          <TokenRow label="Tool Semantics" tokens={plan.assemblyStats.perSectionEstimates.toolSemanticsPack} />
          <TokenRow label="Domain Pack" tokens={plan.assemblyStats.perSectionEstimates.domainPack} />
          <TokenRow label="Operation Contracts" tokens={plan.assemblyStats.perSectionEstimates.operationContracts} />
          <TokenRow label="Toolset Bundle" tokens={plan.assemblyStats.perSectionEstimates.toolsetBundle} />
          <TokenRow label="System Rules" tokens={plan.assemblyStats.perSectionEstimates.systemRules} />
          <div className="pt-2 border-t border-zinc-200 dark:border-zinc-700">
            <TokenRow label="Total" tokens={plan.assemblyStats.tokenEstimateTotal} bold />
          </div>
          <div className="pt-2 text-xs text-zinc-500">
            Interpreter: {plan.contextBlocks.interpreterTokenEstimate} tokens |
            Planner: {plan.contextBlocks.plannerTokenEstimate} tokens |
            Assembly: {plan.assemblyStats.assemblyDurationMs}ms
          </div>
        </div>
      </CollapsibleSection>

      {/* Context Blocks Section */}
      <CollapsibleSection
        title="Context Blocks"
        isOpen={expandedSections.has('context')}
        onToggle={() => toggleSection('context')}
      >
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Interpreter Context ({plan.contextBlocks.interpreterTokenEstimate} tokens)
              </span>
              <button
                onClick={() => copyToClipboard(plan.contextBlocks.interpreterContextText, 'interpreter')}
                className={`px-2 py-0.5 text-xs rounded ${
                  copiedSection === 'interpreter'
                    ? 'bg-green-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                {copiedSection === 'interpreter' ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <pre className="p-2 bg-zinc-50 dark:bg-zinc-800 rounded text-[10px] font-mono overflow-x-auto max-h-32 overflow-y-auto">
              {plan.contextBlocks.interpreterContextText.slice(0, 500)}...
            </pre>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Planner Context ({plan.contextBlocks.plannerTokenEstimate} tokens)
              </span>
              <button
                onClick={() => copyToClipboard(plan.contextBlocks.plannerContextText, 'planner')}
                className={`px-2 py-0.5 text-xs rounded ${
                  copiedSection === 'planner'
                    ? 'bg-green-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                {copiedSection === 'planner' ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <pre className="p-2 bg-zinc-50 dark:bg-zinc-800 rounded text-[10px] font-mono overflow-x-auto max-h-32 overflow-y-auto">
              {plan.contextBlocks.plannerContextText.slice(0, 500)}...
            </pre>
          </div>
        </div>
      </CollapsibleSection>

      {/* Selection Trace Section */}
      <CollapsibleSection
        title="Selection Trace"
        isOpen={expandedSections.has('trace')}
        onToggle={() => toggleSection('trace')}
        badge={`${plan.debug.selectionTrace.length} entries`}
      >
        <div className="space-y-1 max-h-48 overflow-y-auto">
          {plan.debug.selectionTrace.map((entry, i) => (
            <div
              key={i}
              className="flex items-center gap-2 text-xs py-1 border-b border-zinc-100 dark:border-zinc-800 last:border-0"
            >
              <span className="text-zinc-400 w-5">{entry.order}.</span>
              <code className="text-zinc-700 dark:text-zinc-300">{entry.item}</code>
              <ReasonBadge reason={entry.reason} small />
            </div>
          ))}
        </div>
      </CollapsibleSection>
    </div>
  );
}

// Helper Components

function CollapsibleSection({
  title,
  isOpen,
  onToggle,
  badge,
  children,
}: {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-zinc-200 dark:border-zinc-800 last:border-0">
      <button
        onClick={onToggle}
        className="w-full px-4 py-2 flex items-center justify-between hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
      >
        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{title}</span>
        <div className="flex items-center gap-2">
          {badge && (
            <span className="text-[10px] text-zinc-500">{badge}</span>
          )}
          <span className="text-zinc-400">{isOpen ? '−' : '+'}</span>
        </div>
      </button>
      {isOpen && <div className="px-4 pb-3">{children}</div>}
    </div>
  );
}

function Badge({
  children,
  variant = 'gray',
}: {
  children: React.ReactNode;
  variant?: 'gray' | 'blue' | 'green' | 'yellow' | 'orange' | 'purple' | 'red';
}) {
  const colors = {
    gray: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300',
    blue: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300',
    green: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300',
    yellow: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300',
    orange: 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300',
    purple: 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300',
    red: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300',
  };

  return (
    <span className={`px-2 py-0.5 text-xs rounded ${colors[variant]}`}>
      {children}
    </span>
  );
}

function PackRow({
  name,
  included,
  version,
  tokens,
  extra,
}: {
  name: string;
  included: boolean;
  version: string;
  tokens?: number;
  extra?: string;
}) {
  return (
    <div className="flex items-center justify-between text-xs">
      <div className="flex items-center gap-2">
        <span className={included ? 'text-green-600' : 'text-zinc-400'}>
          {included ? '✓' : '○'}
        </span>
        <span className={included ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-400'}>
          {name}
        </span>
        {extra && <span className="text-zinc-500">({extra})</span>}
      </div>
      <div className="flex items-center gap-2 text-zinc-500">
        {version && <span>v{version}</span>}
        {tokens !== undefined && tokens > 0 && <span>{tokens}t</span>}
      </div>
    </div>
  );
}

function TokenRow({
  label,
  tokens,
  bold,
}: {
  label: string;
  tokens: number;
  bold?: boolean;
}) {
  return (
    <div className={`flex items-center justify-between text-xs ${bold ? 'font-medium' : ''}`}>
      <span className="text-zinc-600 dark:text-zinc-400">{label}</span>
      <span className={`font-mono ${tokens > 0 ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-400'}`}>
        {tokens}
      </span>
    </div>
  );
}

function ReasonBadge({ reason, small }: { reason: string; small?: boolean }) {
  const colors: Record<string, string> = {
    always_included: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400',
    router_candidate: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300',
    interpreter_selected: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300',
    concept_minimum_kit: 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300',
    domain_pack: 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300',
    toolset_bundle: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300',
    fallback_default: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300',
  };

  const labels: Record<string, string> = {
    always_included: 'always',
    router_candidate: 'router',
    interpreter_selected: 'interpreter',
    concept_minimum_kit: 'min-kit',
    domain_pack: 'domain',
    toolset_bundle: 'toolset',
    fallback_default: 'fallback',
  };

  return (
    <span
      className={`px-1.5 py-0.5 rounded ${small ? 'text-[9px]' : 'text-[10px]'} ${colors[reason] || colors.always_included}`}
    >
      {labels[reason] || reason}
    </span>
  );
}

function countIncludedPacks(plan: InjectionPlanV1): number {
  let count = 0;
  if (plan.includedPacks.groovyConceptsCore.included) count++;
  count += plan.includedPacks.extendedConceptPacks.filter((p) => p.included).length;
  if (plan.includedPacks.toolSemanticsPack.included) count++;
  if (plan.includedPacks.domainPack?.included) count++;
  if (plan.includedPacks.toolsetBundle) count++;
  return count;
}

function formatPackName(packId: string): string {
  return packId
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
