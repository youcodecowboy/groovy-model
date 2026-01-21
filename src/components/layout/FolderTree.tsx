'use client';

import { useState } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { useRouter, usePathname } from 'next/navigation';
import { api } from '../../../convex/_generated/api';
import { useSidebar } from '@/contexts/SidebarContext';
import type { Id } from '../../../convex/_generated/dataModel';

interface FolderNode {
  _id: Id<'folders'>;
  name: string;
  parentId?: Id<'folders'>;
  order: number;
}

interface TestItem {
  _id: Id<'testRuns'>;
  testNumber?: number;
  inputText: string;
  status: string;
  folderId?: Id<'folders'>;
  evaluation?: {
    overallScore: number;
  };
}

function getStatusColor(status: string) {
  switch (status) {
    case 'completed':
      return 'bg-green-500';
    case 'failed':
      return 'bg-red-500';
    case 'running':
      return 'bg-blue-500';
    default:
      return 'bg-yellow-500';
  }
}

function getScoreColor(score: number) {
  if (score >= 80) return 'text-green-400';
  if (score >= 60) return 'text-yellow-400';
  return 'text-red-400';
}

interface ContextMenuProps {
  x: number;
  y: number;
  testId: Id<'testRuns'>;
  folders: FolderNode[];
  onClose: () => void;
  onMove: (testId: Id<'testRuns'>, folderId: Id<'folders'> | undefined) => void;
}

function ContextMenu({ x, y, testId, folders, onClose, onMove }: ContextMenuProps) {
  return (
    <>
      <div className="fixed inset-0 z-50" onClick={onClose} />
      <div
        className="fixed z-50 bg-zinc-800 border border-zinc-700 rounded shadow-lg py-1 min-w-[140px]"
        style={{ left: x, top: y }}
      >
        <div className="px-2 py-1 text-[10px] text-zinc-500 uppercase">Move to</div>
        <button
          onClick={() => { onMove(testId, undefined); onClose(); }}
          className="w-full px-2 py-1 text-left text-[11px] text-zinc-300 hover:bg-zinc-700"
        >
          Unfiled
        </button>
        {folders.map((folder) => (
          <button
            key={folder._id}
            onClick={() => { onMove(testId, folder._id); onClose(); }}
            className="w-full px-2 py-1 text-left text-[11px] text-zinc-300 hover:bg-zinc-700"
          >
            {folder.name}
          </button>
        ))}
      </div>
    </>
  );
}

interface FolderTreeNodeProps {
  folder: FolderNode;
  folders: FolderNode[];
  tests: TestItem[];
  level: number;
  onTestContextMenu: (e: React.MouseEvent, testId: Id<'testRuns'>) => void;
}

