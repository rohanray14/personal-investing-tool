"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api, type SearchResult } from "@/lib/api";

const navItems = [
  {
    href: "/dashboard",
    label: "Overview",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="2" width="6" height="6" rx="1" />
        <rect x="10" y="2" width="6" height="6" rx="1" />
        <rect x="2" y="10" width="6" height="6" rx="1" />
        <rect x="10" y="10" width="6" height="6" rx="1" />
      </svg>
    ),
  },
  {
    href: "/portfolio",
    label: "Portfolio",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="9" cy="9" r="7" />
        <path d="M9 2v7l5 3" />
      </svg>
    ),
  },
  {
    href: "/drift",
    label: "Drift",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 9h14M5 5l-3 4 3 4M13 5l3 4-3 4" />
      </svg>
    ),
  },
  {
    href: "/performance",
    label: "Performance",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 14l4-6 3 2 5-7" />
      </svg>
    ),
  },
  {
    href: "/tax",
    label: "Tax Strategy",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="2" width="12" height="14" rx="1" />
        <path d="M6 6h6M6 9h6M6 12h3" />
      </svg>
    ),
  },
  {
    href: "/consolidation",
    label: "Consolidation",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="7" cy="9" r="4" />
        <circle cx="11" cy="9" r="4" />
      </svg>
    ),
  },
  {
    href: "/simulator",
    label: "Simulator",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 14l3-4 3 2 4-5 4-3" />
        <path d="M12 4h4v4" />
      </svg>
    ),
  },
  {
    href: "/watchlist",
    label: "Watchlist",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 2l2.2 4.5 5 .7-3.6 3.5.9 5L9 13.5 4.5 15.7l.9-5L1.8 7.2l5-.7z" />
      </svg>
    ),
  },
];

const bottomItems = [
  {
    href: "/settings",
    label: "Settings",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="9" cy="9" r="2.5" />
        <path d="M14.5 9a5.5 5.5 0 01-.3 1.8l1.5 1.2-1.2 2-1.8-.6a5.5 5.5 0 01-1.5.9L11 16H8l-.2-1.7a5.5 5.5 0 01-1.5-.9l-1.8.6-1.2-2 1.5-1.2A5.5 5.5 0 014.5 9c0-.6.1-1.2.3-1.8L3.3 6l1.2-2 1.8.6a5.5 5.5 0 011.5-.9L8 2h3l.2 1.7c.6.2 1.1.5 1.5.9l1.8-.6 1.2 2-1.5 1.2c.2.6.3 1.2.3 1.8z" />
      </svg>
    ),
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      api.searchStocks(searchQuery).then(setSearchResults).catch(() => setSearchResults([]));
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [searchQuery]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <aside className="fixed left-0 top-0 h-screen w-sidebar bg-navy flex flex-col z-40">
      {/* Logo */}
      <div className="px-5 py-5">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-blue-steel rounded-lg flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M2 13L5.5 7L9 9L14 3" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <div className="text-sm font-bold text-white tracking-tight">PIT</div>
            <div className="text-[11px] text-blue-pale leading-none">Portfolio Tracker</div>
          </div>
        </Link>
      </div>

      {/* Search Bar */}
      <div className="px-3 mb-3" ref={searchRef}>
        <div className="relative">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-pale/60"
            width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
          >
            <circle cx="6" cy="6" r="4.5" />
            <path d="M9.5 9.5L13 13" />
          </svg>
          <input
            type="text"
            placeholder="Search stocks..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
            onFocus={() => setSearchOpen(true)}
            className="w-full bg-navy-mid text-white text-sm pl-9 pr-3 py-2 rounded-btn border border-white/10 placeholder:text-blue-pale/50 focus:outline-none focus:border-blue-steel/50"
          />
          {searchOpen && searchResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-btn shadow-lg border border-surface-divider max-h-64 overflow-y-auto z-50">
              {searchResults.map((r) => (
                <button
                  key={r.ticker}
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchQuery("");
                    router.push(`/portfolio?ticker=${r.ticker}`);
                  }}
                  className="w-full px-3 py-2.5 text-left hover:bg-surface-fog flex items-center justify-between"
                >
                  <div>
                    <span className="text-sm font-semibold text-text-primary font-mono">{r.ticker}</span>
                    <span className="text-xs text-text-muted ml-2">{r.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.sector && (
                      <span className="text-[10px] text-text-muted bg-surface-fog px-1.5 py-0.5 rounded">{r.sector}</span>
                    )}
                    {r.is_held && (
                      <span className="text-[10px] font-medium text-accent-green bg-accent-green-bg px-1.5 py-0.5 rounded">Held</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Nav items */}
      <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-btn text-sm transition-colors ${
                isActive
                  ? "bg-navy-mid text-white font-medium"
                  : "text-blue-pale hover:bg-navy-mid/50 hover:text-white"
              }`}
            >
              <span className={isActive ? "text-blue-steel" : "text-text-muted"}>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="px-3 pb-4 space-y-0.5">
        {bottomItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-btn text-sm transition-colors ${
                isActive
                  ? "bg-navy-mid text-white font-medium"
                  : "text-blue-pale hover:bg-navy-mid/50 hover:text-white"
              }`}
            >
              <span className={isActive ? "text-blue-steel" : "text-text-muted"}>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
        <button
          onClick={logout}
          className="flex items-center gap-3 px-3 py-2 rounded-btn text-sm text-blue-pale hover:bg-navy-mid/50 hover:text-white transition-colors w-full"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 16H3a1 1 0 01-1-1V3a1 1 0 011-1h3M12 13l4-4-4-4M16 9H7" />
          </svg>
          Sign out
        </button>
      </div>
    </aside>
  );
}
