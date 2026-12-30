"use client";

import { Suspense, useEffect, useState, useMemo, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api, type Holding, type AccountSummary } from "@/lib/api";
import Navbar from "@/components/Navbar";

export default function PortfolioPage() {
  return (
    <Suspense fallback={<div className="p-8">Loading...</div>}>
      <PortfolioInner />
    </Suspense>
  );
}

type SortKey =
  | "ticker"
  | "quantity"
  | "avg_cost_basis"
  | "current_price"
  | "market_value"
  | "unrealized_gain"
  | "unrealized_gain_pct"
  | "style"
  | "market_cap"
  | "sector";

type SortDir = "asc" | "desc";
type LoadState = "loading" | "loaded" | "error";

function PortfolioInner() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [allHoldings, setAllHoldings] = useState<Holding[]>([]);
  const [accounts, setAccounts] = useState<AccountSummary | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");

  // Read filters from URL
  const accountId = searchParams.get("account_id") || "";
  const styleFilter = searchParams.get("style") || "";
  const capFilter = searchParams.get("cap") || "";
  const sectorFilter = searchParams.get("sector") || "";
  const search = searchParams.get("q") || "";
  const sortKey = (searchParams.get("sort") as SortKey) || "ticker";
  const sortDir = (searchParams.get("dir") as SortDir) || "asc";

  // Update a single URL param
  const setParam = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      router.replace(`/portfolio?${params.toString()}`, { scroll: false });
    },
    [router, searchParams]
  );

  const toggleSort = useCallback(
    (key: SortKey) => {
      const params = new URLSearchParams(searchParams.toString());
      if (sortKey === key) {
        params.set("dir", sortDir === "asc" ? "desc" : "asc");
      } else {
        params.set("sort", key);
        params.set("dir", "asc");
      }
      router.replace(`/portfolio?${params.toString()}`, { scroll: false });
    },
    [router, searchParams, sortKey, sortDir]
  );

  const clearFilters = useCallback(() => {
    router.replace("/portfolio", { scroll: false });
  }, [router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    setLoadState("loading");
    Promise.all([
      api.getHoldings().catch(() => null),
      api.getAccounts().catch(() => null),
    ]).then(([h, a]) => {
      if (h) {
        setAllHoldings(h);
        setLoadState("loaded");
      } else {
        setLoadState("error");
      }
      if (a) setAccounts(a);
    });
  }, [isAuthenticated]);

  // Derive unique filter values from data
  const filterOptions = useMemo(() => {
    const styles = new Set<string>();
    const caps = new Set<string>();
    const sectors = new Set<string>();
    allHoldings.forEach((h) => {
      if (h.style) styles.add(h.style);
      if (h.market_cap) caps.add(h.market_cap);
      if (h.sector) sectors.add(h.sector);
    });
    return {
      styles: Array.from(styles).sort(),
      caps: Array.from(caps).sort(),
      sectors: Array.from(sectors).sort(),
    };
  }, [allHoldings]);

  // Filter + sort
  const filtered = useMemo(() => {
    let list = allHoldings;

    if (accountId) list = list.filter((h) => h.account_id === accountId);
    if (styleFilter) list = list.filter((h) => h.style === styleFilter);
    if (capFilter) list = list.filter((h) => h.market_cap === capFilter);
    if (sectorFilter) list = list.filter((h) => h.sector === sectorFilter);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((h) => h.ticker.toLowerCase().includes(q));
    }

    list = [...list].sort((a, b) => {
      const av = a[sortKey] ?? "";
      const bv = b[sortKey] ?? "";
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      const cmp = String(av).localeCompare(String(bv));
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [allHoldings, accountId, styleFilter, capFilter, sectorFilter, search, sortKey, sortDir]);

  if (isLoading) return <div className="p-8">Loading...</div>;

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
  const fmtPct = (n: number) => `${(n * 100).toFixed(2)}%`;

  const hasActiveFilters = !!(accountId || styleFilter || capFilter || sectorFilter || search);

  const SortHeader = ({ label, field, align }: { label: string; field: SortKey; align?: string }) => (
    <th
      className={`px-4 py-3 text-xs font-medium text-gray-500 uppercase cursor-pointer hover:text-gray-700 select-none ${
        align === "right" ? "text-right" : "text-left"
      }`}
      onClick={() => toggleSort(field)}
    >
      {label}
      {sortKey === field && (
        <span className="ml-1">{sortDir === "asc" ? "↑" : "↓"}</span>
      )}
    </th>
  );

  const accountName = (id: string) => {
    const acct = accounts?.accounts.find((a) => a.id === id);
    if (!acct) return "";
    return acct.account_name || acct.account_type.replace("_", " ").toUpperCase();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-gray-900">Portfolio</h1>
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="text-xs text-blue-600 hover:text-blue-800"
            >
              Clear all filters
            </button>
          )}
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap gap-3 mb-4">
          <input
            type="text"
            placeholder="Search ticker..."
            value={search}
            onChange={(e) => setParam("q", e.target.value)}
            className="px-3 py-1.5 border rounded-md text-sm w-40 focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
          />
          {accounts && accounts.accounts.length > 1 && (
            <select
              value={accountId}
              onChange={(e) => setParam("account_id", e.target.value)}
              className="px-3 py-1.5 border rounded-md text-sm bg-white"
            >
              <option value="">All accounts</option>
              {accounts.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.account_name || a.account_type.replace("_", " ").toUpperCase()}
                </option>
              ))}
            </select>
          )}
          {filterOptions.styles.length > 1 && (
            <select
              value={styleFilter}
              onChange={(e) => setParam("style", e.target.value)}
              className="px-3 py-1.5 border rounded-md text-sm bg-white capitalize"
            >
              <option value="">All styles</option>
              {filterOptions.styles.map((s) => (
                <option key={s} value={s} className="capitalize">
                  {s}
                </option>
              ))}
            </select>
          )}
          {filterOptions.caps.length > 1 && (
            <select
              value={capFilter}
              onChange={(e) => setParam("cap", e.target.value)}
              className="px-3 py-1.5 border rounded-md text-sm bg-white capitalize"
            >
              <option value="">All caps</option>
              {filterOptions.caps.map((c) => (
                <option key={c} value={c} className="capitalize">
                  {c}
                </option>
              ))}
            </select>
          )}
          {filterOptions.sectors.length > 1 && (
            <select
              value={sectorFilter}
              onChange={(e) => setParam("sector", e.target.value)}
              className="px-3 py-1.5 border rounded-md text-sm bg-white capitalize"
            >
              <option value="">All sectors</option>
              {filterOptions.sectors.map((s) => (
                <option key={s} value={s} className="capitalize">
                  {s}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Active filter tags */}
        {hasActiveFilters && (
          <div className="flex flex-wrap gap-2 mb-4">
            {accountId && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs">
                Account: {accountName(accountId)}
                <button onClick={() => setParam("account_id", "")} className="hover:text-blue-900">×</button>
              </span>
            )}
            {styleFilter && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs capitalize">
                Style: {styleFilter}
                <button onClick={() => setParam("style", "")} className="hover:text-blue-900">×</button>
              </span>
            )}
            {capFilter && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs capitalize">
                Cap: {capFilter}
                <button onClick={() => setParam("cap", "")} className="hover:text-blue-900">×</button>
              </span>
            )}
            {sectorFilter && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs capitalize">
                Sector: {sectorFilter}
                <button onClick={() => setParam("sector", "")} className="hover:text-blue-900">×</button>
              </span>
            )}
          </div>
        )}

        {/* Error state */}
        {loadState === "error" && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
            <p className="text-sm text-red-800 font-medium">Failed to load holdings</p>
            <p className="text-xs text-red-600 mt-1">Check your connection and try refreshing the page.</p>
          </div>
        )}

        {/* Empty state — no holdings at all */}
        {loadState === "loaded" && allHoldings.length === 0 && (
          <div className="bg-white rounded-lg border p-12 text-center">
            <p className="text-gray-500">No holdings yet. Connect your brokerage to see your positions.</p>
          </div>
        )}

        {/* Empty state — filters matched nothing */}
        {loadState === "loaded" && allHoldings.length > 0 && filtered.length === 0 && (
          <div className="bg-white rounded-lg border p-8 text-center">
            <p className="text-gray-500 text-sm">No holdings match the current filters.</p>
            <button
              onClick={clearFilters}
              className="mt-2 text-sm text-blue-600 hover:text-blue-800"
            >
              Clear filters
            </button>
          </div>
        )}

        {/* Holdings table */}
        {filtered.length > 0 && (
          <>
            <p className="text-xs text-gray-400 mb-2">
              {filtered.length} holding{filtered.length !== 1 ? "s" : ""}
              {hasActiveFilters ? " (filtered)" : ""}
            </p>
            <div className="bg-white rounded-lg border overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <SortHeader label="Ticker" field="ticker" />
                    <SortHeader label="Qty" field="quantity" align="right" />
                    <SortHeader label="Avg Cost" field="avg_cost_basis" align="right" />
                    <SortHeader label="Price" field="current_price" align="right" />
                    <SortHeader label="Market Value" field="market_value" align="right" />
                    <SortHeader label="Gain/Loss" field="unrealized_gain" align="right" />
                    <SortHeader label="Style" field="style" />
                    <SortHeader label="Cap" field="market_cap" />
                    <SortHeader label="Sector" field="sector" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filtered.map((h) => (
                    <tr key={h.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-gray-900 text-sm">{h.ticker}</td>
                      <td className="px-4 py-3 text-right text-gray-700 text-sm">{h.quantity}</td>
                      <td className="px-4 py-3 text-right text-gray-700 text-sm">{fmt(h.avg_cost_basis)}</td>
                      <td className="px-4 py-3 text-right text-gray-700 text-sm">{fmt(h.current_price)}</td>
                      <td className="px-4 py-3 text-right text-gray-700 text-sm">{fmt(h.market_value)}</td>
                      <td className={`px-4 py-3 text-right text-sm font-medium ${
                        h.unrealized_gain >= 0 ? "text-green-600" : "text-red-600"
                      }`}>
                        {fmt(h.unrealized_gain)} ({fmtPct(h.unrealized_gain_pct)})
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-sm capitalize">{h.style || "-"}</td>
                      <td className="px-4 py-3 text-gray-500 text-sm capitalize">{h.market_cap || "-"}</td>
                      <td className="px-4 py-3 text-gray-500 text-sm capitalize">{h.sector || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
