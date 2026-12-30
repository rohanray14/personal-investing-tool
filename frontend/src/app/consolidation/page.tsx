"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  api,
  type ConsolidatedPosition,
  type OverlapItem,
  type FeeAnalysis,
} from "@/lib/api";
import PageShell from "@/components/PageShell";

export default function ConsolidationPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [positions, setPositions] = useState<ConsolidatedPosition[]>([]);
  const [overlaps, setOverlaps] = useState<OverlapItem[]>([]);
  const [fees, setFees] = useState<FeeAnalysis | null>(null);
  const [activeTab, setActiveTab] = useState<"positions" | "overlaps" | "fees">("positions");

  useEffect(() => {
    if (!isAuthenticated) return;
    Promise.all([
      api.getConsolidatedPositions().catch(() => []),
      api.getOverlaps().catch(() => []),
      api.getFees().catch(() => null),
    ]).then(([p, o, f]) => {
      setPositions(p as ConsolidatedPosition[]);
      setOverlaps(o as OverlapItem[]);
      if (f) setFees(f as FeeAnalysis);
    });
  }, [isAuthenticated]);

  if (isLoading) return <div className="p-8">Loading...</div>;

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
  const fmtPct = (n: number) => `${(n * 100).toFixed(2)}%`;

  const tabs = [
    { key: "positions" as const, label: `Consolidated View (${positions.length})` },
    { key: "overlaps" as const, label: `Overlaps (${overlaps.length})` },
    { key: "fees" as const, label: "Fee Analysis" },
  ];

  return (
    <PageShell>
      <div className="mb-6">
        <p className="text-caption font-semibold tracking-widest text-text-muted uppercase mb-1">Consolidation</p>
        <h1 className="text-heading text-text-primary">Portfolio Consolidation</h1>
      </div>

      <div className="border-b border-surface-divider mb-6">
        <div className="flex space-x-8">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === t.key
                  ? "border-blue-steel text-blue-steel"
                  : "border-transparent text-text-muted hover:text-text-secondary"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Consolidated positions */}
      {activeTab === "positions" && (
        <>
          {positions.length === 0 ? (
            <div className="bg-white rounded-card border border-surface-divider p-12 text-center">
              <p className="text-text-muted">No holdings found across accounts.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {positions.map((p) => (
                <div key={p.ticker} className="bg-white rounded-card border border-surface-divider p-5">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-bold text-lg text-text-primary">{p.ticker}</h3>
                      <div className="flex gap-2 mt-1">
                        {p.style && <span className="text-xs bg-surface-fog text-text-secondary px-2 py-0.5 rounded-chip capitalize">{p.style}</span>}
                        {p.market_cap && <span className="text-xs bg-surface-fog text-text-secondary px-2 py-0.5 rounded-chip capitalize">{p.market_cap}</span>}
                        {p.sector && <span className="text-xs bg-surface-fog text-text-secondary px-2 py-0.5 rounded-chip capitalize">{p.sector}</span>}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-lg font-mono text-text-primary">{fmt(p.total_market_value)}</p>
                      <p className={`text-sm font-mono ${p.unrealized_gain >= 0 ? "text-accent-green" : "text-accent-red"}`}>
                        {fmt(p.unrealized_gain)} ({fmtPct(p.unrealized_gain_pct)})
                      </p>
                      <p className="text-xs text-text-muted font-mono">{fmtPct(p.weight_pct)} of portfolio</p>
                    </div>
                  </div>
                  {p.accounts.length > 1 && (
                    <div className="border-t border-surface-divider pt-3">
                      <p className="text-xs text-text-muted mb-2">Held in {p.accounts.length} accounts:</p>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                        {p.accounts.map((a, i) => (
                          <div key={i} className="text-xs bg-surface-fog rounded-btn p-2">
                            <p className="font-medium capitalize text-text-secondary">{a.account_type.replace("_", " ")}</p>
                            <p className="font-mono text-text-muted">{a.quantity} shares &middot; {fmt(a.market_value)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Overlaps */}
      {activeTab === "overlaps" && (
        <>
          {overlaps.length === 0 ? (
            <div className="bg-white rounded-card border border-surface-divider p-12 text-center">
              <p className="text-text-muted">No overlapping positions detected. Your accounts are well-organized.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {overlaps.map((o) => (
                <div key={o.ticker} className="bg-white rounded-card border border-surface-divider p-5">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-bold text-text-primary">{o.ticker}</h3>
                      <p className="text-sm text-text-muted">In {o.account_count} accounts</p>
                    </div>
                    <p className="font-bold font-mono text-text-primary">{fmt(o.total_market_value)}</p>
                  </div>
                  <div className="bg-surface-fog rounded-btn p-3">
                    <p className="text-sm text-text-secondary">{o.suggestion}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Fee Analysis */}
      {activeTab === "fees" && (
        <>
          {fees ? (
            <>
              <div className="bg-white rounded-card border border-surface-divider p-6 mb-6">
                <p className="text-sm text-text-muted">Estimated Annual Fees</p>
                <p className="text-3xl font-bold font-mono text-text-primary">{fmt(fees.total_estimated_annual_fees)}</p>
              </div>
              <div className="bg-white rounded-card border border-surface-divider overflow-x-auto">
                <table className="min-w-full divide-y divide-surface-divider">
                  <thead className="bg-surface-fog/50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-text-muted uppercase tracking-wide">Account</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-text-muted uppercase tracking-wide">Type</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Value</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Fee Rate</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Annual Fee</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-divider">
                    {fees.accounts.map((a) => (
                      <tr key={a.account_id} className="hover:bg-surface-raised transition-colors">
                        <td className="px-4 py-3 font-semibold text-text-primary">{a.account_name || a.account_id.slice(0, 8)}</td>
                        <td className="px-4 py-3 capitalize text-text-secondary">{a.account_type.replace("_", " ")}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-secondary">{fmt(a.total_value)}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-secondary">{(a.estimated_fee_rate * 100).toFixed(2)}%</td>
                        <td className="px-4 py-3 text-right font-medium font-mono text-text-primary">{fmt(a.estimated_annual_fee)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="bg-white rounded-card border border-surface-divider p-12 text-center">
              <p className="text-text-muted">No accounts found for fee analysis.</p>
            </div>
          )}
        </>
      )}
    </PageShell>
  );
}
