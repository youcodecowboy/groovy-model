'use client';

import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';

interface SidebarContextType {
  isOpen: boolean;
  toggle: () => void;
  open: () => void;
  close: () => void;
  expandedFolders: Set<string>;
  toggleFolder: (folderId: string) => void;
  expandFolder: (folderId: string) => void;
  collapseFolder: (folderId: string) => void;
  selectedFolderId: string | null;
  selectFolder: (folderId: string | null) => void;
}

const SidebarContext = createContext<SidebarContextType | null>(null);

const STORAGE_KEY = 'groovy-sidebar-state';
const FOLDERS_STORAGE_KEY = 'groovy-expanded-folders';
const SELECTED_FOLDER_KEY = 'groovy-selected-folder';

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(true);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  // Load state from localStorage on mount
  useEffect(() => {
    setMounted(true);
    const savedState = localStorage.getItem(STORAGE_KEY);
    if (savedState !== null) {
      setIsOpen(savedState === 'true');
    }

    const savedFolders = localStorage.getItem(FOLDERS_STORAGE_KEY);
    if (savedFolders) {
      try {
        setExpandedFolders(new Set(JSON.parse(savedFolders)));
      } catch {
        // Invalid JSON, ignore
      }
    }

    const savedSelectedFolder = localStorage.getItem(SELECTED_FOLDER_KEY);
    if (savedSelectedFolder) {
      setSelectedFolderId(savedSelectedFolder);
    }
  }, []);

  // Persist sidebar state
  useEffect(() => {
    if (mounted) {
      localStorage.setItem(STORAGE_KEY, String(isOpen));
    }
  }, [isOpen, mounted]);

  // Persist expanded folders
  useEffect(() => {
    if (mounted) {
      localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify([...expandedFolders]));
    }
  }, [expandedFolders, mounted]);

  const toggle = () => setIsOpen((prev) => !prev);
  const open = () => setIsOpen(true);
  const close = () => setIsOpen(false);

  const toggleFolder = (folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const expandFolder = (folderId: string) => {
    setExpandedFolders((prev) => new Set([...prev, folderId]));
  };

  const collapseFolder = (folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      next.delete(folderId);
      return next;
    });
  };

  const selectFolder = (folderId: string | null) => {
    setSelectedFolderId(folderId);
    if (mounted) {
      if (folderId) {
        localStorage.setItem(SELECTED_FOLDER_KEY, folderId);
      } else {
        localStorage.removeItem(SELECTED_FOLDER_KEY);
      }
    }
  };

  return (
    <SidebarContext.Provider
      value={{
        isOpen,
        toggle,
        open,
        close,
        expandedFolders,
        toggleFolder,
        expandFolder,
        collapseFolder,
        selectedFolderId,
        selectFolder,
      }}
    >
      {children}
    </SidebarContext.Provider>
  );
}

export function useSidebar() {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider');
  }
  return context;
}
