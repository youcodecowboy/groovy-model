'use client';

import { useState } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { SEED_CONTRACTS } from '@/lib/knowledge/seed-data';

const ENTITY_TYPES = [
  'task',
  'workflow',
  'workflow_stage',
  'project',
  'campaign',
  'playbook',
  'item',
  'asset',
];

export function EntityContractEditor() {
  const [selectedEntity, setSelectedEntity] = useState<string>('task');
  const [isEditing, setIsEditing] = useState(false);
  const [editedDescription, setEditedDescription] = useState('');
  const [editedRequired, setEditedRequired] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  // Queries
  const entityTypes = useQuery(api.entityContracts.listAllEntityTypes, {});
  const versions = useQuery(api.entityContracts.getVersions, {
    entityType: selectedEntity,
  });
  const activeContract = useQuery(api.entityContracts.getActiveContract, {
    entityType: selectedEntity,
  });

  // Mutations
  const createContract = useMutation(api.entityContracts.create);
  const updateContract = useMutation(api.entityContracts.update);
  const setActiveVersion = useMutation(api.entityContracts.setActive);
  const seedContracts = useMutation(api.entityContracts.seed);

  const handleSeedAll = async () => {
    setIsSeeding(true);
    try {
      await seedContracts({ contracts: SEED_CONTRACTS });
    } catch (error) {
      console.error('Failed to seed contracts:', error);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleStartEdit = () => {
    if (activeContract) {
      setEditedDescription(activeContract.compactDescription);
      setEditedRequired([...activeContract.schema.required]);
      setIsEditing(true);
    }
  };

  const handleSaveEdit = async () => {
    if (!activeContract) return;
    setIsSaving(true);
    try {
      await updateContract({
        id: activeContract._id as any,
        compactDescription: editedDescription,
        schema: {
          ...activeContract.schema,
          required: editedRequired,
        },
      });
      setIsEditing(false);
    } catch (error) {
      console.error('Failed to update contract:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateNewVersion = async () => {
    if (!activeContract) return;
    setIsSaving(true);
    try {
      await createContract({
        entityType: selectedEntity,
        schema: activeContract.schema,
        compactDescription: editedDescription || activeContract.compactDescription,
        fieldDescriptions: activeContract.fieldDescriptions,
        inferenceHints: activeContract.inferenceHints,
        description: `Version based on v${activeContract.version}`,
        setActive: true,
      });
      setIsEditing(false);
    } catch (error) {
      console.error('Failed to create new version:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSetActive = async (version: number) => {
    try {
      await setActiveVersion({ entityType: selectedEntity, version });
    } catch (error) {
      console.error('Failed to set active version:', error);
    }
  };

  const toggleRequired = (field: string) => {
    setEditedRequired((prev) =>
      prev.includes(field)
        ? prev.filter((f) => f !== field)
        : [...prev, field]
    );
  };

  const hasContracts = entityTypes && entityTypes.length > 0;

  return (
    <div className="grid grid-cols-4 gap-6">
      {/* Entity Type Sidebar */}
      <div className="col-span-1">
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Entity Types
            </h3>
            <button
              onClick={handleSeedAll}
              disabled={isSeeding}
              className="px-2 py-1 text-xs bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50"
            >
              {isSeeding ? 'Seeding...' : 'Seed All'}
            </button>
          </div>

          <div className="space-y-1">
            {ENTITY_TYPES.map((entityType) => {
              const info = entityTypes?.find((e) => e.entityType === entityType);
              const isSelected = selectedEntity === entityType;

              return (
                <button
                  key={entityType}
                  onClick={() => {
                    setSelectedEntity(entityType);
                    setIsEditing(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded text-sm flex items-center justify-between ${
                    isSelected
                      ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                      : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <span className="capitalize">{entityType.replace('_', ' ')}</span>
                  {info?.activeVersion && (
                    <span className="px-1.5 py-0.5 text-[10px] bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded">
                      v{info.activeVersion}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="col-span-3 space-y-4">
        {/* Contract Header */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 capitalize">
                {selectedEntity.replace('_', ' ')} Contract
              </h2>
              {activeContract && (
                <p className="text-xs text-zinc-500 mt-1">
                  Version {activeContract.version} | ~{activeContract.tokenCount || '?'} tokens
                </p>
              )}
            </div>
            {activeContract && !isEditing && (
              <button
                onClick={handleStartEdit}
                className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                Edit
              </button>
            )}
          </div>
        </div>

        {/* No Contract State */}
        {!activeContract && (
          <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-6 text-center">
            <p className="text-sm text-yellow-700 dark:text-yellow-300">
              No contract defined for {selectedEntity}. Click &quot;Seed All&quot; to create default contracts.
            </p>
          </div>
        )}

        {/* Contract Editor */}
        {activeContract && (
          <>
            {/* Compact Description */}
            <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                Compact Description
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-2">
                This is injected into agent prompts when this entity is detected (~200 tokens max)
              </p>
              {isEditing ? (
                <textarea
                  value={editedDescription}
                  onChange={(e) => setEditedDescription(e.target.value)}
                  className="w-full h-40 p-3 text-sm font-mono bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              ) : (
                <pre className="p-3 text-sm font-mono bg-zinc-50 dark:bg-zinc-800 rounded whitespace-pre-wrap">
                  {activeContract.compactDescription}
                </pre>
              )}
            </div>

            {/* Schema Fields */}
            <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                Schema Fields
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(activeContract.schema.properties || {}).map(
                  ([field, prop]: [string, any]) => {
                    const isRequired = isEditing
                      ? editedRequired.includes(field)
                      : activeContract.schema.required.includes(field);

                    return (
                      <div
                        key={field}
                        className={`p-2 rounded border ${
                          isRequired
                            ? 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20'
                            : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {field}
                          </span>
                          {isEditing ? (
                            <button
                              onClick={() => toggleRequired(field)}
                              className={`px-1.5 py-0.5 text-[10px] rounded ${
                                isRequired
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-400'
                              }`}
                            >
                              {isRequired ? 'Required' : 'Optional'}
                            </button>
                          ) : (
                            isRequired && (
                              <span className="px-1.5 py-0.5 text-[10px] bg-blue-600 text-white rounded">
                                Required
                              </span>
                            )
                          )}
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                          {prop.description || `Type: ${prop.type}`}
                        </p>
                        {prop.enum && (
                          <p className="text-[10px] text-zinc-400 mt-0.5">
                            Values: {prop.enum.join(' | ')}
                          </p>
                        )}
                      </div>
                    );
                  }
                )}
              </div>
            </div>

            {/* Field Descriptions */}
            {activeContract.fieldDescriptions && (
              <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                  Field Descriptions (for Gap Detection)
                </h3>
                <div className="space-y-2">
                  {Object.entries(activeContract.fieldDescriptions).map(
                    ([field, desc]: [string, any]) => (
                      <div key={field} className="flex gap-2 text-sm">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300 w-32 flex-shrink-0">
                          {field}:
                        </span>
                        <span className="text-zinc-600 dark:text-zinc-400">{desc}</span>
                      </div>
                    )
                  )}
                </div>
              </div>
            )}

            {/* Edit Actions */}
            {isEditing && (
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 text-sm border border-zinc-300 dark:border-zinc-600 text-zinc-700 dark:text-zinc-300 rounded hover:bg-zinc-50 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  disabled={isSaving}
                  className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
                <button
                  onClick={handleCreateNewVersion}
                  disabled={isSaving}
                  className="px-4 py-2 text-sm bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                >
                  Save as New Version
                </button>
              </div>
            )}

            {/* Version History */}
            {versions && versions.length > 1 && (
              <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                  Version History
                </h3>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {versions.map((version) => (
                    <div
                      key={version._id}
                      className={`flex items-center justify-between p-2 rounded ${
                        version.isActive
                          ? 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800'
                          : 'bg-zinc-50 dark:bg-zinc-800'
                      }`}
                    >
                      <div>
                        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          {version.versionLabel}
                        </span>
                        <span className="text-xs text-zinc-500 ml-2">
                          {new Date(version.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      {version.isActive ? (
                        <span className="px-2 py-0.5 text-xs bg-green-600 text-white rounded">
                          Active
                        </span>
                      ) : (
                        <button
                          onClick={() => handleSetActive(version.version)}
                          className="px-2 py-0.5 text-xs border border-zinc-300 dark:border-zinc-600 rounded hover:bg-zinc-100 dark:hover:bg-zinc-700"
                        >
                          Set Active
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
