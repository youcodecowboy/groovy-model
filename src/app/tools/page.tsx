'use client';

import Link from 'next/link';
import { ToolEditor } from '@/components/ToolEditor';

export default function ToolsPage() {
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
                  Tool Registry
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Define and manage tools available to the Planner
                </p>
              </div>
            </div>
            <Link
              href="/contracts"
              className="px-4 py-2 text-sm bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700"
            >
              Entity Contracts &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-6 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <h2 className="text-sm font-semibold text-blue-800 dark:text-blue-200 mb-1">
            How the Tool Registry Works
          </h2>
          <p className="text-sm text-blue-700 dark:text-blue-300">
            Tools define the actions the Planner can generate in an ActionPlan. Each tool has a
            schema for arguments and return values, risk levels, and required permissions.
            Toolsets group tools for different contexts (e.g., read-only vs full access).
            The active toolset is injected into the Planner&apos;s prompt and used for deterministic validation.
          </p>
        </div>

        <ToolEditor />
      </div>
    </div>
  );
}
