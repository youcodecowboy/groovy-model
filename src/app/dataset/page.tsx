'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation } from 'convex/react';
import Link from 'next/link';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';

type DatasetStatus = 'draft' | 'curated' | 'deprecated';

const STATUS_STYLES: Record<DatasetStatus, { bg: string; text: string }> = {
  draft: { bg: 'bg-yellow-900/30', text: 'text-yellow-400' },
  curated: { bg: 'bg-green-900/30', text: 'text-green-400' },
  deprecated: { bg: 'bg-red-900/30', text: 'text-red-400' },
};

export default function DatasetPage() {
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [domainFilter, setDomainFilter] = useState<string>('');
  const [contractTypeFilter, setContractTypeFilter] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Fetch dataset entries
  const entries = useQuery(api.datasetEntries.list, {
    status: statusFilter || undefined,
    domain: domainFilter || undefined,
    contractType: contractTypeFilter || undefined,
    limit: 100,
  });

  // Fetch stats
  const stats = useQuery(api.datasetEntries.getStats);

  // Mutations
  const updateStatus = useMutation(api.datasetEntries.updateStatus);
  const removeEntry = useMutation(api.datasetEntries.remove);

  // Calculate unique values for filters
  const filterOptions = useMemo(() => {
    if (!stats) return { domains: [], contractTypes: [], statuses: [] };
    return {
      domains: Object.keys(stats.byDomain || {}),
      contractTypes: Object.keys(stats.byContractType || {}),
      statuses: Object.keys(stats.byStatus || {}),
    };
  }, [stats]);

  const handleSelectAll = () => {
    if (!entries) return;
    if (selectedIds.size === entries.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(entries.map((e) => e._id)));
    }
  };

  const handleSelect = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const handleBulkStatusChange = async (status: DatasetStatus) => {
    for (const id of selectedIds) {
      await updateStatus({ id: id as Id<'datasetEntries'>, status });
    }
    setSelectedIds(new Set());
  };

  const handleDelete = async (id: Id<'datasetEntries'>) => {
    if (confirm('Are you sure you want to delete this entry?')) {
      await removeEntry({ id });
    }
  };

  const handleExport = () => {
    if (!entries) return;
    const curatedEntries = entries.filter((e) => e.status === 'curated');
    const exportData = curatedEntries.map((entry) => ({
      input: {
        text: entry.inputText,
        domain: entry.domain,
        context: entry.context,
      },
      output: entry.editedOutput || entry.expectedOutput,
      metadata: {
        sourceTestNumber: entry.sourceTestNumber,
        contractType: entry.contractType,
        tags: entry.tags,
        difficulty: entry.difficulty,
        qualityScore: entry.qualityScore,
      },
    }));

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dataset-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Dataset Manager</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Curate and manage training dataset entries
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExport}
            className="px-4 py-2 text-sm font-medium rounded bg-blue-600 text-white hover:bg-blue-700"
          >
            Export Curated
          </button>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
            <div className="text-2xl font-bold text-zinc-100">{stats.total}</div>
            <div className="text-sm text-zinc-400">Total Entries</div>
          </div>
          <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
            <div className="text-2xl font-bold text-green-400">
              {stats.byStatus?.curated || 0}
            </div>
            <div className="text-sm text-zinc-400">Curated</div>
          </div>
          <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
            <div className="text-2xl font-bold text-yellow-400">
              {stats.byStatus?.draft || 0}
            </div>
            <div className="text-sm text-zinc-400">Draft</div>
          </div>
          <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
            <div className="text-2xl font-bold text-blue-400">
              {stats.avgQualityScore ? `${(stats.avgQualityScore * 100).toFixed(0)}%` : 'N/A'}
            </div>
            <div className="text-sm text-zinc-400">Avg Quality</div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-4 items-center">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded border border-zinc-700 bg-zinc-800 text-zinc-200"
        >
          <option value="">All Statuses</option>
          {filterOptions.statuses.map((s) => (
            <option key={s} value={s}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
        <select
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded border border-zinc-700 bg-zinc-800 text-zinc-200"
        >
          <option value="">All Domains</option>
          {filterOptions.domains.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          value={contractTypeFilter}
          onChange={(e) => setContractTypeFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded border border-zinc-700 bg-zinc-800 text-zinc-200"
        >
          <option value="">All Contract Types</option>
          {filterOptions.contractTypes.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        {selectedIds.size > 0 && (
          <div className="ml-auto flex gap-2">
            <span className="text-sm text-zinc-400">
              {selectedIds.size} selected
            </span>
            <button
              onClick={() => handleBulkStatusChange('curated')}
              className="px-3 py-1 text-sm rounded bg-green-600 text-white hover:bg-green-700"
            >
              Mark Curated
            </button>
            <button
              onClick={() => handleBulkStatusChange('deprecated')}
              className="px-3 py-1 text-sm rounded bg-red-600 text-white hover:bg-red-700"
            >
              Deprecate
            </button>
          </div>
        )}
      </div>

      {/* Entries Table */}
      <div className="bg-zinc-900 rounded-lg border border-zinc-800 overflow-hidden">
        <table className="w-full">
          <thead className="bg-zinc-800">
            <tr>
              <th className="w-10 px-4 py-3 text-left">
                <input
                  type="checkbox"
                  checked={entries?.length ? selectedIds.size === entries.length : false}
                  onChange={handleSelectAll}
                  className="rounded border-zinc-600"
                />
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                Input
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                Domain
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                Contract Type
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                Quality
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {entries === undefined ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-400">
                  Loading...
                </td>
              </tr>
            ) : entries.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-400">
                  No entries found. Approve some test runs to create dataset entries.
                </td>
              </tr>
            ) : (
              entries.map((entry) => {
                const statusStyle = STATUS_STYLES[entry.status as DatasetStatus] || STATUS_STYLES.draft;
                return (
                  <tr key={entry._id} className="hover:bg-zinc-800/50">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(entry._id)}
                        onChange={() => handleSelect(entry._id)}
                        className="rounded border-zinc-600"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="max-w-md truncate text-sm text-zinc-200">
                        {entry.inputText}
                      </div>
                      {entry.sourceTestNumber && (
                        <Link
                          href={`/test/${entry.sourceTestNumber}`}
                          className="text-xs text-blue-400 hover:underline"
                        >
                          Test #{entry.sourceTestNumber}
                        </Link>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-zinc-300">
                      {entry.domain}
                    </td>
                    <td className="px-4 py-3 text-sm text-zinc-300">
                      {entry.contractType}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 text-xs rounded ${statusStyle.bg} ${statusStyle.text}`}>
                        {entry.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-zinc-300">
                      {entry.qualityScore
                        ? `${(entry.qualityScore * 100).toFixed(0)}%`
                        : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        {entry.status === 'draft' && (
                          <button
                            onClick={() =>
                              updateStatus({
                                id: entry._id,
                                status: 'curated',
                                curatedBy: 'user',
                              })
                            }
                            className="text-xs text-green-400 hover:text-green-300"
                          >
                            Curate
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(entry._id)}
                          className="text-xs text-red-400 hover:text-red-300"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Tags Section */}
      {entries && entries.length > 0 && (
        <div className="bg-zinc-900 rounded-lg border border-zinc-800 p-4">
          <h3 className="text-sm font-semibold text-zinc-100 mb-3">
            All Tags
          </h3>
          <div className="flex flex-wrap gap-2">
            {Array.from(new Set(entries.flatMap((e) => e.tags))).map((tag) => (
              <span
                key={tag}
                className="px-2 py-1 text-xs rounded bg-blue-900/30 text-blue-400"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
