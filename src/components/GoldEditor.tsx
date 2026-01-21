'use client';

import { useState, useCallback } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { GoldData } from '@/lib/diff/types';
import type { Id } from '../../convex/_generated/dataModel';

interface GoldEditorProps {
  entryId: Id<'datasetEntries'>;
  initialGold?: GoldData;
  onSave?: () => void;
  onCancel?: () => void;
}

/**
 * Editor for modifying gold (reference) data in a dataset entry
 */
export function GoldEditor({
  entryId,
  initialGold,
  onSave,
  onCancel,
}: GoldEditorProps) {
  const [goldData, setGoldData] = useState<GoldData>(
    initialGold || {
      contractDrafts: [],
      clarifyingQuestions: [],
      actionPlan: undefined,
      expectedDiff: undefined,
    }
  );
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonText, setJsonText] = useState(JSON.stringify(initialGold, null, 2));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const setGold = useMutation(api.datasetEntries.setGold);

  // Handle JSON text changes
  const handleJsonChange = useCallback((text: string) => {
    setJsonText(text);
    setError(null);
    try {
      const parsed = JSON.parse(text);
      setGoldData(parsed);
    } catch {
      setError('Invalid JSON');
    }
  }, []);

  // Handle saving
  const handleSave = useCallback(async () => {
    setIsSaving(true);
    setError(null);

    try {
      await setGold({ id: entryId, gold: goldData });
      onSave?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setIsSaving(false);
    }
  }, [setGold, entryId, goldData, onSave]);

  // Update a slot value
  const updateSlotValue = useCallback((draftIndex: number, slot: string, value: unknown) => {
    setGoldData((prev) => {
      const newDrafts = [...prev.contractDrafts];
      if (newDrafts[draftIndex]) {
        newDrafts[draftIndex] = {
          ...newDrafts[draftIndex],
          slotValues: {
            ...newDrafts[draftIndex].slotValues,
            [slot]: value,
          },
        };
      }
      return { ...prev, contractDrafts: newDrafts };
    });
    setJsonText(JSON.stringify({ ...goldData, contractDrafts: goldData.contractDrafts }, null, 2));
  }, [goldData]);

  // Add a question
  const addQuestion = useCallback((draftIndex: number) => {
    setGoldData((prev) => {
      const newDrafts = [...prev.contractDrafts];
      if (newDrafts[draftIndex]) {
        newDrafts[draftIndex] = {
          ...newDrafts[draftIndex],
          openQuestions: [
            ...(newDrafts[draftIndex].openQuestions || []),
            {
              id: `q_${Date.now()}`,
              slot: '',
              question: '',
              priority: 'non_blocking' as const,
            },
          ],
        };
      }
      return { ...prev, contractDrafts: newDrafts };
    });
  }, []);

  // Remove a question
  const removeQuestion = useCallback((draftIndex: number, questionIndex: number) => {
    setGoldData((prev) => {
      const newDrafts = [...prev.contractDrafts];
      if (newDrafts[draftIndex]) {
        newDrafts[draftIndex] = {
          ...newDrafts[draftIndex],
          openQuestions: newDrafts[draftIndex].openQuestions.filter(
            (_, i) => i !== questionIndex
          ),
        };
      }
      return { ...prev, contractDrafts: newDrafts };
    });
  }, []);

  return (
    <div className="bg-zinc-900 rounded-lg border border-zinc-800">
      {/* Header */}
      <div className="p-4 border-b border-zinc-800">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-100">Edit Gold Data</h3>
          <div className="flex items-center gap-2">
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
      </div>

      {/* Content */}
      <div className="p-4">
        {error && (
          <div className="mb-4 p-3 bg-red-900/20 border border-red-800 rounded text-sm text-red-400">
            {error}
          </div>
        )}

        {jsonMode ? (
          <div>
            <textarea
              value={jsonText}
              onChange={(e) => handleJsonChange(e.target.value)}
              className="w-full h-96 p-3 bg-zinc-800 rounded font-mono text-xs text-zinc-200 border border-zinc-700 focus:border-blue-600 focus:outline-none"
              spellCheck={false}
            />
          </div>
        ) : (
          <div className="space-y-6">
            {goldData.contractDrafts.map((draft, draftIndex) => (
              <div key={draftIndex} className="border border-zinc-800 rounded p-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-medium text-zinc-200">
                    Draft #{draftIndex + 1}: {draft.contractType}
                  </h4>
                </div>

                {/* Slot Values */}
                <div className="space-y-3">
                  <h5 className="text-xs font-medium text-zinc-400 uppercase">Slot Values</h5>
                  {Object.entries(draft.slotValues || {}).map(([slot, value]) => (
                    <div key={slot} className="flex items-center gap-3">
                      <label className="w-32 text-xs text-zinc-500 font-mono">{slot}</label>
                      <input
                        type="text"
                        value={typeof value === 'string' ? value : JSON.stringify(value)}
                        onChange={(e) => updateSlotValue(draftIndex, slot, e.target.value)}
                        className="flex-1 px-2 py-1 bg-zinc-800 rounded text-sm text-zinc-200 border border-zinc-700 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  ))}
                  <button
                    onClick={() => {
                      const slot = prompt('Enter slot name:');
                      if (slot) {
                        updateSlotValue(draftIndex, slot, '');
                      }
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300"
                  >
                    + Add slot
                  </button>
                </div>

                {/* Open Questions */}
                <div className="mt-4 space-y-3">
                  <h5 className="text-xs font-medium text-zinc-400 uppercase">Open Questions</h5>
                  {(draft.openQuestions || []).map((question, qIndex) => (
                    <div key={question.id} className="flex items-start gap-2 p-2 bg-zinc-800/50 rounded">
                      <div className="flex-1 space-y-2">
                        <input
                          type="text"
                          value={question.slot}
                          placeholder="Slot name"
                          onChange={(e) => {
                            setGoldData((prev) => {
                              const newDrafts = [...prev.contractDrafts];
                              newDrafts[draftIndex].openQuestions[qIndex].slot = e.target.value;
                              return { ...prev, contractDrafts: newDrafts };
                            });
                          }}
                          className="w-full px-2 py-1 bg-zinc-800 rounded text-xs text-zinc-200 border border-zinc-700"
                        />
                        <input
                          type="text"
                          value={question.question}
                          placeholder="Question text"
                          onChange={(e) => {
                            setGoldData((prev) => {
                              const newDrafts = [...prev.contractDrafts];
                              newDrafts[draftIndex].openQuestions[qIndex].question = e.target.value;
                              return { ...prev, contractDrafts: newDrafts };
                            });
                          }}
                          className="w-full px-2 py-1 bg-zinc-800 rounded text-xs text-zinc-200 border border-zinc-700"
                        />
                        <select
                          value={question.priority}
                          onChange={(e) => {
                            setGoldData((prev) => {
                              const newDrafts = [...prev.contractDrafts];
                              newDrafts[draftIndex].openQuestions[qIndex].priority = e.target.value as 'blocking' | 'non_blocking';
                              return { ...prev, contractDrafts: newDrafts };
                            });
                          }}
                          className="px-2 py-1 bg-zinc-800 rounded text-xs text-zinc-200 border border-zinc-700"
                        >
                          <option value="blocking">Blocking</option>
                          <option value="non_blocking">Non-blocking</option>
                        </select>
                      </div>
                      <button
                        onClick={() => removeQuestion(draftIndex, qIndex)}
                        className="text-red-400 hover:text-red-300 text-xs"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => addQuestion(draftIndex)}
                    className="text-xs text-blue-400 hover:text-blue-300"
                  >
                    + Add question
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="p-4 border-t border-zinc-800 flex items-center justify-end gap-3">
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
          {isSaving ? 'Saving...' : 'Save Gold'}
        </button>
      </div>
    </div>
  );
}

export default GoldEditor;
