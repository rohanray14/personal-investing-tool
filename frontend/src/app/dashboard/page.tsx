"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  api,
  type AccountSummary,
  type PortfolioSummary,
  type DriftReport,
  type HealthScore,
} from "@/lib/api";
import PageShell from "@/components/PageShell";
import ChatPanel from "@/components/ChatPanel";

type AllocationTab = "sector" | "style" | "cap";

export default function DashboardPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [accounts, setAccounts] = useState<AccountSummary | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [drift, setDrift] = useState<DriftReport | null>(null);
  const [health, setHealth] = useState<HealthScore | null>(null);
  const [allocTab, setAllocTab] = useState<AllocationTab>("sector");
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    Promise.all([
      api.getAccounts().catch(() => null),
      api.getPortfolioSummary().catch(() => null),
      api.getDrift().catch(() => null),
      api.getHealthScore().catch(() => null),
    ]).then(([a, p, d, h]) => {
      if (a) setAccounts(a);
      if (p) setPortfolio(p);
      if (d) setDrift(d);
      if (h) setHealth(h);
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

  const getAllocationData = (): Record<string, number> => {
    if (!portfolio) return {};
    if (allocTab === "sector") return portfolio.sector_breakdown;
    if (allocTab === "style") return portfolio.style_breakdown;
    return portfolio.cap_breakdown;
  };

  const allocationData = getAllocationData();
  const sortedAllocation = Object.entries(allocationData)
    .map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1).replace(/_/g, " "),
      value: Math.round(value * 10000) / 100,
    }))
    .sort((a, b) => b.value - a.value);

  const maxAllocation = sortedAllocation.length > 0 ? sortedAllocation[0].value : 100;

  const healthLabel = (score: number) => {
    if (score >= 80) return { text: "Healthy", bg: "bg-accent-green-bg", color: "text-accent-green" };
    if (score >= 60) return { text: "Needs review", bg: "bg-accent-amber-bg", color: "text-accent-amber" };
    return { text: "At risk", bg: "bg-accent-red-bg", color: "text-accent-red" };
  };

  const scoreBarColor = (score: number, max: number) => {
    const pct = score / max;
    if (pct >= 0.8) return "bg-accent-green";
    if (pct >= 0.5) return "bg-accent-amber";
    return "bg-accent-red";
  };

  return (
    <PageShell>
      {/* Header */}
      <div className="mb-8">
        <p className="text-caption font-semibold tracking-widest text-text-muted uppercase mb-1">
          Dashboard
        </p>
        <h1 className="text-display text-text-primary">Portfolio overview</h1>
        <p className="text-body text-text-muted mt-1">
          See what you own, how it&apos;s doing, and what needs attention.
        </p>
      </div>

      {/* Hero row: Portfolio value + Health */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 mb-5">
        {/* Portfolio Value Card */}
        <div className="lg:col-span-3 bg-navy rounded-card p-6 text-white relative overflow-hidden min-h-[260px] flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <rect x="1" y="4" width="4" height="13" rx="1" fill="#4A90B8" opacity="0.6" />
                <rect x="7" y="1" width="4" height="16" rx="1" fill="#4A90B8" opacity="0.6" />
                <rect x="13" y="7" width="4" height="10" rx="1" fill="#4A90B8" opacity="0.6" />
              </svg>
              <span className="text-blue-pale text-sm font-medium">Portfolio value</span>
            </div>
            <p className="text-4xl font-extrabold tracking-tight font-mono">
              {portfolio ? fmt(portfolio.total_market_value) : "--"}
            </p>
            {portfolio && (
              <div className="flex items-center gap-2 mt-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-chip text-xs font-medium ${
                    portfolio.total_unrealized_gain_pct >= 0
                      ? "bg-white/15 text-accent-green"
                      : "bg-white/15 text-accent-red"
                  }`}
                >
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path
                      d={portfolio.total_unrealized_gain_pct >= 0 ? "M5 2L8 6H2L5 2Z" : "M5 8L2 4H8L5 8Z"}
                      fill="currentColor"
                    />
                  </svg>
                  {portfolio.total_unrealized_gain_pct >= 0 ? "+" : ""}
                  {fmtPct(portfolio.total_unrealized_gain_pct)}
                </span>
                <span className="text-blue-pale text-xs">all time</span>
              </div>
            )}
          </div>
          <p className="text-xs text-blue-pale/60 mt-auto pt-4">Sample snapshot</p>
        </div>

        {/* Health Score Card */}
        <div className="lg:col-span-2 bg-white rounded-card border border-surface-divider p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <span className="text-subheading text-text-primary">Portfolio health</span>
            {health && (
              <span
                className={`text-xs font-medium px-2.5 py-1 rounded-chip ${healthLabel(health.overall_score).bg} ${healthLabel(health.overall_score).color}`}
              >
                {healthLabel(health.overall_score).text}
              </span>
            )}
          </div>

          <div className="mb-3">
            <span className="text-5xl font-extrabold text-text-primary font-mono">
              {health ? health.overall_score : "--"}
            </span>
            <span className="text-lg text-text-muted ml-1">/ 100</span>
          </div>

          {health && (
            <div className="w-full bg-surface-fog rounded-full h-2 mb-4">
              <div
                className={`h-2 rounded-full ${scoreBarColor(health.overall_score, 100)}`}
                style={{ width: `${health.overall_score}%` }}
              />
            </div>
          )}

          {/* Drift Alert */}
          {drift && drift.needs_rebalance && (
            <a href="/drift" className="block bg-accent-amber-bg border border-accent-amber/20 rounded-btn px-4 py-3 mb-4 hover:border-accent-amber/40 transition-colors">
              <div className="flex items-start gap-2">
                <svg className="w-4 h-4 text-accent-amber mt-0.5 shrink-0" viewBox="0 0 16 16" fill="none">
                  <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.2" />
                  <path d="M8 5V9M8 11V11.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
                <div>
                  <p className="text-sm font-medium text-accent-amber">Allocation drift detected</p>
                  <p className="text-xs text-accent-amber/80">
                    Maximum drift from target: <span className="font-semibold font-mono">{fmtPct(drift.max_drift)}</span>. Click to view details.
                  </p>
                </div>
              </div>
            </a>
          )}

          <a
            href="/performance"
            className="text-sm font-medium text-blue-steel hover:text-navy-mid inline-flex items-center gap-1 mt-auto"
          >
            See score breakdown
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M5 3L9 7L5 11" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </a>
        </div>
      </div>

      {/* Stat Cards Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-5">
        {/* Unrealized P&L */}
        <div className="bg-white rounded-card border border-surface-divider p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-btn bg-accent-green-bg flex items-center justify-center">
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path d="M5 13L9 5L13 9" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <span className="text-sm text-text-muted">Unrealized P&L</span>
          </div>
          <p
            className={`text-2xl font-bold font-mono ${
              portfolio && portfolio.total_unrealized_gain >= 0 ? "text-accent-green" : "text-accent-red"
            }`}
          >
            {portfolio
              ? `${portfolio.total_unrealized_gain >= 0 ? "+" : ""}${fmt(portfolio.total_unrealized_gain)}`
              : "--"}
          </p>
          {portfolio && (
            <p
              className={`text-sm font-mono mt-0.5 ${
                portfolio.total_unrealized_gain_pct >= 0 ? "text-accent-green" : "text-accent-red"
              }`}
            >
              {portfolio.total_unrealized_gain_pct >= 0 ? "+" : ""}
              {fmtPct(portfolio.total_unrealized_gain_pct)}
            </p>
          )}
        </div>

        {/* Available Cash */}
        <div className="bg-white rounded-card border border-surface-divider p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-btn bg-surface-fog flex items-center justify-center">
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <rect x="3" y="5" width="12" height="9" rx="1.5" stroke="#4A90B8" strokeWidth="1.2" fill="none" />
                <path d="M3 8H15" stroke="#4A90B8" strokeWidth="1.2" />
              </svg>
            </div>
            <span className="text-sm text-text-muted">Available cash</span>
          </div>
          <p className="text-2xl font-bold text-text-primary font-mono">
            {accounts ? fmt(accounts.total_cash) : "--"}
          </p>
          <p className="text-sm text-text-muted mt-0.5">Cash balance</p>
        </div>

        {/* Holdings */}
        <div className="bg-white rounded-card border border-surface-divider p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-btn bg-surface-fog flex items-center justify-center">
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path d="M4 5H14M4 9H14M4 13H10" stroke="#4A90B8" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
            </div>
            <span className="text-sm text-text-muted">Holdings</span>
          </div>
          <p className="text-2xl font-bold text-text-primary font-mono">
            {portfolio ? portfolio.holdings_count : "--"}
          </p>
          <p className="text-sm text-text-muted mt-0.5">Positions in portfolio</p>
        </div>
      </div>

      {/* Bottom Row: Allocation + Health Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Allocation Card */}
        <div className="bg-white rounded-card border border-surface-divider p-6">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-subheading text-text-primary">Allocation</h3>
            <div className="flex rounded-btn border border-surface-divider overflow-hidden">
              {(["sector", "style", "cap"] as AllocationTab[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setAllocTab(tab)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                    allocTab === tab
                      ? "bg-white text-text-primary shadow-sm"
                      : "bg-surface-fog/50 text-text-muted hover:text-text-secondary"
                  }`}
                >
                  {tab === "cap" ? "Market cap" : tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <p className="text-caption text-text-muted mb-5">Illustrative weights by category.</p>

          <div className="space-y-3">
            {sortedAllocation.map((item) => (
              <div key={item.name} className="flex items-center gap-3">
                <span className="text-sm text-text-primary w-28 shrink-0 truncate">
                  {item.name}
                </span>
                <div className="flex-1 bg-surface-fog rounded-full h-2.5">
                  <div
                    className="bg-blue-steel h-2.5 rounded-full transition-all duration-300"
                    style={{ width: `${(item.value / maxAllocation) * 100}%` }}
                  />
                </div>
                <span className="text-sm font-semibold text-text-primary font-mono w-12 text-right">
                  {item.value}%
                </span>
              </div>
            ))}
            {sortedAllocation.length === 0 && (
              <p className="text-sm text-text-muted">No allocation data yet</p>
            )}
          </div>
        </div>

        {/* Health Score Breakdown */}
        <div className="bg-white rounded-card border border-surface-divider p-6">
          <h3 className="text-subheading text-text-primary mb-1">Health score breakdown</h3>
          <p className="text-caption text-text-muted mb-5">Four factors, each worth up to 25 points.</p>

          {health && health.details.length > 0 ? (
            <div className="space-y-4">
              {health.details.map((d) => {
                const isWarning = d.score < 15;
                return (
                  <div key={d.check}>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        {isWarning && (
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                            <path d="M6 2L10 10H2L6 2Z" stroke="#F59E0B" strokeWidth="1" fill="none" />
                          </svg>
                        )}
                        <span
                          className={`text-sm font-medium ${
                            isWarning ? "text-accent-amber" : "text-text-primary"
                          }`}
                        >
                          {d.check.charAt(0).toUpperCase() + d.check.slice(1).replace(/_/g, " ")}
                        </span>
                      </div>
                      <span className="text-sm font-semibold text-text-primary font-mono">
                        {d.score} <span className="text-text-muted font-normal">/ 25</span>
                      </span>
                    </div>
                    <div className="w-full bg-surface-fog rounded-full h-2">
                      <div
                        className={`h-2 rounded-full transition-all duration-300 ${scoreBarColor(d.score, 25)}`}
                        style={{ width: `${(d.score / 25) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-text-muted">No health data yet</p>
          )}
        </div>
      </div>

      {/* Connect CTA (when no accounts) */}
      {(!accounts || accounts.accounts.length === 0) && (
        <div className="mt-8 bg-white rounded-card border border-surface-divider p-12 text-center">
          <div className="w-14 h-14 bg-surface-fog rounded-card flex items-center justify-center mx-auto mb-4">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path d="M12 5V19M5 12H19" stroke="#4A90B8" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <h3 className="text-subheading text-text-primary mb-2">Connect your brokerage</h3>
          <p className="text-sm text-text-muted mb-5">Link your Schwab account to get started.</p>
          <a
            href="/settings"
            className="inline-flex px-5 py-2.5 bg-navy text-white text-sm font-semibold rounded-btn hover:bg-navy-mid transition-colors"
          >
            Go to Settings
          </a>
        </div>
      )}

      {/* Chat FAB */}
      <button
        onClick={() => setChatOpen(true)}
        className={`fixed bottom-6 right-6 w-14 h-14 bg-navy text-white rounded-card shadow-lg hover:bg-navy-mid hover:shadow-xl transition-all flex items-center justify-center z-40 ${chatOpen ? "hidden" : ""}`}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2C6.5 2 2 6.5 2 12c0 2 .6 3.9 1.7 5.4L2 22l4.6-1.7C8.1 21.4 10 22 12 22c5.5 0 10-4.5 10-10S17.5 2 12 2z"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
          />
          <path d="M8 10H16M8 14H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {/* Chat Panel */}
      <ChatPanel isOpen={chatOpen} onClose={() => setChatOpen(false)} />
    </PageShell>
  );
}
