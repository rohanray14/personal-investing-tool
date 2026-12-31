"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  api,
  type DriftReport,
  type DriftItem,
  type RebalanceSuggestion,
  type TargetAllocation,
} from "@/lib/api";
import PageShell from "@/components/PageShell";

type DimensionTab = "all" | "style" | "cap" | "sector";

export default function DriftPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [drift, setDrift] = useState<DriftReport | null>(null);
  const [suggestions, setSuggestions] = useState<RebalanceSuggestion[]>([]);
  const [, setTarget] = useState<TargetAllocation | null>(null);
  const [tab, setTab] = useState<DimensionTab>("all");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    Promise.all([
      api.getDrift().catch(() => null),
      api.getRebalanceSuggestions().catch(() => null),
      api.getTargetAllocation().catch(() => null),
    ]).then(([d, s, t]) => {
      if (d) setDrift(d);
      else setError("Could not load drift data. Make sure you have a risk profile and holdings.");
      if (s) setSuggestions(s);
      if (t) setTarget(t);
    });
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <PageShell>
        <div className="animate-pulse space-y-6">
          <div className="h-8 w-64 bg-surface-fog rounded-btn" />
          <div className="h-80 bg-surface-fog rounded-card" />
        </div>
      </PageShell>
    );
  }

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
  const fmtPct = (n: number) => `${(n * 100).toFixed(2)}%`;

  const filteredItems: DriftItem[] = drift
    ? drift.items.filter((i) => tab === "all" || i.dimension === tab)
    : [];

  const dimensionLabel = (d: string) => {
    if (d === "cap") return "Market Cap";
    return d.charAt(0).toUpperCase() + d.slice(1);
  };

  const driftBarWidth = (pct: number) => Math.min(Math.abs(pct) * 100 * 5, 100);

  return (
    <PageShell>
      {/* Header */}
      <div className="mb-8">
        <p className="text-caption font-semibold tracking-widest text-text-muted uppercase mb-1">
          Allocation
        </p>
        <h1 className="text-display text-text-primary">Drift detection</h1>
        <p className="text-body text-text-muted mt-1">
          Compare your actual allocation to your target across style, market cap, and sector.
        </p>
      </div>

      {error && (
        <div className="bg-accent-amber-bg border border-accent-amber/20 rounded-btn px-4 py-3 mb-6">
          <p className="text-sm text-accent-amber">{error}</p>
        </div>
      )}

      {drift && (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
            <div className="bg-white rounded-card border border-surface-divider p-5">
              <span className="text-sm text-text-muted">Portfolio Value</span>
              <p className="text-2xl font-bold text-text-primary font-mono mt-1">
                {fmt(drift.total_market_value)}
              </p>
            </div>
            <div className="bg-white rounded-card border border-surface-divider p-5">
              <span className="text-sm text-text-muted">Max Drift</span>
              <p className={`text-2xl font-bold font-mono mt-1 ${
                drift.max_drift >= 0.05 ? "text-accent-red" : drift.max_drift >= 0.03 ? "text-accent-amber" : "text-accent-green"
              }`}>
                {fmtPct(drift.max_drift)}
              </p>
            </div>
            <div className="bg-white rounded-card border border-surface-divider p-5">
              <span className="text-sm text-text-muted">Status</span>
              <div className="mt-1">
                {drift.needs_rebalance ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-chip text-sm font-medium bg-accent-red-bg text-accent-red">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                      <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2" />
                      <path d="M6 4V7M6 8.5V9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                    </svg>
                    Rebalance recommended
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-chip text-sm font-medium bg-accent-green-bg text-accent-green">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                      <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2" />
                      <path d="M4 6l1.5 1.5L8 5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    On target
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Dimension Tabs */}
          <div className="bg-white rounded-card border border-surface-divider">
            <div className="border-b border-surface-divider px-6 pt-5 pb-0">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-subheading text-text-primary">Drift by category</h3>
              </div>
              <div className="flex gap-0">
                {(["all", "style", "cap", "sector"] as DimensionTab[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                      tab === t
                        ? "border-blue-steel text-blue-steel"
                        : "border-transparent text-text-muted hover:text-text-secondary"
                    }`}
                  >
                    {t === "all" ? "All" : t === "cap" ? "Market Cap" : t.charAt(0).toUpperCase() + t.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* Drift Table */}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-left text-xs font-medium text-text-muted uppercase tracking-wider">
                    <th className="px-6 py-3">Dimension</th>
                    <th className="px-6 py-3">Category</th>
                    <th className="px-6 py-3 text-right">Target</th>
                    <th className="px-6 py-3 text-right">Actual</th>
                    <th className="px-6 py-3 text-right">Drift</th>
                    <th className="px-6 py-3 w-48">Visual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-divider">
                  {filteredItems.map((item, idx) => {
                    const absDrift = Math.abs(item.drift_pct);
                    const isWarning = absDrift >= 0.05;
                    const isCaution = absDrift >= 0.03 && absDrift < 0.05;
                    return (
                      <tr
                        key={`${item.dimension}-${item.category}-${idx}`}
                        className={isWarning ? "bg-accent-red-bg/30" : ""}
                      >
                        <td className="px-6 py-3">
                          <span className="text-xs font-medium text-text-muted uppercase">
                            {dimensionLabel(item.dimension)}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="text-sm font-medium text-text-primary">
                            {item.category.charAt(0).toUpperCase() + item.category.slice(1).replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right">
                          <span className="text-sm font-mono text-text-secondary">
                            {fmtPct(item.target_pct)}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right">
                          <span className="text-sm font-mono text-text-primary font-medium">
                            {fmtPct(item.actual_pct)}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right">
                          <span
                            className={`text-sm font-mono font-semibold ${
                              isWarning
                                ? "text-accent-red"
                                : isCaution
                                ? "text-accent-amber"
                                : "text-accent-green"
                            }`}
                          >
                            {item.drift_pct > 0 ? "+" : ""}
                            {fmtPct(item.drift_pct)}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-surface-fog rounded-full h-2 relative">
                              {/* Center line = target */}
                              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-text-muted/30" />
                              <div
                                className={`absolute top-0 h-2 rounded-full ${
                                  isWarning
                                    ? "bg-accent-red"
                                    : isCaution
                                    ? "bg-accent-amber"
                                    : "bg-accent-green"
                                }`}
                                style={{
                                  width: `${driftBarWidth(item.drift_pct)}%`,
                                  ...(item.drift_pct >= 0
                                    ? { left: "50%" }
                                    : { right: "50%" }),
                                }}
                              />
                            </div>
                            <span className="text-xs text-text-muted w-10">
                              {item.is_over ? "Over" : "Under"}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-sm text-text-muted">
                        No drift data available
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Rebalance Suggestions */}
          {suggestions.length > 0 && (
            <div className="bg-white rounded-card border border-surface-divider mt-6">
              <div className="px-6 py-5 border-b border-surface-divider">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-subheading text-text-primary">Rebalance suggestions</h3>
                    <p className="text-caption text-text-muted mt-1">
                      Tax-optimized trades to bring your portfolio back to target.
                    </p>
                  </div>
                  {/* Tax impact summary */}
                  {suggestions.some((s) => s.estimated_tax !== 0) && (
                    <div className="text-right">
                      <span className="text-xs text-text-muted">Est. tax impact</span>
                      <p className={`text-sm font-mono font-semibold ${
                        suggestions.reduce((sum, s) => sum + s.estimated_tax, 0) > 0
                          ? "text-accent-red"
                          : "text-accent-green"
                      }`}>
                        {suggestions.reduce((sum, s) => sum + s.estimated_tax, 0) > 0 ? "" : "-"}
                        {fmt(Math.abs(suggestions.reduce((sum, s) => sum + s.estimated_tax, 0)))}
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-xs font-medium text-text-muted uppercase tracking-wider">
                      <th className="px-6 py-3">Ticker</th>
                      <th className="px-6 py-3">Action</th>
                      <th className="px-6 py-3">Account</th>
                      <th className="px-6 py-3">Reason</th>
                      <th className="px-6 py-3 text-right">Change</th>
                      <th className="px-6 py-3 text-right">Tax Impact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-divider">
                    {suggestions.map((s, idx) => (
                      <tr key={`${s.ticker}-${s.action}-${idx}`} className={s.wash_sale_warning ? "bg-accent-amber-bg/20" : ""}>
                        <td className="px-6 py-3">
                          <span className="text-sm font-semibold text-text-primary font-mono">
                            {s.ticker}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <span
                            className={`inline-flex px-2.5 py-1 rounded-chip text-xs font-medium ${
                              s.action === "sell"
                                ? "bg-accent-red-bg text-accent-red"
                                : "bg-accent-green-bg text-accent-green"
                            }`}
                          >
                            {s.action.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <div>
                            <span className="text-sm text-text-primary">{s.account_name || "—"}</span>
                            {s.is_tax_advantaged && (
                              <span className="ml-1.5 inline-flex px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-steel/10 text-blue-steel">
                                TAX-FREE
                              </span>
                            )}
                            {s.tax_strategy === "loss_harvest" && (
                              <span className="ml-1.5 inline-flex px-1.5 py-0.5 rounded text-[10px] font-medium bg-accent-green-bg text-accent-green">
                                TLH
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-3">
                          <span className="text-sm text-text-secondary">{s.reason}</span>
                          {s.wash_sale_warning && (
                            <div className="flex items-center gap-1 mt-1">
                              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                                <path d="M6 2L10 10H2L6 2Z" stroke="#F59E0B" strokeWidth="1" fill="none" />
                              </svg>
                              <span className="text-xs text-accent-amber">{s.wash_sale_warning}</span>
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-3 text-right">
                          <span
                            className={`text-sm font-mono font-semibold ${
                              s.action === "sell" ? "text-accent-red" : "text-accent-green"
                            }`}
                          >
                            {s.action === "sell" ? "-" : "+"}
                            {fmt(Math.abs(s.suggested_change))}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right">
                          {s.estimated_tax !== 0 ? (
                            <span className={`text-sm font-mono ${
                              s.estimated_tax > 0 ? "text-accent-red" : "text-accent-green"
                            }`}>
                              {s.estimated_tax > 0 ? "" : "-"}{fmt(Math.abs(s.estimated_tax))}
                            </span>
                          ) : s.is_tax_advantaged ? (
                            <span className="text-xs text-text-muted">$0</span>
                          ) : (
                            <span className="text-xs text-text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Lot detail for sells with tax lots */}
              {suggestions.some((s) => s.lots_to_sell && s.lots_to_sell.length > 0) && (
                <div className="px-6 py-4 border-t border-surface-divider bg-surface-fog/30">
                  <p className="text-xs font-medium text-text-muted uppercase tracking-wider mb-3">Tax lot detail</p>
                  <div className="space-y-2">
                    {suggestions
                      .filter((s) => s.lots_to_sell && s.lots_to_sell.length > 0)
                      .map((s, si) => (
                        <div key={si} className="text-xs space-y-1">
                          <span className="font-medium text-text-primary">{s.ticker}</span>
                          {s.lots_to_sell.map((lot, li) => (
                            <div key={li} className="flex items-center gap-4 ml-4 text-text-secondary">
                              <span>{lot.quantity.toFixed(2)} shares</span>
                              <span>acquired {lot.acquired_date}</span>
                              <span>cost ${lot.cost_basis_per_share.toFixed(2)}/sh</span>
                              <span className={lot.gain_loss >= 0 ? "text-accent-green" : "text-accent-red"}>
                                {lot.gain_loss >= 0 ? "+" : ""}{fmt(lot.gain_loss)}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded ${lot.is_long_term ? "bg-blue-steel/10 text-blue-steel" : "bg-accent-amber-bg text-accent-amber"}`}>
                                {lot.is_long_term ? "LT" : "ST"}
                              </span>
                            </div>
                          ))}
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <div className="px-6 py-4 border-t border-surface-divider">
                <a
                  href={`/simulator?trades=${encodeURIComponent(JSON.stringify(suggestions.map((s) => ({
                    ticker: s.ticker,
                    action: s.action,
                    quantity: Math.round(Math.abs(s.suggested_change) / 100),
                    price: s.current_value > 0 ? Math.round(s.current_value / Math.max(1, Math.round(Math.abs(s.suggested_change) / 100))) : 0,
                  }))))}`}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-navy text-white text-sm font-semibold rounded-btn hover:bg-navy-mid transition-colors"
                >
                  Test in Simulator
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M5 3L9 7L5 11" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                  </svg>
                </a>
              </div>
            </div>
          )}
        </>
      )}

      {/* No drift data */}
      {!drift && !error && !isLoading && (
        <div className="bg-white rounded-card border border-surface-divider p-12 text-center">
          <div className="w-14 h-14 bg-surface-fog rounded-card flex items-center justify-center mx-auto mb-4">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4A90B8" strokeWidth="2" strokeLinecap="round">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
          </div>
          <h3 className="text-subheading text-text-primary mb-2">Set up your target allocation</h3>
          <p className="text-sm text-text-muted mb-5">
            Complete your risk profile to generate a target allocation, then we can track drift.
          </p>
          <a
            href="/settings"
            className="inline-flex px-5 py-2.5 bg-navy text-white text-sm font-semibold rounded-btn hover:bg-navy-mid transition-colors"
          >
            Go to Settings
          </a>
        </div>
      )}
    </PageShell>
  );
}