function FolderTreeNode({ folder, folders, tests, level, onTestContextMenu }: FolderTreeNodeProps) {
  const { expandedFolders, toggleFolder, selectedFolderId, selectFolder } = useSidebar();
  const router = useRouter();
  const pathname = usePathname();

  const isExpanded = expandedFolders.has(folder._id);
  const isSelected = selectedFolderId === folder._id;
  const childFolders = folders.filter((f) => f.parentId === folder._id);
  const folderTests = tests.filter((t) => t.folderId === folder._id);
  const hasChildren = childFolders.length > 0 || folderTests.length > 0;
  const totalCount = folderTests.length + childFolders.reduce((sum, cf) => {
    return sum + tests.filter(t => t.folderId === cf._id).length;
  }, 0);

  return (
    <div>
      <div
        className={`flex items-center gap-1 py-0.5 pr-2 cursor-pointer rounded-sm transition-colors ${
          isSelected ? 'bg-zinc-800' : 'hover:bg-zinc-800/50'
        }`}
        style={{ paddingLeft: `${4 + level * 12}px` }}
      >
        <button
          onClick={(e) => { e.stopPropagation(); toggleFolder(folder._id); }}
          className="p-0.5"
        >
          <svg
            className={`w-2.5 h-2.5 text-zinc-500 transition-transform ${isExpanded ? 'rotate-90' : ''} ${!hasChildren ? 'invisible' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
        <div
          className="flex-1 flex items-center gap-1.5 min-w-0"
          onClick={() => selectFolder(isSelected ? null : folder._id)}
        >
          <svg className="w-3.5 h-3.5 text-zinc-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
          </svg>
          <span className="text-[11px] text-zinc-300 truncate">{folder.name}</span>
          {totalCount > 0 && (
            <span className="text-[10px] text-zinc-600 ml-auto">{totalCount}</span>
          )}
        </div>
      </div>

      {isExpanded && (
        <div>
          {childFolders.map((child) => (
            <FolderTreeNode
              key={child._id}
              folder={child}
              folders={folders}
              tests={tests}
              level={level + 1}
              onTestContextMenu={onTestContextMenu}
            />
          ))}
          {folderTests.map((test) => {
            const isActive = pathname === `/test/${test.testNumber}`;
            return (
              <button
                key={test._id}
                onClick={() => test.testNumber && router.push(`/test/${test.testNumber}`)}
                onContextMenu={(e) => onTestContextMenu(e, test._id)}
                className={`w-full flex items-center gap-1.5 py-0.5 pr-2 rounded-sm text-[11px] transition-colors ${
                  isActive
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-300'
                }`}
                style={{ paddingLeft: `${4 + (level + 1) * 12}px` }}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStatusColor(test.status)}`} />
                <svg className="w-3 h-3 text-zinc-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span className="truncate flex-1 text-left">#{test.testNumber} {test.inputText.slice(0, 18)}...</span>
                {test.evaluation && (
                  <span className={`text-[10px] font-medium shrink-0 ${getScoreColor(test.evaluation.overallScore)}`}>
                    {test.evaluation.overallScore}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function FolderTree() {
  const router = useRouter();
  const pathname = usePathname();
  const { selectedFolderId, selectFolder } = useSidebar();
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; testId: Id<'testRuns'> } | null>(null);

  const folders = useQuery(api.folders.list, {});
  const tests = useQuery(api.testRuns.listWithEvaluations, { limit: 50 });
  const moveToFolder = useMutation(api.testRuns.moveToFolder);

  const unfiledTests = tests?.filter((t) => !t.folderId) ?? [];
  const rootFolders = folders?.filter((f) => !f.parentId) ?? [];

  const handleTestContextMenu = (e: React.MouseEvent, testId: Id<'testRuns'>) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, testId });
  };

  const handleMove = async (testId: Id<'testRuns'>, folderId: Id<'folders'> | undefined) => {
    await moveToFolder({ id: testId, folderId });
  };

  return (
    <div className="px-1 py-1">
      {/* Selected folder indicator */}
      {selectedFolderId && (
        <div className="mx-1 mb-2 px-2 py-1 bg-blue-900/30 border border-blue-800/50 rounded text-[10px] text-blue-300 flex items-center justify-between">
          <span>New tests save to selected folder</span>
          <button onClick={() => selectFolder(null)} className="hover:text-blue-200">
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      <div className="text-[10px] font-medium text-zinc-500 px-2 mb-1">TESTS</div>

      {/* Root folders */}
      {rootFolders.map((folder) => (
        <FolderTreeNode
          key={folder._id}
          folder={folder as FolderNode}
          folders={(folders ?? []) as FolderNode[]}
          tests={(tests ?? []) as TestItem[]}
          level={0}
          onTestContextMenu={handleTestContextMenu}
        />
      ))}

      {/* Unfiled tests */}
      {unfiledTests.length > 0 && (
        <div className="mt-1">
          <div className="text-[10px] text-zinc-600 px-2 mb-0.5">Unfiled</div>
          {unfiledTests.map((test) => {
            const isActive = pathname === `/test/${test.testNumber}`;
            return (
              <button
                key={test._id}
                onClick={() => test.testNumber && router.push(`/test/${test.testNumber}`)}
                onContextMenu={(e) => handleTestContextMenu(e, test._id)}
                className={`w-full flex items-center gap-1.5 py-0.5 px-2 rounded-sm text-[11px] transition-colors ${
                  isActive
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-300'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStatusColor(test.status)}`} />
                <svg className="w-3 h-3 text-zinc-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span className="truncate flex-1 text-left">#{test.testNumber} {test.inputText.slice(0, 20)}...</span>
                {test.evaluation && (
                  <span className={`text-[10px] font-medium shrink-0 ${getScoreColor(test.evaluation.overallScore)}`}>
                    {test.evaluation.overallScore}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Empty state */}
      {(!folders || folders.length === 0) && (!tests || tests.length === 0) && (
        <div className="px-2 py-3 text-[11px] text-zinc-500 text-center">
          No tests yet
        </div>
      )}

      {/* Context menu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          testId={contextMenu.testId}
          folders={(folders ?? []) as FolderNode[]}
          onClose={() => setContextMenu(null)}
          onMove={handleMove}
        />
      )}
    </div>
  );
}
