'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useSidebar } from '@/contexts/SidebarContext';

export function SidebarHeader() {
  const { toggle } = useSidebar();

  return (
    <div className="flex items-center justify-between px-2 py-2 border-b border-zinc-800">
      <Link href="/" className="hover:opacity-80 transition-opacity">
        <Image src="/6.png" alt="Groovy AI" width={160} height={50} className="h-[50px] w-auto" />
      </Link>
      <button
        onClick={toggle}
        className="p-1 rounded hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 transition-colors"
        aria-label="Toggle sidebar"
      >
        <svg
          className="w-3.5 h-3.5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M11 19l-7-7 7-7m8 14l-7-7 7-7"
          />
        </svg>
      </button>
    </div>
  );
}
