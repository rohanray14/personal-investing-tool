"use client";

import { Suspense, useEffect, useState, useMemo, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api, type Holding, type AccountSummary } from "@/lib/api";
import PageShell from "@/components/PageShell";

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
  const [selectedHolding, setSelectedHolding] = useState<Holding | null>(null);

  const accountId = searchParams.get("account_id") || "";
  const styleFilter = searchParams.get("style") || "";
  const capFilter = searchParams.get("cap") || "";
  const sectorFilter = searchParams.get("sector") || "";
  const search = searchParams.get("q") || searchParams.get("ticker") || "";
  const sortKey = (searchParams.get("sort") as SortKey) || "ticker";
  const sortDir = (searchParams.get("dir") as SortDir) || "asc";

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
      className={`px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wide cursor-pointer hover:text-text-secondary select-none ${
        align === "right" ? "text-right" : "text-left"
      }`}
      onClick={() => toggleSort(field)}
    >
      {label}
      {sortKey === field && (
        <span className="ml-1 text-blue-steel">{sortDir === "asc" ? "↑" : "↓"}</span>
      )}
    </th>
  );

  const accountName = (id: string) => {
    const acct = accounts?.accounts.find((a) => a.id === id);
    if (!acct) return "";
    return acct.account_name || acct.account_type.replace("_", " ").toUpperCase();
  };

  return (
    <PageShell>
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-caption font-semibold tracking-widest text-text-muted uppercase mb-1">Portfolio</p>
          <h1 className="text-heading text-text-primary">Holdings</h1>
        </div>
        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            className="text-xs text-blue-steel hover:text-navy-mid font-medium"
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
          className="px-3.5 py-2 border border-surface-divider rounded-input text-sm w-44 bg-white focus:outline-none focus:ring-2 focus:ring-blue-steel/30 focus:border-blue-steel"
        />
        {accounts && accounts.accounts.length > 1 && (
          <select
            value={accountId}
            onChange={(e) => setParam("account_id", e.target.value)}
            className="px-3.5 py-2 border border-surface-divider rounded-input text-sm bg-white"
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
            className="px-3.5 py-2 border border-surface-divider rounded-input text-sm bg-white capitalize"
          >
            <option value="">All styles</option>
            {filterOptions.styles.map((s) => (
              <option key={s} value={s} className="capitalize">{s}</option>
            ))}
          </select>
        )}
        {filterOptions.caps.length > 1 && (
          <select
            value={capFilter}
            onChange={(e) => setParam("cap", e.target.value)}
            className="px-3.5 py-2 border border-surface-divider rounded-input text-sm bg-white capitalize"
          >
            <option value="">All caps</option>
            {filterOptions.caps.map((c) => (
              <option key={c} value={c} className="capitalize">{c}</option>
            ))}
          </select>
        )}
        {filterOptions.sectors.length > 1 && (
          <select
            value={sectorFilter}
            onChange={(e) => setParam("sector", e.target.value)}
            className="px-3.5 py-2 border border-surface-divider rounded-input text-sm bg-white capitalize"
          >
            <option value="">All sectors</option>
            {filterOptions.sectors.map((s) => (
              <option key={s} value={s} className="capitalize">{s}</option>
            ))}
          </select>
        )}
      </div>

      {/* Active filter tags */}
      {hasActiveFilters && (
        <div className="flex flex-wrap gap-2 mb-4">
          {accountId && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-chip bg-surface-fog text-text-secondary text-xs">
              Account: {accountName(accountId)}
              <button onClick={() => setParam("account_id", "")} className="hover:text-text-primary ml-0.5">×</button>
            </span>
          )}
          {styleFilter && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-chip bg-surface-fog text-text-secondary text-xs capitalize">
              Style: {styleFilter}
              <button onClick={() => setParam("style", "")} className="hover:text-text-primary ml-0.5">×</button>
            </span>
          )}
          {capFilter && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-chip bg-surface-fog text-text-secondary text-xs capitalize">
              Cap: {capFilter}
              <button onClick={() => setParam("cap", "")} className="hover:text-text-primary ml-0.5">×</button>
            </span>
          )}
          {sectorFilter && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-chip bg-surface-fog text-text-secondary text-xs capitalize">
              Sector: {sectorFilter}
              <button onClick={() => setParam("sector", "")} className="hover:text-text-primary ml-0.5">×</button>
            </span>
          )}
        </div>
      )}

      {/* Error state */}
      {loadState === "error" && (
        <div className="bg-accent-red-bg border border-accent-red/20 rounded-card p-6 text-center">
          <p className="text-sm text-accent-red font-medium">Failed to load holdings</p>
          <p className="text-xs text-accent-red/70 mt-1">Check your connection and try refreshing the page.</p>
        </div>
      )}

      {loadState === "loaded" && allHoldings.length === 0 && (
        <div className="bg-white rounded-card border border-surface-divider p-12 text-center">
          <p className="text-text-muted">No holdings yet. Connect your brokerage to see your positions.</p>
        </div>
      )}

      {loadState === "loaded" && allHoldings.length > 0 && filtered.length === 0 && (
        <div className="bg-white rounded-card border border-surface-divider p-8 text-center">
          <p className="text-text-muted text-sm">No holdings match the current filters.</p>
          <button onClick={clearFilters} className="mt-2 text-sm text-blue-steel hover:text-navy-mid font-medium">
            Clear filters
          </button>
        </div>
      )}

      {/* Holdings table */}
      {filtered.length > 0 && (
        <>
          <p className="text-caption text-text-muted mb-2">
            {filtered.length} holding{filtered.length !== 1 ? "s" : ""}
            {hasActiveFilters ? " (filtered)" : ""}
          </p>
          <div className="bg-white rounded-card border border-surface-divider overflow-x-auto">
            <table className="min-w-full divide-y divide-surface-divider">
              <thead className="bg-surface-fog/50">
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
              <tbody className="divide-y divide-surface-divider">
                {filtered.map((h) => (
                  <tr
                    key={h.id}
                    className="hover:bg-surface-raised transition-colors cursor-pointer"
                    onClick={() => setSelectedHolding(h)}
                  >
                    <td className="px-4 py-3 font-semibold text-text-primary text-sm">{h.ticker}</td>
                    <td className="px-4 py-3 text-right text-text-secondary text-sm font-mono">{h.quantity}</td>
                    <td className="px-4 py-3 text-right text-text-secondary text-sm font-mono">{fmt(h.avg_cost_basis)}</td>
                    <td className="px-4 py-3 text-right text-text-secondary text-sm font-mono">{fmt(h.current_price)}</td>
                    <td className="px-4 py-3 text-right text-text-primary text-sm font-mono font-medium">{fmt(h.market_value)}</td>
                    <td className={`px-4 py-3 text-right text-sm font-medium font-mono ${
                      h.unrealized_gain >= 0 ? "text-accent-green" : "text-accent-red"
                    }`}>
                      {fmt(h.unrealized_gain)} ({fmtPct(h.unrealized_gain_pct)})
                    </td>
                    <td className="px-4 py-3 text-text-muted text-sm capitalize">{h.style || "-"}</td>
                    <td className="px-4 py-3 text-text-muted text-sm capitalize">{h.market_cap || "-"}</td>
                    <td className="px-4 py-3 text-text-muted text-sm capitalize">{h.sector || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Holding Detail Modal */}
      {selectedHolding && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedHolding(null)}
        >
          <div
            className="bg-white rounded-card shadow-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-xl font-bold text-text-primary font-mono">{selectedHolding.ticker}</h3>
                <p className="text-sm text-text-muted">
                  {accountName(selectedHolding.account_id)}
                </p>
              </div>
              <button
                onClick={() => setSelectedHolding(null)}
                className="w-8 h-8 rounded-btn bg-surface-fog flex items-center justify-center hover:bg-surface-divider"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M3 3l8 8M11 3l-8 8" />
                </svg>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-5">
              <div>
                <span className="text-xs text-text-muted">Quantity</span>
                <p className="text-sm font-semibold text-text-primary font-mono">{selectedHolding.quantity}</p>
              </div>
              <div>
                <span className="text-xs text-text-muted">Current Price</span>
                <p className="text-sm font-semibold text-text-primary font-mono">{fmt(selectedHolding.current_price)}</p>
              </div>
              <div>
                <span className="text-xs text-text-muted">Avg Cost Basis</span>
                <p className="text-sm font-semibold text-text-primary font-mono">{fmt(selectedHolding.avg_cost_basis)}</p>
              </div>
              <div>
                <span className="text-xs text-text-muted">Market Value</span>
                <p className="text-sm font-semibold text-text-primary font-mono">{fmt(selectedHolding.market_value)}</p>
              </div>
              <div>
                <span className="text-xs text-text-muted">Unrealized Gain/Loss</span>
                <p className={`text-sm font-semibold font-mono ${
                  selectedHolding.unrealized_gain >= 0 ? "text-accent-green" : "text-accent-red"
                }`}>
                  {selectedHolding.unrealized_gain >= 0 ? "+" : ""}{fmt(selectedHolding.unrealized_gain)}
                </p>
              </div>
              <div>
                <span className="text-xs text-text-muted">Return</span>
                <p className={`text-sm font-semibold font-mono ${
                  selectedHolding.unrealized_gain_pct >= 0 ? "text-accent-green" : "text-accent-red"
                }`}>
                  {selectedHolding.unrealized_gain_pct >= 0 ? "+" : ""}{fmtPct(selectedHolding.unrealized_gain_pct)}
                </p>
              </div>
            </div>

            {/* Classification */}
            <div className="border-t border-surface-divider pt-4 mb-4">
              <span className="text-xs font-medium text-text-muted uppercase tracking-wide">Classification</span>
              <div className="flex gap-2 mt-2">
                {selectedHolding.style && (
                  <span className="px-2.5 py-1 rounded-chip bg-surface-fog text-text-secondary text-xs capitalize">
                    {selectedHolding.style}
                  </span>
                )}
                {selectedHolding.market_cap && (
                  <span className="px-2.5 py-1 rounded-chip bg-surface-fog text-text-secondary text-xs capitalize">
                    {selectedHolding.market_cap} cap
                  </span>
                )}
                {selectedHolding.sector && (
                  <span className="px-2.5 py-1 rounded-chip bg-surface-fog text-text-secondary text-xs capitalize">
                    {selectedHolding.sector}
                  </span>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <a
                href={`/tax?ticker=${selectedHolding.ticker}`}
                className="flex-1 text-center px-4 py-2 bg-surface-fog text-text-primary text-sm font-medium rounded-btn hover:bg-surface-divider transition-colors"
              >
                Tax Impact
              </a>
              <a
                href={`/simulator?trades=${encodeURIComponent(JSON.stringify([{
                  ticker: selectedHolding.ticker, action: "sell",
                  quantity: selectedHolding.quantity,
                  price: selectedHolding.current_price,
                }]))}`}
                className="flex-1 text-center px-4 py-2 bg-navy text-white text-sm font-medium rounded-btn hover:bg-navy-mid transition-colors"
              >
                Simulate Sell
              </a>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
