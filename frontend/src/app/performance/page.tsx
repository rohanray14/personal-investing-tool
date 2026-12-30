"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import {
  api,
  type PerformanceReport,
  type DividendSummary,
  type RebalanceSuggestion,
  type AccountSummary,
} from "@/lib/api";
import PageShell from "@/components/PageShell";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

type LoadState = "loading" | "loaded" | "error";

export default function PerformancePage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary | null>(null);
  const [dividends, setDividends] = useState<DividendSummary[]>([]);
  const [suggestions, setSuggestions] = useState<RebalanceSuggestion[]>([]);
  const [loadState, setLoadState] = useState<LoadState>("loading");

  useEffect(() => {
    if (!isAuthenticated) return;
    setLoadState("loading");
    Promise.all([
      api.getPerformanceReport().catch(() => null),
      api.getAccounts().catch(() => null),
      api.getDividends().catch(() => []),
      api.getRebalanceSuggestions().catch(() => []),
    ]).then(([r, a, d, s]) => {
      setReport(r);
      setAccounts(a);
      setDividends(d as DividendSummary[]);
      setSuggestions(s as RebalanceSuggestion[]);
      setLoadState(r ? "loaded" : "error");
    });
  }, [isAuthenticated]);

  if (isLoading) return <div className="p-8">Loading...</div>;

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
  const fmtPct = (n: number) => `${(n * 100).toFixed(2)}%`;

  const totalValue =
    (report?.total_market_value ?? 0) + (accounts?.total_cash ?? report?.total_cash ?? 0);

  const gainChartData = report?.holdings.map((h) => ({
    ticker: h.ticker,
    gain: h.unrealized_gain,
    pct: h.unrealized_gain_pct,
  })).sort((a, b) => b.gain - a.gain) || [];

  const buildSimulatorUrl = () => {
    const trades = suggestions.map((s) => ({
      ticker: s.ticker,
      action: s.action,
      amount: Math.abs(s.suggested_change),
    }));
    return `/simulator?prefill=${encodeURIComponent(JSON.stringify(trades))}`;
  };

  return (
    <PageShell>
      <div className="mb-6">
        <p className="text-caption font-semibold tracking-widest text-text-muted uppercase mb-1">Performance</p>
        <h1 className="text-heading text-text-primary">Returns & Analysis</h1>
      </div>

      {loadState === "error" && (
        <div className="bg-accent-red-bg border border-accent-red/20 rounded-card p-6 text-center">
          <p className="text-sm text-accent-red font-medium">Failed to load performance data</p>
          <p className="text-xs text-accent-red/70 mt-1">Check your connection and try refreshing the page.</p>
        </div>
      )}

      {/* Summary cards */}
      {report && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
          <div className="bg-white px-4 py-3 rounded-card border border-surface-divider">
            <p className="text-caption text-text-muted">Portfolio Value</p>
            <p className="text-lg font-bold font-mono text-text-primary">{fmt(totalValue)}</p>
          </div>
          <div className="bg-white px-4 py-3 rounded-card border border-surface-divider">
            <p className="text-caption text-text-muted">Cost Basis</p>
            <p className="text-lg font-bold font-mono text-text-primary">{fmt(report.total_cost_basis)}</p>
          </div>
          <div className="bg-white px-4 py-3 rounded-card border border-surface-divider">
            <p className="text-caption text-text-muted">Total P&L</p>
            <p className={`text-lg font-bold font-mono ${report.total_unrealized_gain >= 0 ? "text-accent-green" : "text-accent-red"}`}>
              {fmt(report.total_unrealized_gain)} ({fmtPct(report.total_unrealized_gain_pct)})
            </p>
          </div>
          <div className="bg-white px-4 py-3 rounded-card border border-surface-divider">
            <p className="text-caption text-text-muted">Cash</p>
            <p className="text-lg font-bold font-mono text-text-primary">{fmt(accounts?.total_cash ?? report.total_cash)}</p>
          </div>
          <div className="bg-white px-4 py-3 rounded-card border border-surface-divider">
            <p className="text-caption text-text-muted">Dividend Income</p>
            <p className="text-lg font-bold font-mono text-accent-green">{fmt(report.dividend_income)}</p>
          </div>
        </div>
      )}

      {/* Gain/Loss bar chart */}
      {gainChartData.length > 0 && (
        <div className="bg-white rounded-card border border-surface-divider p-5 mb-6">
          <h3 className="text-subheading text-text-primary mb-3">Unrealized Gain/Loss by Holding</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={gainChartData}>
              <XAxis dataKey="ticker" tick={{ fontSize: 12, fill: "#7B95A8" }} />
              <YAxis tick={{ fontSize: 12, fill: "#7B95A8" }} tickFormatter={(v) => `$${v}`} />
              <Tooltip formatter={(value) => [fmt(value as number), "Gain/Loss"]} />
              <Bar dataKey="gain" radius={[4, 4, 0, 0]}>
                {gainChartData.map((entry, index) => (
                  <Cell key={index} fill={entry.gain >= 0 ? "#10B981" : "#EF4444"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Top Gainers */}
        {report && report.top_gainers.length > 0 && (
          <div className="bg-white rounded-card border border-surface-divider">
            <div className="px-5 py-3 border-b border-surface-divider">
              <h3 className="text-subheading text-text-primary">Top Gainers</h3>
            </div>
            <div className="divide-y divide-surface-divider">
              {report.top_gainers.map((h) => (
                <div key={h.ticker} className="px-5 py-2.5 flex justify-between">
                  <span className="font-semibold text-sm text-text-primary">{h.ticker}</span>
                  <span className="text-accent-green text-sm font-mono">{fmtPct(h.unrealized_gain_pct)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Top Losers */}
        {report && report.top_losers.length > 0 && (
          <div className="bg-white rounded-card border border-surface-divider">
            <div className="px-5 py-3 border-b border-surface-divider">
              <h3 className="text-subheading text-text-primary">Top Losers</h3>
            </div>
            <div className="divide-y divide-surface-divider">
              {report.top_losers.map((h) => (
                <div key={h.ticker} className="px-5 py-2.5 flex justify-between">
                  <span className="font-semibold text-sm text-text-primary">{h.ticker}</span>
                  <span className="text-accent-red text-sm font-mono">{fmtPct(h.unrealized_gain_pct)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Rebalance Suggestions */}
      {suggestions.length > 0 && (
        <div id="rebalance" className="bg-white rounded-card border border-surface-divider mb-6">
          <div className="px-5 py-3 border-b border-surface-divider flex items-center justify-between">
            <h3 className="text-subheading text-text-primary">Rebalance Suggestions</h3>
            <Link
              href={buildSimulatorUrl()}
              className="text-xs text-blue-steel hover:text-navy-mid font-medium"
            >
              Review in Simulator →
            </Link>
          </div>
          <div className="divide-y divide-surface-divider">
            {suggestions.map((s, i) => (
              <div key={i} className="px-5 py-3">
                <div className="flex justify-between items-center">
                  <div>
                    <span className={`inline-block px-2 py-0.5 rounded-chip text-xs font-medium mr-2 ${s.action === "buy" ? "bg-accent-green-bg text-accent-green" : "bg-accent-red-bg text-accent-red"}`}>
                      {s.action.toUpperCase()}
                    </span>
                    <span className="font-semibold text-sm text-text-primary">{s.ticker}</span>
                  </div>
                  <span className="font-medium text-sm font-mono text-text-primary">{fmt(Math.abs(s.suggested_change))}</span>
                </div>
                <p className="text-xs text-text-muted mt-1">{s.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dividends */}
      {dividends.length > 0 && (
        <div className="bg-white rounded-card border border-surface-divider">
          <div className="px-5 py-3 border-b border-surface-divider">
            <h3 className="text-subheading text-text-primary">Dividend Income</h3>
          </div>
          <div className="divide-y divide-surface-divider">
            {dividends.map((d) => (
              <div key={d.ticker} className="px-5 py-2.5 flex justify-between">
                <span className="font-semibold text-sm text-text-primary">{d.ticker}</span>
                <div className="text-right">
                  <span className="font-medium text-accent-green text-sm font-mono">{fmt(d.total_dividends)}</span>
                  <span className="text-xs text-text-muted ml-2">({d.payment_count} payments)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {loadState === "loaded" && !report && (
        <div className="bg-white rounded-card border border-surface-divider p-12 text-center">
          <p className="text-text-muted">Connect your brokerage to see performance data.</p>
        </div>
      )}
    </PageShell>
  );
}
