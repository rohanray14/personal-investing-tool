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
import Navbar from "@/components/Navbar";

type AllocationTab = "sector" | "style" | "cap";

export default function DashboardPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [accounts, setAccounts] = useState<AccountSummary | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [drift, setDrift] = useState<DriftReport | null>(null);
  const [health, setHealth] = useState<HealthScore | null>(null);
  const [allocTab, setAllocTab] = useState<AllocationTab>("sector");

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
      <div className="min-h-screen bg-cream-50">
        <Navbar />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="animate-pulse space-y-6">
            <div className="h-8 w-64 bg-sand-200 rounded" />
            <div className="h-80 bg-sand-100 rounded-2xl" />
          </div>
        </main>
      </div>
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
    if (score >= 80) return { text: "Healthy", bg: "bg-sage-100", color: "text-sage-500" };
    if (score >= 60) return { text: "Needs review", bg: "bg-amber-50", color: "text-amber-700" };
    return { text: "At risk", bg: "bg-red-50", color: "text-red-700" };
  };

  const scoreBarColor = (score: number, max: number) => {
    const pct = score / max;
    if (pct >= 0.8) return "bg-sage-500";
    if (pct >= 0.5) return "bg-amber-600";
    return "bg-red-500";
  };

  return (
    <div className="min-h-screen bg-cream-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <p className="text-xs font-semibold tracking-widest text-sage-500 uppercase mb-1">
            Dashboard
          </p>
          <h1 className="text-3xl font-bold text-forest-800 tracking-tight">
            Portfolio overview
          </h1>
          <p className="text-sm text-sand-400 mt-1">
            See what you own, how it&apos;s doing, and what needs attention.
          </p>
        </div>

        {/* Hero row: Portfolio value + Health */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 mb-5">
          {/* Portfolio Value Card */}
          <div className="lg:col-span-3 bg-forest-700 rounded-2xl p-6 text-white relative overflow-hidden min-h-[280px] flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                  <rect x="1" y="4" width="4" height="13" rx="1" fill="#B3C5B6" />
                  <rect x="7" y="1" width="4" height="16" rx="1" fill="#B3C5B6" />
                  <rect x="13" y="7" width="4" height="10" rx="1" fill="#B3C5B6" />
                </svg>
                <span className="text-sage-300 text-sm font-medium">Portfolio value</span>
              </div>
              <p className="text-4xl font-bold tracking-tight">
                {portfolio ? fmt(portfolio.total_market_value) : "--"}
              </p>
              {portfolio && (
                <div className="flex items-center gap-2 mt-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                      portfolio.total_unrealized_gain_pct >= 0
                        ? "bg-white/15 text-emerald-200"
                        : "bg-white/15 text-red-200"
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
                  <span className="text-sage-300 text-xs">all time</span>
                </div>
              )}
            </div>
            <p className="text-xs text-sage-300 mt-auto pt-4">Sample snapshot</p>
          </div>

          {/* Health Score Card */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-sand-200 p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                  <path d="M9 2L11 7H16L12 10.5L13.5 16L9 12.5L4.5 16L6 10.5L2 7H7L9 2Z" stroke="#B45309" strokeWidth="1.2" fill="none" />
                </svg>
                <span className="text-sm font-semibold text-forest-800">Portfolio health</span>
              </div>
              {health && (
                <span
                  className={`text-xs font-medium px-2.5 py-1 rounded-full ${healthLabel(health.overall_score).bg} ${healthLabel(health.overall_score).color}`}
                >
                  {healthLabel(health.overall_score).text}
                </span>
              )}
            </div>

            <div className="mb-3">
              <span className="text-5xl font-bold text-forest-800">
                {health ? health.overall_score : "--"}
              </span>
              <span className="text-lg text-sand-400 ml-1">/ 100</span>
            </div>

            {health && (
              <div className="w-full bg-sand-100 rounded-full h-2 mb-4">
                <div
                  className={`h-2 rounded-full ${scoreBarColor(health.overall_score, 100)}`}
                  style={{ width: `${health.overall_score}%` }}
                />
              </div>
            )}

            {/* Drift Alert */}
            {drift && drift.needs_rebalance && (
              <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 mb-4">
                <div className="flex items-start gap-2">
                  <svg className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" viewBox="0 0 16 16" fill="none">
                    <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.2" />
                    <path d="M8 5V9M8 11V11.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                  </svg>
                  <div>
                    <p className="text-sm font-medium text-amber-700">Allocation drift detected</p>
                    <p className="text-xs text-amber-600">
                      Maximum drift from target: <span className="font-semibold">{fmtPct(drift.max_drift)}</span>.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <a
              href="/performance"
              className="text-sm font-medium text-forest-700 hover:text-forest-800 inline-flex items-center gap-1 mt-auto"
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
          <div className="bg-white rounded-2xl border border-sand-200 p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-sage-100 flex items-center justify-center">
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                  <path d="M5 13L9 5L13 9" stroke="#6B8F72" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <span className="text-sm text-sand-400">Unrealized P&L</span>
            </div>
            <p
              className={`text-2xl font-bold ${
                portfolio && portfolio.total_unrealized_gain >= 0 ? "text-sage-500" : "text-red-600"
              }`}
            >
              {portfolio
                ? `${portfolio.total_unrealized_gain >= 0 ? "+" : ""}${fmt(portfolio.total_unrealized_gain)}`
                : "--"}
            </p>
            {portfolio && (
              <p
                className={`text-sm mt-0.5 ${
                  portfolio.total_unrealized_gain_pct >= 0 ? "text-sage-500" : "text-red-500"
                }`}
              >
                {portfolio.total_unrealized_gain_pct >= 0 ? "+" : ""}
                {fmtPct(portfolio.total_unrealized_gain_pct)}
              </p>
            )}
          </div>

          {/* Available Cash */}
          <div className="bg-white rounded-2xl border border-sand-200 p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-sand-100 flex items-center justify-center">
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                  <rect x="3" y="5" width="12" height="9" rx="1.5" stroke="#B8A67E" strokeWidth="1.2" fill="none" />
                  <path d="M3 8H15" stroke="#B8A67E" strokeWidth="1.2" />
                </svg>
              </div>
              <span className="text-sm text-sand-400">Available cash</span>
            </div>
            <p className="text-2xl font-bold text-forest-800">
              {accounts ? fmt(accounts.total_cash) : "--"}
            </p>
            <p className="text-sm text-sand-400 mt-0.5">Cash balance</p>
          </div>

          {/* Holdings */}
          <div className="bg-white rounded-2xl border border-sand-200 p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-sage-100 flex items-center justify-center">
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                  <path d="M4 5H14M4 9H14M4 13H10" stroke="#6B8F72" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
              </div>
              <span className="text-sm text-sand-400">Holdings</span>
            </div>
            <p className="text-2xl font-bold text-forest-800">
              {portfolio ? portfolio.holdings_count : "--"}
            </p>
            <p className="text-sm text-sand-400 mt-0.5">Positions in portfolio</p>
          </div>
        </div>

        {/* Bottom Row: Allocation + Health Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Allocation Card */}
          <div className="bg-white rounded-2xl border border-sand-200 p-6">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-lg font-bold text-forest-800">Allocation</h3>
              <div className="flex rounded-lg border border-sand-200 overflow-hidden">
                {(["sector", "style", "cap"] as AllocationTab[]).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setAllocTab(tab)}
                    className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                      allocTab === tab
                        ? "bg-white text-forest-800 shadow-sm"
                        : "bg-sand-100/50 text-sand-400 hover:text-forest-700"
                    }`}
                  >
                    {tab === "cap" ? "Market cap" : tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-sand-400 mb-5">Illustrative weights by category.</p>

            <div className="space-y-3">
              {sortedAllocation.map((item) => (
                <div key={item.name} className="flex items-center gap-3">
                  <span className="text-sm text-forest-800 w-28 shrink-0 truncate">
                    {item.name}
                  </span>
                  <div className="flex-1 bg-sand-100 rounded-full h-2.5">
                    <div
                      className="bg-forest-600 h-2.5 rounded-full transition-all duration-300"
                      style={{ width: `${(item.value / maxAllocation) * 100}%` }}
                    />
                  </div>
                  <span className="text-sm font-semibold text-forest-800 w-10 text-right">
                    {item.value}%
                  </span>
                </div>
              ))}
              {sortedAllocation.length === 0 && (
                <p className="text-sm text-sand-400">No allocation data yet</p>
              )}
            </div>
          </div>

          {/* Health Score Breakdown */}
          <div className="bg-white rounded-2xl border border-sand-200 p-6">
            <h3 className="text-lg font-bold text-forest-800 mb-1">Health score breakdown</h3>
            <p className="text-xs text-sand-400 mb-5">Four factors, each worth up to 25 points.</p>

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
                              <path d="M6 2L10 10H2L6 2Z" stroke="#B45309" strokeWidth="1" fill="none" />
                            </svg>
                          )}
                          <span
                            className={`text-sm font-medium ${
                              isWarning ? "text-amber-700" : "text-forest-800"
                            }`}
                          >
                            {d.check.charAt(0).toUpperCase() + d.check.slice(1).replace(/_/g, " ")}
                          </span>
                        </div>
                        <span className="text-sm font-semibold text-forest-800">
                          {d.score} <span className="text-sand-400 font-normal">/ 25</span>
                        </span>
                      </div>
                      <div className="w-full bg-sand-100 rounded-full h-2">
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
              <p className="text-sm text-sand-400">No health data yet</p>
            )}
          </div>
        </div>

        {/* Connect CTA (when no accounts) */}
        {(!accounts || accounts.accounts.length === 0) && (
          <div className="mt-8 bg-white rounded-2xl border border-sand-200 p-12 text-center">
            <div className="w-14 h-14 bg-sage-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M12 5V19M5 12H19" stroke="#6B8F72" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-forest-800 mb-2">Connect your brokerage</h3>
            <p className="text-sm text-sand-400 mb-5">Link your Schwab account to get started.</p>
            <a
              href="/settings"
              className="inline-flex px-5 py-2.5 bg-forest-700 text-white text-sm font-medium rounded-xl hover:bg-forest-800 transition-colors"
            >
              Go to Settings
            </a>
          </div>
        )}
      </main>
    </div>
  );
}
