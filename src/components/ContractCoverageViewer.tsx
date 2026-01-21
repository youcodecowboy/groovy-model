'use client';

import { useState } from 'react';

interface ConceptClassification {
  chosenConcept: string;
  rationale: string;
  confidence: number;
  ambiguityNotes?: string;
}

interface MissingSlot {
  slot: string;
  operationContract: string;
  severity: string;
}

interface BlockingQuestion {
  questionId: string;
  question: string;
  forSlot: string;
  fromContract: string;
}

export interface ContractCoverageReport {
  routedContractTypes: string[];
  injectedOperationContracts: string[];
  missingRequiredSlots: MissingSlot[];
  blockingQuestionsProduced: BlockingQuestion[];
  conceptClassification?: ConceptClassification;
  coverageScore: number;
  summary: string;
}

interface ContractCoverageViewerProps {
  report: ContractCoverageReport;
  compact?: boolean;
}

export function ContractCoverageViewer({ report, compact = false }: ContractCoverageViewerProps) {
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(['overview'])
  );

  const toggleSection = (section: string) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(section)) {
      newExpanded.delete(section);
    } else {
      newExpanded.add(section);
    }
    setExpandedSections(newExpanded);
  };

  const coveragePercent = Math.round(report.coverageScore * 100);
  const coverageColor = getCoverageColor(report.coverageScore);

  if (compact) {
    return (
      <div className="p-3 bg-zinc-50 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Contract Coverage
          </span>
          <CoverageScoreBadge score={report.coverageScore} />
        </div>
        <div className="flex flex-wrap gap-2">
          {report.conceptClassification && (
            <ConceptBadge concept={report.conceptClassification.chosenConcept} />
          )}
          {report.missingRequiredSlots.length > 0 && (
            <span className="px-2 py-0.5 text-xs bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 rounded">
              {report.missingRequiredSlots.length} missing slots
            </span>
          )}
          {report.blockingQuestionsProduced.length > 0 && (
            <span className="px-2 py-0.5 text-xs bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300 rounded">
              {report.blockingQuestionsProduced.length} questions
            </span>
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
            Contract Coverage Report
          </h3>
          <CoverageScoreBadge score={report.coverageScore} />
        </div>
        <p className="text-xs text-zinc-500 mt-1">{report.summary}</p>
      </div>

      {/* Overview Section */}
      <CollapsibleSection
        title="Overview"
        isOpen={expandedSections.has('overview')}
        onToggle={() => toggleSection('overview')}
      >
        <div className="space-y-3">
          {/* Concept Classification */}
          {report.conceptClassification && (
            <div className="p-3 bg-zinc-50 dark:bg-zinc-800 rounded">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Concept Classification
                </span>
                <ConceptBadge
                  concept={report.conceptClassification.chosenConcept}
                  confidence={report.conceptClassification.confidence}
                />
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                {report.conceptClassification.rationale}
              </p>
              {report.conceptClassification.ambiguityNotes && (
                <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-1">
                  Note: {report.conceptClassification.ambiguityNotes}
                </p>
              )}
            </div>
          )}

          {/* Coverage Breakdown */}
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              label="Coverage Score"
              value={`${coveragePercent}%`}
              color={coverageColor}
            />
            <StatCard
              label="Contracts Injected"
              value={report.injectedOperationContracts.length.toString()}
            />
            <StatCard
              label="Missing Slots"
              value={report.missingRequiredSlots.length.toString()}
              color={report.missingRequiredSlots.length > 0 ? 'red' : 'green'}
            />
            <StatCard
              label="Questions"
              value={report.blockingQuestionsProduced.length.toString()}
              color={report.blockingQuestionsProduced.length > 0 ? 'yellow' : 'green'}
            />
          </div>
        </div>
      </CollapsibleSection>

      {/* Routed Contract Types */}
      <CollapsibleSection
        title="Routed Contract Types"
        isOpen={expandedSections.has('routed')}
        onToggle={() => toggleSection('routed')}
        badge={`${report.routedContractTypes.length} types`}
      >
        <div className="flex flex-wrap gap-2">
          {report.routedContractTypes.map((type) => (
            <span
              key={type}
              className="px-2 py-1 text-xs bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded font-mono"
            >
              {type}
            </span>
          ))}
        </div>
      </CollapsibleSection>

      {/* Injected Operation Contracts */}
      <CollapsibleSection
        title="Injected Operation Contracts"
        isOpen={expandedSections.has('contracts')}
        onToggle={() => toggleSection('contracts')}
        badge={`${report.injectedOperationContracts.length} contracts`}
      >
        <div className="space-y-1">
          {report.injectedOperationContracts.map((contract) => (
            <div
              key={contract}
              className="flex items-center gap-2 text-xs py-1"
            >
              <span className="text-green-600">✓</span>
              <code className="text-zinc-700 dark:text-zinc-300">{contract}</code>
            </div>
          ))}
        </div>
      </CollapsibleSection>

      {/* Missing Slots */}
      {report.missingRequiredSlots.length > 0 && (
        <CollapsibleSection
          title="Missing Required Slots"
          isOpen={expandedSections.has('missing')}
          onToggle={() => toggleSection('missing')}
          badge={`${report.missingRequiredSlots.length} slots`}
          highlight="red"
        >
          <div className="space-y-2">
            {report.missingRequiredSlots.map((slot, i) => (
              <div
                key={i}
                className="p-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded"
              >
                <div className="flex items-center justify-between">
                  <code className="text-xs font-medium text-red-700 dark:text-red-300">
                    {slot.slot}
                  </code>
                  <SeverityBadge severity={slot.severity} />
                </div>
                <p className="text-[10px] text-red-600 dark:text-red-400 mt-1">
                  From: {slot.operationContract}
                </p>
              </div>
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* Blocking Questions */}
      {report.blockingQuestionsProduced.length > 0 && (
        <CollapsibleSection
          title="Blocking Questions Produced"
          isOpen={expandedSections.has('questions')}
          onToggle={() => toggleSection('questions')}
          badge={`${report.blockingQuestionsProduced.length} questions`}
          highlight="yellow"
        >
          <div className="space-y-2">
            {report.blockingQuestionsProduced.map((q, i) => (
              <div
                key={i}
                className="p-2 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded"
              >
                <p className="text-xs text-yellow-800 dark:text-yellow-200">
                  {q.question}
                </p>
                <div className="mt-1 flex items-center gap-2 text-[10px] text-yellow-600 dark:text-yellow-400">
                  <span>Slot: <code>{q.forSlot}</code></span>
                  <span>|</span>
                  <span>Contract: <code>{q.fromContract}</code></span>
                </div>
              </div>
            ))}
          </div>
        </CollapsibleSection>
      )}
    </div>
  );
}

// Helper Components

function CollapsibleSection({
  title,
  isOpen,
  onToggle,
  badge,
  highlight,
  children,
}: {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  badge?: string;
  highlight?: 'red' | 'yellow' | 'green';
  children: React.ReactNode;
}) {
  const highlightColors = {
    red: 'border-l-2 border-l-red-500',
    yellow: 'border-l-2 border-l-yellow-500',
    green: 'border-l-2 border-l-green-500',
  };

  return (
    <div className={`border-b border-zinc-200 dark:border-zinc-800 last:border-0 ${highlight ? highlightColors[highlight] : ''}`}>
      <button
        onClick={onToggle}
        className="w-full px-4 py-2 flex items-center justify-between hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
      >
        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{title}</span>
        <div className="flex items-center gap-2">
          {badge && <span className="text-[10px] text-zinc-500">{badge}</span>}
          <span className="text-zinc-400">{isOpen ? '−' : '+'}</span>
        </div>
      </button>
      {isOpen && <div className="px-4 pb-3">{children}</div>}
    </div>
  );
}

function CoverageScoreBadge({ score }: { score: number }) {
  const percent = Math.round(score * 100);
  const color = getCoverageColor(score);

  const colorClasses = {
    green: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300',
    yellow: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300',
    red: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300',
  };

  return (
    <span className={`px-2 py-1 text-sm font-medium rounded ${colorClasses[color]}`}>
      {percent}%
    </span>
  );
}

function ConceptBadge({
  concept,
  confidence,
}: {
  concept: string;
  confidence?: number;
}) {
  const colors: Record<string, string> = {
    task: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300',
    workflow: 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300',
    playbook: 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300',
  };

  return (
    <span className={`px-2 py-0.5 text-xs rounded font-medium ${colors[concept] || colors.task}`}>
      {concept.charAt(0).toUpperCase() + concept.slice(1)}
      {confidence !== undefined && (
        <span className="ml-1 opacity-75">({Math.round(confidence * 100)}%)</span>
      )}
    </span>
  );
}

function SeverityBadge({ severity }: { severity: string }) {
  const colors: Record<string, string> = {
    blocking: 'bg-red-200 dark:bg-red-800 text-red-800 dark:text-red-200',
    warning: 'bg-yellow-200 dark:bg-yellow-800 text-yellow-800 dark:text-yellow-200',
    info: 'bg-blue-200 dark:bg-blue-800 text-blue-800 dark:text-blue-200',
  };

  return (
    <span className={`px-1.5 py-0.5 text-[10px] rounded ${colors[severity] || colors.warning}`}>
      {severity}
    </span>
  );
}

function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: 'green' | 'yellow' | 'red';
}) {
  const colorClasses = {
    green: 'text-green-600 dark:text-green-400',
    yellow: 'text-yellow-600 dark:text-yellow-400',
    red: 'text-red-600 dark:text-red-400',
  };

  return (
    <div className="p-2 bg-zinc-50 dark:bg-zinc-800 rounded">
      <p className="text-[10px] text-zinc-500 uppercase">{label}</p>
      <p className={`text-lg font-semibold ${color ? colorClasses[color] : 'text-zinc-700 dark:text-zinc-300'}`}>
        {value}
      </p>
    </div>
  );
}

function getCoverageColor(score: number): 'green' | 'yellow' | 'red' {
  if (score >= 0.8) return 'green';
  if (score >= 0.5) return 'yellow';
  return 'red';
}

// Export for use in run inspector
export function ContractCoverageSummary({ report }: { report: ContractCoverageReport }) {
  return (
    <div className="flex items-center gap-3 text-xs">
      <CoverageScoreBadge score={report.coverageScore} />
      {report.conceptClassification && (
        <ConceptBadge concept={report.conceptClassification.chosenConcept} />
      )}
      <div className="flex items-center gap-2 text-zinc-500">
        <span>{report.injectedOperationContracts.length} contracts</span>
        {report.missingRequiredSlots.length > 0 && (
          <span className="text-red-500">
            {report.missingRequiredSlots.length} missing
          </span>
        )}
        {report.blockingQuestionsProduced.length > 0 && (
          <span className="text-yellow-500">
            {report.blockingQuestionsProduced.length} questions
          </span>
        )}
      </div>
    </div>
  );
}
