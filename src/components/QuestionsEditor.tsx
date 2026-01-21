'use client';

import { useState, useCallback, useMemo } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';

export interface ClarifyingQuestion {
  id: string;
  slot: string;
  question: string;
  priority: 'blocking' | 'non_blocking';
}

interface QuestionsEditorProps {
  entryId: Id<'datasetEntries'>;
  observedQuestions?: ClarifyingQuestion[];
  goldQuestions?: ClarifyingQuestion[];
  onSave?: () => void;
  onCancel?: () => void;
}

/**
 * STEP 3A: QuestionsEditor for editing gold questions
 * Supports form editing and JSON toggle
 */
export function QuestionsEditor({
  entryId,
  observedQuestions = [],
  goldQuestions = [],
  onSave,
  onCancel,
}: QuestionsEditorProps) {
  const [questions, setQuestions] = useState<ClarifyingQuestion[]>(
    goldQuestions.length > 0 ? goldQuestions : observedQuestions
  );
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonText, setJsonText] = useState(JSON.stringify(questions, null, 2));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const updateGoldQuestions = useMutation(api.datasetEntries.updateGoldQuestions);
  const promoteSectionToGold = useMutation(api.datasetEntries.promoteSectionToGold);

  // Handle JSON text changes
  const handleJsonChange = useCallback((text: string) => {
    setJsonText(text);
    setError(null);
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        setError('Must be an array');
        return;
      }
      setQuestions(parsed);
    } catch {
      setError('Invalid JSON');
    }
  }, []);

  // Add a new question
  const addQuestion = useCallback(() => {
    const newQ: ClarifyingQuestion = {
      id: `q_${Date.now()}`,
      slot: '',
      question: '',
      priority: 'non_blocking',
    };
    const updated = [...questions, newQ];
    setQuestions(updated);
    setJsonText(JSON.stringify(updated, null, 2));
  }, [questions]);

  // Remove a question
  const removeQuestion = useCallback((index: number) => {
    const updated = questions.filter((_, i) => i !== index);
    setQuestions(updated);
    setJsonText(JSON.stringify(updated, null, 2));
  }, [questions]);

  // Update a question field
  const updateQuestion = useCallback(
    (index: number, field: keyof ClarifyingQuestion, value: string) => {
      const updated = questions.map((q, i) =>
        i === index ? { ...q, [field]: value } : q
      );
      setQuestions(updated);
      setJsonText(JSON.stringify(updated, null, 2));
    },
    [questions]
  );

  // Save gold questions
  const handleSave = useCallback(async () => {
    setIsSaving(true);
    setError(null);
    try {
      await updateGoldQuestions({
        id: entryId,
        questions: questions.map((q) => ({
          id: q.id,
          slot: q.slot,
          question: q.question,
          priority: q.priority,
        })),
      });
      onSave?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setIsSaving(false);
    }
  }, [entryId, questions, updateGoldQuestions, onSave]);

  // Promote observed questions to gold (one-click)
  const handlePromoteObserved = useCallback(async () => {
    setIsSaving(true);
    setError(null);
    try {
      await promoteSectionToGold({
        id: entryId,
        section: 'questions',
      });
      // Update local state
      setQuestions(observedQuestions);
      setJsonText(JSON.stringify(observedQuestions, null, 2));
      onSave?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to promote');
    } finally {
      setIsSaving(false);
    }
  }, [entryId, observedQuestions, promoteSectionToGold, onSave]);

  // Check if questions have been modified from observed
  const hasModifications = useMemo(() => {
    return JSON.stringify(questions) !== JSON.stringify(observedQuestions);
  }, [questions, observedQuestions]);

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800">
      {/* Header */}
      <div className="p-4 border-b border-zinc-800">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-100">Edit Gold Questions</h3>
          <div className="flex items-center gap-2">
            {observedQuestions.length > 0 && (
              <button
                onClick={handlePromoteObserved}
                disabled={isSaving}
                className="px-3 py-1 text-xs rounded bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
              >
                Promote Observed
              </button>
            )}
            <button
              onClick={() => setJsonMode(!jsonMode)}
              className={`px-3 py-1 text-xs rounded ${
                jsonMode
                  ? 'bg-blue-600 text-white'
                  : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
              }`}
            >
              {jsonMode ? 'Form View' : 'JSON View'}
            </button>
          </div>
        </div>
        <div className="text-xs text-zinc-500 mt-1">
          {questions.length} question(s) • {observedQuestions.length} from observed
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {error && (
          <div className="mb-4 p-3 bg-red-900/20 border border-red-800 rounded text-sm text-red-400">
            {error}
          </div>
        )}

        {jsonMode ? (
          <textarea
            value={jsonText}
            onChange={(e) => handleJsonChange(e.target.value)}
            className="w-full h-64 p-3 bg-zinc-800 rounded font-mono text-xs text-zinc-200 border border-zinc-700 focus:border-blue-600 focus:outline-none"
            spellCheck={false}
          />
        ) : (
          <div className="space-y-3">
            {questions.length === 0 ? (
              <div className="text-center py-8 text-zinc-500 text-sm">
                No questions yet.{' '}
                <button onClick={addQuestion} className="text-blue-400 hover:text-blue-300">
                  Add one
                </button>
              </div>
            ) : (
              questions.map((q, index) => (
                <div
                  key={q.id}
                  className="p-3 bg-zinc-800/50 rounded border border-zinc-700"
                >
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-xs text-zinc-500">#{index + 1}</span>
                    <button
                      onClick={() => removeQuestion(index)}
                      className="text-red-400 hover:text-red-300 text-xs"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={q.slot}
                        onChange={(e) => updateQuestion(index, 'slot', e.target.value)}
                        placeholder="Slot name"
                        className="flex-1 px-2 py-1 bg-zinc-800 rounded text-xs text-zinc-200 border border-zinc-700 focus:border-blue-600 focus:outline-none"
                      />
                      <select
                        value={q.priority}
                        onChange={(e) =>
                          updateQuestion(index, 'priority', e.target.value)
                        }
                        className="px-2 py-1 bg-zinc-800 rounded text-xs text-zinc-200 border border-zinc-700"
                      >
                        <option value="blocking">Blocking</option>
                        <option value="non_blocking">Non-blocking</option>
                      </select>
                    </div>
                    <textarea
                      value={q.question}
                      onChange={(e) => updateQuestion(index, 'question', e.target.value)}
                      placeholder="Question text..."
                      rows={2}
                      className="w-full px-2 py-1 bg-zinc-800 rounded text-xs text-zinc-200 border border-zinc-700 focus:border-blue-600 focus:outline-none resize-none"
                    />
                  </div>
                </div>
              ))
            )}
            <button
              onClick={addQuestion}
              className="w-full py-2 text-xs text-blue-400 hover:text-blue-300 border border-dashed border-zinc-700 rounded hover:border-blue-600"
            >
              + Add Question
            </button>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="p-4 border-t border-zinc-800 flex items-center justify-between">
        <div className="text-xs text-zinc-500">
          {hasModifications && <span className="text-yellow-500">• Modified</span>}
        </div>
        <div className="flex items-center gap-3">
          {onCancel && (
            <button
              onClick={onCancel}
              className="px-4 py-2 bg-zinc-700 text-white rounded text-sm hover:bg-zinc-600"
            >
              Cancel
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={isSaving || !!error}
            className="px-4 py-2 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Gold Questions'}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Read-only questions display with observed vs gold comparison
 */
export function QuestionsCompare({
  observedQuestions = [],
  goldQuestions = [],
}: {
  observedQuestions?: ClarifyingQuestion[];
  goldQuestions?: ClarifyingQuestion[];
}) {
  const allSlots = useMemo(() => {
    const slots = new Set<string>();
    observedQuestions.forEach((q) => slots.add(q.slot));
    goldQuestions.forEach((q) => slots.add(q.slot));
    return Array.from(slots).sort();
  }, [observedQuestions, goldQuestions]);

  if (allSlots.length === 0) {
    return (
      <div className="text-center py-4 text-zinc-500 text-sm">
        No questions in observed or gold
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {allSlots.map((slot) => {
        const obsQ = observedQuestions.find((q) => q.slot === slot);
        const goldQ = goldQuestions.find((q) => q.slot === slot);
        const match = obsQ?.question === goldQ?.question;

        return (
          <div key={slot} className="border border-zinc-800 rounded overflow-hidden">
            <div className="px-3 py-1 bg-zinc-800/50 text-xs font-medium text-zinc-300">
              {slot}
              {match && <span className="ml-2 text-green-500">✓ Match</span>}
            </div>
            <div className="grid grid-cols-2 divide-x divide-zinc-800">
              <div className="p-2">
                <div className="text-[10px] text-zinc-500 mb-1">Observed</div>
                {obsQ ? (
                  <div className="text-xs text-zinc-300">
                    {obsQ.question}
                    <span
                      className={`ml-1 text-[10px] ${
                        obsQ.priority === 'blocking' ? 'text-red-400' : 'text-zinc-500'
                      }`}
                    >
                      ({obsQ.priority})
                    </span>
                  </div>
                ) : (
                  <div className="text-xs text-zinc-500 italic">Missing</div>
                )}
              </div>
              <div className="p-2">
                <div className="text-[10px] text-zinc-500 mb-1">Gold</div>
                {goldQ ? (
                  <div className="text-xs text-zinc-300">
                    {goldQ.question}
                    <span
                      className={`ml-1 text-[10px] ${
                        goldQ.priority === 'blocking' ? 'text-red-400' : 'text-zinc-500'
                      }`}
                    >
                      ({goldQ.priority})
                    </span>
                  </div>
                ) : (
                  <div className="text-xs text-zinc-500 italic">Missing</div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default QuestionsEditor;
