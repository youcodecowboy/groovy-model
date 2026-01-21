'use client';

import { useState } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { useSidebar } from '@/contexts/SidebarContext';
import { SidebarHeader } from './SidebarHeader';
import { SidebarActions } from './SidebarActions';
import { FolderTree } from './FolderTree';
import { ContextManagementSection } from './ContextManagementSection';

export function Sidebar() {
  const { isOpen, open, close } = useSidebar();
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const createFolder = useMutation(api.folders.create);

  const handleNewFolder = () => {
    setIsCreatingFolder(true);
    setNewFolderName('New Folder');
  };

  const handleCreateFolder = async () => {
    if (newFolderName.trim()) {
      await createFolder({ name: newFolderName.trim() });
    }
    setIsCreatingFolder(false);
    setNewFolderName('');
  };

  const handleCancelFolder = () => {
    setIsCreatingFolder(false);
    setNewFolderName('');
  };

  return (
    <>
      {/* Sidebar */}
      <aside
        className={`fixed lg:relative lg:h-full inset-y-0 left-0 z-40 flex flex-col shrink-0 bg-zinc-950 border-r border-zinc-800 transition-all duration-200 ease-in-out ${
          isOpen ? 'w-60' : 'w-0 lg:w-0'
        }`}
      >
        <div className={`flex flex-col h-full overflow-hidden ${isOpen ? 'opacity-100' : 'opacity-0'} transition-opacity duration-200`}>
          <SidebarHeader />
          <SidebarActions onNewFolder={handleNewFolder} />
          {isCreatingFolder && (
            <div className="px-3 py-2 border-b border-zinc-800">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateFolder();
                  if (e.key === 'Escape') handleCancelFolder();
                }}
                autoFocus
                className="w-full px-2 py-1 text-xs bg-zinc-800 border border-zinc-600 rounded text-zinc-100 focus:outline-none focus:border-zinc-500"
                placeholder="Folder name"
              />
              <div className="flex gap-2 mt-2">
                <button
                  onClick={handleCreateFolder}
                  className="flex-1 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  Create
                </button>
                <button
                  onClick={handleCancelFolder}
                  className="flex-1 px-2 py-1 text-xs bg-zinc-700 text-zinc-300 rounded hover:bg-zinc-600"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          <ContextManagementSection />
          <div className="flex-1 min-h-0 overflow-y-auto">
            <FolderTree />
          </div>
        </div>
      </aside>

      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={close}
        />
      )}
    </>
  );
}
