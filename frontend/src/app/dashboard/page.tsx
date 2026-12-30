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
import AllocationChart from "@/components/AllocationChart";

export default function DashboardPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [accounts, setAccounts] = useState<AccountSummary | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [drift, setDrift] = useState<DriftReport | null>(null);
  const [health, setHealth] = useState<HealthScore | null>(null);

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

  if (isLoading) return <div className="p-8">Loading...</div>;

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
  const fmtPct = (n: number) => `${(n * 100).toFixed(2)}%`;

  const scoreColor = (s: number) => {
    if (s >= 75) return "text-green-600";
    if (s >= 50) return "text-yellow-600";
    return "text-red-600";
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Dashboard</h1>

        {/* Top stats */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
          <div className="bg-white p-5 rounded-lg shadow-sm border">
            <p className="text-xs text-gray-500 uppercase tracking-wide">Portfolio Value</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {portfolio ? fmt(portfolio.total_market_value) : "--"}
            </p>
          </div>
          <div className="bg-white p-5 rounded-lg shadow-sm border">
            <p className="text-xs text-gray-500 uppercase tracking-wide">Unrealized P&L</p>
            <p className={`text-2xl font-bold mt-1 ${portfolio && portfolio.total_unrealized_gain >= 0 ? "text-green-600" : "text-red-600"}`}>
              {portfolio ? fmt(portfolio.total_unrealized_gain) : "--"}
            </p>
            {portfolio && (
              <p className={`text-xs ${portfolio.total_unrealized_gain_pct >= 0 ? "text-green-600" : "text-red-600"}`}>
                {fmtPct(portfolio.total_unrealized_gain_pct)}
              </p>
            )}
          </div>
          <div className="bg-white p-5 rounded-lg shadow-sm border">
            <p className="text-xs text-gray-500 uppercase tracking-wide">Cash</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {accounts ? fmt(accounts.total_cash) : "--"}
            </p>
          </div>
          <div className="bg-white p-5 rounded-lg shadow-sm border">
            <p className="text-xs text-gray-500 uppercase tracking-wide">Holdings</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {portfolio ? portfolio.holdings_count : "--"}
            </p>
          </div>
          <div className="bg-white p-5 rounded-lg shadow-sm border">
            <p className="text-xs text-gray-500 uppercase tracking-wide">Health Score</p>
            <p className={`text-2xl font-bold mt-1 ${health ? scoreColor(health.overall_score) : ""}`}>
              {health ? `${health.overall_score}/100` : "--"}
            </p>
            {health && (
              <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                <div
                  className={`h-2 rounded-full ${health.overall_score >= 75 ? "bg-green-500" : health.overall_score >= 50 ? "bg-yellow-500" : "bg-red-500"}`}
                  style={{ width: `${health.overall_score}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Drift alert */}
        {drift && drift.needs_rebalance && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-8">
            <p className="text-sm font-medium text-yellow-800">
              Portfolio drift detected: max drift is {fmtPct(drift.max_drift)}. Consider rebalancing.
            </p>
          </div>
        )}

        {/* Allocation Charts */}
        {portfolio && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <AllocationChart data={portfolio.style_breakdown} title="Style Breakdown" />
            <AllocationChart data={portfolio.cap_breakdown} title="Market Cap" />
            <AllocationChart data={portfolio.sector_breakdown} title="Sectors" />
          </div>
        )}

        {/* Health Score Details */}
        {health && health.details.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border p-6 mb-8">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Health Score Breakdown</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {health.details.map((d) => (
                <div key={d.check} className="text-center">
                  <p className={`text-2xl font-bold ${d.score >= 20 ? "text-green-600" : d.score >= 15 ? "text-yellow-600" : "text-red-600"}`}>
                    {d.score}/25
                  </p>
                  <p className="text-sm text-gray-500 capitalize">{d.check}</p>
                  <p className="text-xs text-gray-400">{d.note}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Accounts */}
        {accounts && accounts.accounts.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border">
            <div className="px-6 py-4 border-b">
              <h3 className="text-lg font-medium text-gray-900">Accounts</h3>
            </div>
            <div className="divide-y">
              {accounts.accounts.map((acct) => (
                <div key={acct.id} className="px-6 py-4 flex justify-between items-center">
                  <div>
                    <p className="font-medium text-gray-900">
                      {acct.account_name || acct.account_type.replace("_", " ").toUpperCase()}
                    </p>
                    <p className="text-sm text-gray-500">{acct.broker_account_id}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-gray-900">{fmt(acct.total_value)}</p>
                    <p className="text-sm text-gray-500">Cash: {fmt(acct.cash_balance)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {(!accounts || accounts.accounts.length === 0) && (
          <div className="bg-white rounded-lg shadow-sm border p-12 text-center">
            <h3 className="text-lg font-medium text-gray-900 mb-2">Connect your brokerage</h3>
            <p className="text-gray-500 mb-4">Link your Schwab account to get started.</p>
            <a href="/settings" className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 inline-block">
              Go to Settings
            </a>
          </div>
        )}
      </main>
    </div>
  );
}
