"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";

const navItems = [
  { href: "/dashboard", label: "Overview" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/performance", label: "Performance" },
  { href: "/tax", label: "Tax" },
  { href: "/consolidation", label: "Consolidation" },
  { href: "/simulator", label: "Simulator" },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/settings", label: "Settings" },
];

export default function Navbar() {
  const pathname = usePathname();
  const { logout } = useAuth();

  return (
    <nav className="border-b border-sand-200 bg-cream-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-14">
          <div className="flex items-center gap-8">
            <Link href="/dashboard" className="flex items-center gap-2">
              <div className="w-7 h-7 bg-forest-700 rounded-md flex items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M2 12L5 6L8 8L12 2" stroke="#E8EDE9" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <span className="font-semibold text-forest-800 text-sm tracking-tight">PIT</span>
              <span className="text-sand-300 text-sm">|</span>
              <span className="text-sm text-sand-400">Portfolio tracker</span>
            </Link>

            <div className="flex items-center gap-1">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                    pathname === item.href
                      ? "text-forest-800 font-medium bg-sand-100"
                      : "text-sand-400 hover:text-forest-700 hover:bg-sand-100/50"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-sand-200 bg-white text-sm text-forest-700">
              <span className="w-2 h-2 rounded-full bg-sage-400" />
              Sample portfolio
            </div>
            <button
              onClick={logout}
              className="text-sm text-sand-400 hover:text-forest-700 transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}
