'use client';

import Link from 'next/link';
import { ContextDocumentEditor } from '@/components/ContextDocumentEditor';

export default function ContextsPage() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      {/* Header */}
      <div className="bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link
                href="/"
                className="text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
              >
                &larr; Back
              </Link>
              <div>
                <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                  Context Library
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Domain-specific knowledge documents
                </p>
              </div>
            </div>
            <Link
              href="/contracts"
              className="px-4 py-2 text-sm bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700"
            >
              &larr; Entity Contracts
            </Link>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-6 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
          <h2 className="text-sm font-semibold text-green-800 dark:text-green-200 mb-1">
            How Context Documents Work
          </h2>
          <p className="text-sm text-green-700 dark:text-green-300">
            Context documents are like domain-specific &quot;CLAUDE.md&quot; files. They contain
            terminology, workflow patterns, and procedures that agents reference when
            processing requests. Higher priority documents are injected first (better for
            caching). Documents are loaded based on the detected domain.
          </p>
        </div>

        <ContextDocumentEditor />
      </div>
    </div>
  );
}
