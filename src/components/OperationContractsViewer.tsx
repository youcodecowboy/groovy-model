'use client';

import { useState, useMemo } from 'react';
import {
  OPERATION_CONTRACTS,
  CONCEPT_OPERATIONS,
  getOperationContract,
  OPERATION_REGISTRY_VERSION,
  type OperationContract,
} from '@/lib/contracts/v2';

type ConceptFilter = 'all' | 'task' | 'workflow' | 'playbook';

export function OperationContractsViewer() {
  const [selectedConcept, setSelectedConcept] = useState<ConceptFilter>('all');
  const [selectedOperation, setSelectedOperation] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['definition', 'slots']));

  // Filter operations based on concept and search
  const filteredOperations = useMemo(() => {
    let ops = Object.values(OPERATION_CONTRACTS);

    // Filter by concept
    if (selectedConcept !== 'all') {
      ops = ops.filter((op) => op.concept === selectedConcept);
    }

    // Filter by search
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      ops = ops.filter(
        (op) =>
          op.operationId.toLowerCase().includes(query) ||
          op.definition.toLowerCase().includes(query) ||
          op.triggerPatterns.some((p) => p.toLowerCase().includes(query))
      );
    }

    return ops;
  }, [selectedConcept, searchQuery]);

  // Get currently selected contract
  const selectedContract = selectedOperation ? getOperationContract(selectedOperation) : null;

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(section)) {
        next.delete(section);
      } else {
        next.add(section);
      }
      return next;
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="grid grid-cols-4 gap-6">
      {/* Sidebar */}
      <div className="col-span-1 space-y-4">
        {/* Version Info */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Registry Version
            </h3>
            <span className="px-2 py-0.5 text-xs bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded">
              v{OPERATION_REGISTRY_VERSION}
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {Object.keys(OPERATION_CONTRACTS).length} operations defined
          </p>
        </div>

        {/* Concept Filter */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
            Filter by Concept
          </h3>
          <div className="space-y-1">
            {(['all', 'task', 'workflow', 'playbook'] as ConceptFilter[]).map((concept) => {
              const isSelected = selectedConcept === concept;
              const count =
                concept === 'all'
                  ? Object.keys(OPERATION_CONTRACTS).length
                  : (CONCEPT_OPERATIONS[concept] || []).length;

              return (
                <button
                  key={concept}
                  onClick={() => {
                    setSelectedConcept(concept);
                    setSelectedOperation(null);
                  }}
                  className={`w-full text-left px-3 py-2 rounded text-sm flex items-center justify-between ${
                    isSelected
                      ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                      : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <span className="capitalize">{concept}</span>
                  <span className="px-1.5 py-0.5 text-[10px] bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-400 rounded">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">Search</h3>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search operations..."
            className="w-full px-3 py-2 text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Operations List */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
            Operations
          </h3>
          <div className="space-y-1 max-h-96 overflow-y-auto">
            {filteredOperations.map((op) => {
              const isSelected = selectedOperation === op.operationId;

              return (
                <button
                  key={op.operationId}
                  onClick={() => setSelectedOperation(op.operationId)}
                  className={`w-full text-left px-3 py-2 rounded text-sm ${
                    isSelected
                      ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                      : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <div className="font-mono text-xs">{op.operationId}</div>
                  <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                    {op.definition.slice(0, 50)}...
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="col-span-3 space-y-4">
        {!selectedContract ? (
          <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-8 text-center">
            <p className="text-zinc-500 dark:text-zinc-400">
              Select an operation from the sidebar to view its details
            </p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 font-mono">
                    {selectedContract.operationId}
                  </h2>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="px-2 py-0.5 text-xs bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 rounded capitalize">
                      {selectedContract.concept}
                    </span>
                    <span className="px-2 py-0.5 text-xs bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 rounded">
                      v{selectedContract.version}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() =>
                    copyToClipboard(JSON.stringify(selectedContract, null, 2))
                  }
                  className="px-3 py-1.5 text-xs bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700"
                >
                  Copy JSON
                </button>
              </div>
            </div>

            {/* Definition Section */}
            <CollapsibleSection
              title="Definition & Intent"
              isExpanded={expandedSections.has('definition')}
              onToggle={() => toggleSection('definition')}
            >
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase mb-1">
                    Definition
                  </h4>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    {selectedContract.definition}
                  </p>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase mb-1">
                    Intent
                  </h4>
                  <pre className="text-sm text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap font-sans">
                    {selectedContract.intent}
                  </pre>
                </div>
              </div>
            </CollapsibleSection>

            {/* Slots Section */}
            <CollapsibleSection
              title={`Semantic Slots (${selectedContract.slots.length})`}
              isExpanded={expandedSections.has('slots')}
              onToggle={() => toggleSection('slots')}
            >
              <div className="space-y-3">
                {selectedContract.slots.map((slot) => (
                  <div
                    key={slot.name}
                    className={`p-3 rounded border ${
                      slot.requiredness === 'required'
                        ? 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20'
                        : slot.requiredness === 'conditional'
                        ? 'border-yellow-200 dark:border-yellow-800 bg-yellow-50 dark:bg-yellow-900/20'
                        : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {slot.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="px-1.5 py-0.5 text-[10px] bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-400 rounded">
                          {slot.typeHint}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] rounded ${
                            slot.requiredness === 'required'
                              ? 'bg-blue-600 text-white'
                              : slot.requiredness === 'conditional'
                              ? 'bg-yellow-600 text-white'
                              : 'bg-zinc-300 dark:bg-zinc-600 text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {slot.requiredness}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">{slot.meaning}</p>
                    {slot.conditionalRule && (
                      <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-1 italic">
                        When: {slot.conditionalRule}
                      </p>
                    )}
                    {slot.examples.length > 0 && (
                      <p className="text-[10px] text-zinc-500 mt-1">
                        Examples: {slot.examples.slice(0, 3).join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </CollapsibleSection>

            {/* Blocking Questions Section */}
            <CollapsibleSection
              title={`Question Library (${selectedContract.questionLibrary.length})`}
              isExpanded={expandedSections.has('questions')}
              onToggle={() => toggleSection('questions')}
            >
              <div className="space-y-2">
                {selectedContract.questionLibrary
                  .sort((a, b) => a.priorityOrder - b.priorityOrder)
                  .map((q) => (
                    <div
                      key={q.questionId}
                      className={`p-3 rounded border ${
                        q.priority === 'blocking'
                          ? 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20'
                          : q.priority === 'recommended'
                          ? 'border-yellow-200 dark:border-yellow-800 bg-yellow-50 dark:bg-yellow-900/20'
                          : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-mono text-zinc-500">{q.questionId}</span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] rounded ${
                            q.priority === 'blocking'
                              ? 'bg-red-600 text-white'
                              : q.priority === 'recommended'
                              ? 'bg-yellow-600 text-white'
                              : 'bg-zinc-300 dark:bg-zinc-600 text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {q.priority}
                        </span>
                      </div>
                      <p className="text-sm text-zinc-900 dark:text-zinc-100 mb-1">
                        &quot;{q.template}&quot;
                      </p>
                      <p className="text-xs text-zinc-500">
                        <strong>Ask when:</strong> {q.askWhen}
                      </p>
                      <p className="text-xs text-zinc-500">
                        <strong>Resolves:</strong> {q.resolvesSlots.join(', ')}
                      </p>
                    </div>
                  ))}
              </div>
            </CollapsibleSection>

            {/* State Diff Hints Section */}
            <CollapsibleSection
              title={`State Diff Mapping (${selectedContract.stateDiffHints.length})`}
              isExpanded={expandedSections.has('stateDiff')}
              onToggle={() => toggleSection('stateDiff')}
            >
              <div className="space-y-2">
                {selectedContract.stateDiffHints.map((hint, i) => (
                  <div
                    key={i}
                    className="p-3 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <span className="px-2 py-0.5 text-xs bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 rounded">
                        {hint.entityType}
                      </span>
                      <span className="text-xs text-zinc-500">&rarr;</span>
                      <span className="px-2 py-0.5 text-xs bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded">
                        {hint.operationType}
                      </span>
                    </div>
                    <div className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                      {Object.entries(hint.slotMappings).map(([slot, field]) => (
                        <div key={slot}>
                          {slot} &rarr; {field}
                        </div>
                      ))}
                    </div>
                    {hint.notes && (
                      <p className="text-xs text-zinc-500 mt-1 italic">{hint.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            </CollapsibleSection>

            {/* Examples Section */}
            <CollapsibleSection
              title={`Examples (${selectedContract.examples.length})`}
              isExpanded={expandedSections.has('examples')}
              onToggle={() => toggleSection('examples')}
            >
              <div className="space-y-3">
                {selectedContract.examples.map((ex) => (
                  <div
                    key={ex.exampleId}
                    className={`p-3 rounded border ${
                      ex.validationStatus === 'validated'
                        ? 'border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20'
                        : ex.validationStatus === 'failed'
                        ? 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20'
                        : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-mono text-zinc-500">{ex.exampleId}</span>
                      <span
                        className={`px-1.5 py-0.5 text-[10px] rounded ${
                          ex.validationStatus === 'validated'
                            ? 'bg-green-600 text-white'
                            : ex.validationStatus === 'failed'
                            ? 'bg-red-600 text-white'
                            : 'bg-zinc-300 dark:bg-zinc-600 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {ex.validationStatus}
                      </span>
                    </div>
                    <p className="text-sm text-zinc-900 dark:text-zinc-100 mb-2 italic">
                      &quot;{ex.input}&quot;
                    </p>
                    <div className="text-xs font-mono bg-zinc-100 dark:bg-zinc-900 p-2 rounded">
                      {JSON.stringify(ex.expectedSlots, null, 2)}
                    </div>
                    {ex.notes && (
                      <p className="text-xs text-zinc-500 mt-2">{ex.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            </CollapsibleSection>

            {/* Disambiguation Section */}
            {selectedContract.disambiguation && selectedContract.disambiguation.length > 0 && (
              <CollapsibleSection
                title="Disambiguation"
                isExpanded={expandedSections.has('disambiguation')}
                onToggle={() => toggleSection('disambiguation')}
              >
                <div className="space-y-2">
                  {selectedContract.disambiguation.map((d, i) => (
                    <div
                      key={i}
                      className="p-3 rounded border border-orange-200 dark:border-orange-800 bg-orange-50 dark:bg-orange-900/20"
                    >
                      <p className="text-sm font-medium text-orange-800 dark:text-orange-200">
                        vs {d.confusedWith}
                      </p>
                      <p className="text-xs text-orange-700 dark:text-orange-300 mt-1">
                        {d.howToDistinguish}
                      </p>
                    </div>
                  ))}
                </div>
              </CollapsibleSection>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// Collapsible section component
function CollapsibleSection({
  title,
  isExpanded,
  onToggle,
  children,
}: {
  title: string;
  isExpanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
      <button
        onClick={onToggle}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded-t-lg"
      >
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h3>
        <span className="text-zinc-500">{isExpanded ? '−' : '+'}</span>
      </button>
      {isExpanded && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}
