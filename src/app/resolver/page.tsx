'use client';

import Link from 'next/link';
import { ResolverEditor } from '@/components/ResolverEditor';

export default function ResolverPage() {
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
                  Resolver Studio
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Define rules for resolving entity references to explicit IDs
                </p>
              </div>
            </div>
            <Link
              href="/tools"
              className="px-4 py-2 text-sm bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700"
            >
              Tool Registry &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-6 p-4 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg">
          <h2 className="text-sm font-semibold text-purple-800 dark:text-purple-200 mb-1">
            How the Resolver Works
          </h2>
          <p className="text-sm text-purple-700 dark:text-purple-300">
            Users often speak in references like &quot;the workflow we always use&quot; or &quot;last playbook&quot;.
            Resolver rules define how to convert these fuzzy references into explicit IDs by:
            matching patterns, executing lookup tools, ranking candidates, and either auto-resolving
            (if confidence is high) or asking disambiguation questions (if ambiguous).
            <strong> This prevents hallucinations</strong> by ensuring IDs are never invented.
          </p>
        </div>

        <ResolverEditor />
      </div>
    </div>
  );
}
