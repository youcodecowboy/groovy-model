'use client';

import { useSidebar } from '@/contexts/SidebarContext';

export function Header() {
  const { isOpen, open } = useSidebar();

  return (
    <header className="sticky top-0 z-10 flex items-center gap-2 px-3 py-2 bg-zinc-900 border-b border-zinc-800">
      {!isOpen && (
        <button
          onClick={open}
          className="p-1 rounded hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 transition-colors"
          aria-label="Open sidebar"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      )}
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] font-medium text-zinc-400">Agent Gauntlet</span>
        <span className="text-[10px] text-zinc-600">v1.0.0</span>
      </div>
    </header>
  );
}
