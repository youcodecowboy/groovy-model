'use client';

import { useState } from 'react';
import Link from 'next/link';
import { EntityContractEditor } from '@/components/EntityContractEditor';
import { OperationContractsViewer } from '@/components/OperationContractsViewer';

type TabType = 'entities' | 'operations';

export default function ContractsPage() {
  const [activeTab, setActiveTab] = useState<TabType>('operations');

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
                  Contract Registry
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Manage operation contracts and entity schemas
                </p>
              </div>
            </div>
            <Link
              href="/contexts"
              className="px-4 py-2 text-sm bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700"
            >
              Context Library &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex gap-1">
            <button
              onClick={() => setActiveTab('operations')}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'operations'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Operation Contracts (V2)
              <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 rounded">
                NEW
              </span>
            </button>
            <button
              onClick={() => setActiveTab('entities')}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'entities'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Entity Contracts
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Info Boxes */}
        {activeTab === 'operations' && (
          <div className="mb-6 p-4 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg">
            <h2 className="text-sm font-semibold text-purple-800 dark:text-purple-200 mb-1">
              Operation Contracts (V2)
            </h2>
            <p className="text-sm text-purple-700 dark:text-purple-300">
              Operation contracts define specific actions like <code>task.create</code>, <code>workflow.stage.add</code>, etc.
              Each contract includes semantic slots, blocking questions, and expected state diff mappings.
              These help the Interpreter understand the user&apos;s intent at a granular level and produce
              accurate concept classifications.
            </p>
          </div>
        )}

        {activeTab === 'entities' && (
          <div className="mb-6 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
            <h2 className="text-sm font-semibold text-blue-800 dark:text-blue-200 mb-1">
              Entity Contracts
            </h2>
            <p className="text-sm text-blue-700 dark:text-blue-300">
              Entity contracts define JSON schemas for business entities (Task, Workflow, Project, etc.).
              When agents detect an entity type in user input, they load the corresponding contract to
              understand required fields. This helps the Interpreter parse intent correctly and the
              Gap Detector identify missing information.
            </p>
          </div>
        )}

        {/* Tab Content */}
        {activeTab === 'operations' && <OperationContractsViewer />}
        {activeTab === 'entities' && <EntityContractEditor />}
      </div>
    </div>
  );
}
