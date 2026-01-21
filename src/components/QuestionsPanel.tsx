'use client';

import { useState, useEffect } from 'react';
import type { UserQuestions, UserQuestion } from '@/lib/pipeline';

type Question = UserQuestion;

export interface QuestionAnswer {
  questionId: string;
  value: string | string[] | number | boolean;
}

export interface QuestionsPanelProps {
  questions: UserQuestions;
  onSubmit: (answers: QuestionAnswer[]) => void;
  onSkip?: () => void;
  isSubmitting?: boolean;
}

export function QuestionsPanel({ questions, onSubmit, onSkip, isSubmitting }: QuestionsPanelProps) {
  const [answers, setAnswers] = useState<Record<string, string | string[] | number | boolean>>({});

  useEffect(() => {
    const defaults: Record<string, string | string[] | number | boolean> = {};
    questions.questions.forEach((q) => {
      if (q.default_value !== undefined && q.default_value !== null) {
        const defaultVal = String(q.default_value);
        if (q.type === 'multi_choice') defaults[q.id] = [defaultVal];
        else if (q.type === 'number') defaults[q.id] = Number(defaultVal);
        else if (q.type === 'boolean') defaults[q.id] = defaultVal === 'true';
        else defaults[q.id] = defaultVal;
      }
    });
    setAnswers(defaults);
  }, [questions]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(Object.entries(answers).map(([questionId, value]) => ({ questionId, value })));
  };

  const updateAnswer = (id: string, value: string | string[] | number | boolean) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  };

  const renderQuestion = (question: Question) => {
    const value = answers[question.id];
    switch (question.type) {
      case 'text':
        return <input type="text" value={(value as string) || ''} onChange={(e) => updateAnswer(question.id, e.target.value)} className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100" disabled={isSubmitting} />;
      case 'single_choice':
        return (
          <div className="space-y-2">
            {question.options?.map((opt) => {
              const optValue = typeof opt === 'string' ? opt : opt.value;
              const optLabel = typeof opt === 'string' ? opt : opt.label;
              return (
                <label key={optValue} className={`flex items-center gap-3 p-3 border rounded-md cursor-pointer ${value === optValue ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-zinc-200 dark:border-zinc-700'}`}>
                  <input type="radio" name={question.id} value={optValue} checked={value === optValue} onChange={(e) => updateAnswer(question.id, e.target.value)} disabled={isSubmitting} />
                  <span className="text-sm text-zinc-900 dark:text-zinc-100">{optLabel}</span>
                </label>
              );
            })}
          </div>
        );
      case 'date':
        return <input type="date" value={(value as string) || ''} onChange={(e) => updateAnswer(question.id, e.target.value)} className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100" disabled={isSubmitting} />;
      case 'number':
        return <input type="number" value={(value as number) ?? ''} onChange={(e) => updateAnswer(question.id, Number(e.target.value))} className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100" disabled={isSubmitting} />;
      default:
        return null;
    }
  };

  const allRequired = questions.questions.filter((q) => q.required).every((q) => answers[q.id] !== undefined && answers[q.id] !== '');

  return (
    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
      <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-100 mb-4">Additional Information Needed</h2>
      {questions.context_summary && <p className="text-sm text-amber-800 dark:text-amber-200 mb-4">{questions.context_summary}</p>}
      <form onSubmit={handleSubmit} className="space-y-4">
        {questions.questions.map((q, i) => (
          <div key={q.id} className="space-y-2">
            <label className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {i + 1}. {q.text} {q.required && <span className="text-red-500">*</span>}
            </label>
            {renderQuestion(q)}
          </div>
        ))}
        <div className="flex justify-between pt-4 border-t border-amber-200 dark:border-amber-700">
          {questions.can_proceed_without && onSkip ? <button type="button" onClick={onSkip} className="text-sm text-zinc-500">Skip</button> : <div />}
          <button type="submit" disabled={!allRequired || isSubmitting} className="px-4 py-2 bg-amber-600 text-white text-sm font-medium rounded-md hover:bg-amber-700 disabled:opacity-50">
            {isSubmitting ? 'Submitting...' : 'Continue'}
          </button>
        </div>
      </form>
    </div>
  );
}
