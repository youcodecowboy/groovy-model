'use client';

import { useState } from 'react';
import type { BlockingQuestion, OperationExample } from '@/lib/contracts/v2';

interface GoldData {
  questions?: Array<{
    id: string;
    question: string;
    slot: string;
    priority: string;
  }>;
  slots?: Record<string, unknown>;
  expectedStateDiff?: {
    ops?: Array<{
      entityType: string;
      operation: string;
      fields: Record<string, unknown>;
    }>;
  };
}

interface PromoteGoldHelperProps {
  inputText: string;
  domain?: string;
  goldData: GoldData;
  operationId?: string;
  onClose?: () => void;
}

export function PromoteGoldHelper({
  inputText,
  domain,
  goldData,
  operationId,
  onClose,
}: PromoteGoldHelperProps) {
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  const copyToClipboard = (text: string, section: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(section);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  // Convert gold questions to BlockingQuestion format
  const generateQuestionLibraryEntry = (): Partial<BlockingQuestion>[] => {
    if (!goldData.questions) return [];

    return goldData.questions.map((q, i) => ({
      questionId: q.id || `gold_q_${i + 1}`,
      template: q.question,
      resolvesSlots: [q.slot],
      priority: (q.priority as 'blocking' | 'recommended' | 'optional') || 'blocking',
      priorityOrder: i + 1,
      askWhen: `${q.slot} is missing or ambiguous`,
      rationale: 'Extracted from validated gold data',
    }));
  };

  // Convert gold data to OperationExample format
  const generateExampleEntry = (): Partial<OperationExample> => {
    const example: Partial<OperationExample> = {
      exampleId: `gold_ex_${Date.now()}`,
      input: inputText,
      domain: domain,
      expectedSlots: goldData.slots || {},
      validationStatus: 'validated',
      notes: 'Promoted from curated gold dataset entry',
    };

    if (goldData.questions && goldData.questions.length > 0) {
      example.expectedQuestions = goldData.questions.map((q) => q.question);
    }

    if (goldData.expectedStateDiff?.ops) {
      example.expectedStateDiffOps = goldData.expectedStateDiff.ops.map((op) => ({
        entityType: op.entityType,
        operation: op.operation,
        fields: op.fields,
      }));
    }

    return example;
  };

  const questionLibraryJSON = JSON.stringify(generateQuestionLibraryEntry(), null, 2);
  const exampleJSON = JSON.stringify(generateExampleEntry(), null, 2);

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Promote Gold to Contract Library
        </h3>
        {onClose && (
          <button
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
          >
            &times;
          </button>
        )}
      </div>

      <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
        Copy the JSON below and add it to the appropriate operation contract in
        <code className="mx-1 px-1 py-0.5 bg-zinc-100 dark:bg-zinc-800 rounded">
          src/lib/contracts/v2/
        </code>
      </p>

      {operationId && (
        <div className="mb-4 p-2 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded">
          <p className="text-xs text-blue-700 dark:text-blue-300">
            Suggested operation: <code className="font-mono">{operationId}</code>
          </p>
        </div>
      )}

      {/* Questions Section */}
      {goldData.questions && goldData.questions.length > 0 && (
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase">
              Question Library Entry ({goldData.questions.length} questions)
            </h4>
            <button
              onClick={() => copyToClipboard(questionLibraryJSON, 'questions')}
              className={`px-2 py-1 text-xs rounded ${
                copiedSection === 'questions'
                  ? 'bg-green-600 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {copiedSection === 'questions' ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <pre className="p-3 text-xs font-mono bg-zinc-50 dark:bg-zinc-800 rounded overflow-x-auto max-h-48 overflow-y-auto">
            {questionLibraryJSON}
          </pre>
          <p className="text-[10px] text-zinc-500 mt-1">
            Add to: <code>contract.questionLibrary</code>
          </p>
        </div>
      )}

      {/* Example Section */}
      {goldData.slots && Object.keys(goldData.slots).length > 0 && (
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase">
              Validated Example
            </h4>
            <button
              onClick={() => copyToClipboard(exampleJSON, 'example')}
              className={`px-2 py-1 text-xs rounded ${
                copiedSection === 'example'
                  ? 'bg-green-600 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {copiedSection === 'example' ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <pre className="p-3 text-xs font-mono bg-zinc-50 dark:bg-zinc-800 rounded overflow-x-auto max-h-48 overflow-y-auto">
            {exampleJSON}
          </pre>
          <p className="text-[10px] text-zinc-500 mt-1">
            Add to: <code>contract.examples</code>
          </p>
        </div>
      )}

      {/* State Diff Pattern */}
      {goldData.expectedStateDiff?.ops && goldData.expectedStateDiff.ops.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase">
              State Diff Pattern
            </h4>
            <button
              onClick={() =>
                copyToClipboard(
                  JSON.stringify(goldData.expectedStateDiff?.ops, null, 2),
                  'stateDiff'
                )
              }
              className={`px-2 py-1 text-xs rounded ${
                copiedSection === 'stateDiff'
                  ? 'bg-green-600 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {copiedSection === 'stateDiff' ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <pre className="p-3 text-xs font-mono bg-zinc-50 dark:bg-zinc-800 rounded overflow-x-auto max-h-32 overflow-y-auto">
            {JSON.stringify(goldData.expectedStateDiff.ops, null, 2)}
          </pre>
          <p className="text-[10px] text-zinc-500 mt-1">
            Compare with: <code>contract.stateDiffHints</code>
          </p>
        </div>
      )}

      {/* No Data State */}
      {(!goldData.questions || goldData.questions.length === 0) &&
        (!goldData.slots || Object.keys(goldData.slots).length === 0) && (
          <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded text-center">
            <p className="text-sm text-yellow-700 dark:text-yellow-300">
              No gold data available to promote. Curate the gold data first.
            </p>
          </div>
        )}
    </div>
  );
}

// Compact version for inline use
export function PromoteGoldButton({
  goldData,
  inputText,
  domain,
  operationId,
}: {
  goldData: GoldData;
  inputText: string;
  domain?: string;
  operationId?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const hasPromotableData =
    (goldData.questions && goldData.questions.length > 0) ||
    (goldData.slots && Object.keys(goldData.slots).length > 0);

  if (!hasPromotableData) return null;

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="px-3 py-1.5 text-xs bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 rounded hover:bg-purple-200 dark:hover:bg-purple-800"
      >
        Promote to Contract
      </button>

      {isOpen && (
        <div className="absolute top-full right-0 mt-2 w-[500px] z-50 shadow-lg">
          <PromoteGoldHelper
            inputText={inputText}
            domain={domain}
            goldData={goldData}
            operationId={operationId}
            onClose={() => setIsOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
