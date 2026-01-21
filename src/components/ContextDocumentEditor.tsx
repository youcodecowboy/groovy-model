'use client';

import { useState } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { SEED_CONTEXT_DOCUMENTS } from '@/lib/knowledge/seed-data';

const DOMAINS = ['fashion', 'construction', 'mro', 'multi'] as const;
const CATEGORIES = ['terminology', 'workflows', 'procedures', 'examples'] as const;

type Domain = (typeof DOMAINS)[number];

export function ContextDocumentEditor() {
  const [selectedDomain, setSelectedDomain] = useState<Domain>('fashion');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  // Form state for editing/creating
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formCategories, setFormCategories] = useState<string[]>([]);
  const [formPriority, setFormPriority] = useState(50);
  const [isSaving, setIsSaving] = useState(false);

  // Queries
  const documentsByDomain = useQuery(api.contextDocuments.listByDomain, {});
  const selectedDoc = useQuery(
    api.contextDocuments.getById,
    selectedDocId ? { documentId: selectedDocId } : 'skip'
  );

  // Mutations
  const createDocument = useMutation(api.contextDocuments.create);
  const updateDocument = useMutation(api.contextDocuments.update);
  const deleteDocument = useMutation(api.contextDocuments.remove);
  const seedDocuments = useMutation(api.contextDocuments.seed);

  const documents = documentsByDomain?.[selectedDomain] || [];

  const handleSeedAll = async () => {
    setIsSeeding(true);
    try {
      await seedDocuments({ documents: SEED_CONTEXT_DOCUMENTS });
    } catch (error) {
      console.error('Failed to seed documents:', error);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleSelectDoc = (docId: string) => {
    setSelectedDocId(docId);
    setIsCreating(false);
    const doc = documents.find((d) => d.documentId === docId);
    if (doc) {
      setFormTitle(doc.title);
      setFormContent(doc.content);
      setFormCategories(doc.categories);
      setFormPriority(doc.priority);
    }
  };

  const handleStartCreate = () => {
    setIsCreating(true);
    setSelectedDocId(null);
    setFormTitle('');
    setFormContent('');
    setFormCategories(['terminology']);
    setFormPriority(50);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (isCreating) {
        const docId = `${selectedDomain}-${formTitle.toLowerCase().replace(/\s+/g, '-')}`;
        await createDocument({
          documentId: docId,
          documentType: 'domain',
          domain: selectedDomain,
          title: formTitle,
          content: formContent,
          categories: formCategories,
          tags: [],
          priority: formPriority,
        });
        setSelectedDocId(docId);
        setIsCreating(false);
      } else if (selectedDoc) {
        await updateDocument({
          id: selectedDoc._id as any,
          title: formTitle,
          content: formContent,
          categories: formCategories,
          priority: formPriority,
        });
      }
    } catch (error) {
      console.error('Failed to save document:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedDoc || !confirm('Are you sure you want to delete this document?')) return;
    try {
      await deleteDocument({ id: selectedDoc._id as any });
      setSelectedDocId(null);
    } catch (error) {
      console.error('Failed to delete document:', error);
    }
  };

  const toggleCategory = (cat: string) => {
    setFormCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const estimateTokens = (text: string) => Math.ceil(text.length / 4);

  return (
    <div className="grid grid-cols-4 gap-6">
      {/* Domain Tabs & Document List Sidebar */}
      <div className="col-span-1 space-y-4">
        {/* Domain Tabs */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-2">
          <div className="grid grid-cols-2 gap-1">
            {DOMAINS.map((domain) => (
              <button
                key={domain}
                onClick={() => {
                  setSelectedDomain(domain);
                  setSelectedDocId(null);
                  setIsCreating(false);
                }}
                className={`px-2 py-1.5 text-xs rounded capitalize ${
                  selectedDomain === domain
                    ? 'bg-blue-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                {domain}
              </button>
            ))}
          </div>
        </div>

        {/* Document List */}
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Documents
            </h3>
            <div className="flex gap-1">
              <button
                onClick={handleSeedAll}
                disabled={isSeeding}
                className="px-2 py-1 text-[10px] bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50"
              >
                {isSeeding ? '...' : 'Seed'}
              </button>
              <button
                onClick={handleStartCreate}
                className="px-2 py-1 text-[10px] bg-green-600 text-white rounded hover:bg-green-700"
              >
                + New
              </button>
            </div>
          </div>

          <div className="space-y-1 max-h-96 overflow-y-auto">
            {documents.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-4">
                No documents for {selectedDomain}
              </p>
            ) : (
              documents.map((doc) => (
                <button
                  key={doc._id}
                  onClick={() => handleSelectDoc(doc.documentId)}
                  className={`w-full text-left px-3 py-2 rounded text-sm ${
                    selectedDocId === doc.documentId
                      ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                      : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <div className="font-medium truncate">{doc.title}</div>
                  <div className="flex gap-1 mt-1">
                    {doc.categories.slice(0, 2).map((cat) => (
                      <span
                        key={cat}
                        className="px-1 py-0.5 text-[9px] bg-zinc-200 dark:bg-zinc-700 rounded"
                      >
                        {cat}
                      </span>
                    ))}
                    <span className="text-[9px] text-zinc-400">
                      ~{doc.tokenCount || estimateTokens(doc.content)} tok
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Main Editor */}
      <div className="col-span-3 space-y-4">
        {!selectedDocId && !isCreating ? (
          <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-8 text-center">
            <p className="text-zinc-500 dark:text-zinc-400 mb-4">
              Select a document to edit or create a new one
            </p>
            <button
              onClick={handleStartCreate}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Create New Document
            </button>
          </div>
        ) : (
          <>
            {/* Title & Metadata */}
            <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
              <div className="flex items-center justify-between mb-4">
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Document Title"
                  className="text-lg font-semibold bg-transparent border-none focus:outline-none text-zinc-900 dark:text-zinc-100 w-full"
                />
                {selectedDoc && (
                  <button
                    onClick={handleDelete}
                    className="px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                  >
                    Delete
                  </button>
                )}
              </div>

              <div className="flex items-center gap-4">
                {/* Categories */}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-500">Categories:</span>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => toggleCategory(cat)}
                      className={`px-2 py-0.5 text-xs rounded ${
                        formCategories.includes(cat)
                          ? 'bg-blue-600 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Priority */}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-500">Priority:</span>
                  <input
                    type="number"
                    value={formPriority}
                    onChange={(e) => setFormPriority(Number(e.target.value))}
                    min={0}
                    max={100}
                    className="w-16 px-2 py-0.5 text-xs bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded"
                  />
                </div>

                {/* Token Count */}
                <span className="text-xs text-zinc-400">
                  ~{estimateTokens(formContent)} tokens
                </span>
              </div>
            </div>

            {/* Content Editor */}
            <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Content (Markdown)
                </h3>
                <span className="text-xs text-zinc-500">
                  This content is injected into agent prompts for the {selectedDomain} domain
                </span>
              </div>
              <textarea
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                placeholder="# Domain Knowledge&#10;&#10;Write markdown content here..."
                className="w-full h-96 p-4 text-sm font-mono bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setSelectedDocId(null);
                  setIsCreating(false);
                }}
                className="px-4 py-2 text-sm border border-zinc-300 dark:border-zinc-600 text-zinc-700 dark:text-zinc-300 rounded hover:bg-zinc-50 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={isSaving || !formTitle.trim() || !formContent.trim()}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : isCreating ? 'Create Document' : 'Save Changes'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
