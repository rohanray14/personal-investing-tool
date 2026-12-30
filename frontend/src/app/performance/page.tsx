"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  api,
  type PerformanceReport,
  type DividendSummary,
  type RebalanceSuggestion,
} from "@/lib/api";
import Navbar from "@/components/Navbar";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

export default function PerformancePage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [dividends, setDividends] = useState<DividendSummary[]>([]);
  const [suggestions, setSuggestions] = useState<RebalanceSuggestion[]>([]);

  useEffect(() => {
    if (!isAuthenticated) return;
    Promise.all([
      api.getPerformanceReport().catch(() => null),
      api.getDividends().catch(() => []),
      api.getRebalanceSuggestions().catch(() => []),
    ]).then(([r, d, s]) => {
      if (r) setReport(r);
      setDividends(d as DividendSummary[]);
      setSuggestions(s as RebalanceSuggestion[]);
    });
  }, [isAuthenticated]);

  if (isLoading) return <div className="p-8">Loading...</div>;

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
  const fmtPct = (n: number) => `${(n * 100).toFixed(2)}%`;

  const gainChartData = report?.holdings.map((h) => ({
    ticker: h.ticker,
    gain: h.unrealized_gain,
    pct: h.unrealized_gain_pct,
  })).sort((a, b) => b.gain - a.gain) || [];

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Performance</h1>

        {/* Summary cards */}
        {report && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
            <div className="bg-white p-4 rounded-lg shadow-sm border">
              <p className="text-xs text-gray-500">Portfolio Value</p>
              <p className="text-lg font-bold">{fmt(report.total_portfolio_value)}</p>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border">
              <p className="text-xs text-gray-500">Cost Basis</p>
              <p className="text-lg font-bold">{fmt(report.total_cost_basis)}</p>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border">
              <p className="text-xs text-gray-500">Total P&L</p>
              <p className={`text-lg font-bold ${report.total_unrealized_gain >= 0 ? "text-green-600" : "text-red-600"}`}>
                {fmt(report.total_unrealized_gain)} ({fmtPct(report.total_unrealized_gain_pct)})
              </p>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border">
              <p className="text-xs text-gray-500">Cash</p>
              <p className="text-lg font-bold">{fmt(report.total_cash)}</p>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border">
              <p className="text-xs text-gray-500">Dividend Income</p>
              <p className="text-lg font-bold text-green-600">{fmt(report.dividend_income)}</p>
            </div>
          </div>
        )}

        {/* Gain/Loss bar chart */}
        {gainChartData.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border p-6 mb-8">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Unrealized Gain/Loss by Holding</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={gainChartData}>
                <XAxis dataKey="ticker" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `$${v}`} />
                <Tooltip
                  formatter={(value) => [fmt(value as number), "Gain/Loss"]}
                />
                <Bar dataKey="gain">
                  {gainChartData.map((entry, index) => (
                    <Cell key={index} fill={entry.gain >= 0 ? "#10B981" : "#EF4444"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
          {/* Top Gainers */}
          {report && report.top_gainers.length > 0 && (
            <div className="bg-white rounded-lg shadow-sm border">
              <div className="px-6 py-4 border-b">
                <h3 className="font-medium text-gray-900">Top Gainers</h3>
              </div>
              <div className="divide-y">
                {report.top_gainers.map((h) => (
                  <div key={h.ticker} className="px-6 py-3 flex justify-between">
                    <span className="font-medium">{h.ticker}</span>
                    <span className="text-green-600">{fmtPct(h.unrealized_gain_pct)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Top Losers */}
          {report && report.top_losers.length > 0 && (
            <div className="bg-white rounded-lg shadow-sm border">
              <div className="px-6 py-4 border-b">
                <h3 className="font-medium text-gray-900">Top Losers</h3>
              </div>
              <div className="divide-y">
                {report.top_losers.map((h) => (
                  <div key={h.ticker} className="px-6 py-3 flex justify-between">
                    <span className="font-medium">{h.ticker}</span>
                    <span className="text-red-600">{fmtPct(h.unrealized_gain_pct)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Rebalance Suggestions */}
        {suggestions.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border mb-8">
            <div className="px-6 py-4 border-b">
              <h3 className="font-medium text-gray-900">Rebalance Suggestions</h3>
            </div>
            <div className="divide-y">
              {suggestions.map((s, i) => (
                <div key={i} className="px-6 py-4">
                  <div className="flex justify-between items-center">
                    <div>
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium mr-2 ${s.action === "buy" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                        {s.action.toUpperCase()}
                      </span>
                      <span className="font-medium">{s.ticker}</span>
                    </div>
                    <span className="font-medium">{fmt(Math.abs(s.suggested_change))}</span>
                  </div>
                  <p className="text-sm text-gray-500 mt-1">{s.reason}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Dividends */}
        {dividends.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border">
            <div className="px-6 py-4 border-b">
              <h3 className="font-medium text-gray-900">Dividend Income</h3>
            </div>
            <div className="divide-y">
              {dividends.map((d) => (
                <div key={d.ticker} className="px-6 py-3 flex justify-between">
                  <span className="font-medium">{d.ticker}</span>
                  <div className="text-right">
                    <span className="font-medium text-green-600">{fmt(d.total_dividends)}</span>
                    <span className="text-xs text-gray-400 ml-2">({d.payment_count} payments)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!report && (
          <div className="bg-white rounded-lg shadow-sm border p-12 text-center">
            <p className="text-gray-500">Connect your brokerage to see performance data.</p>
          </div>
        )}
      </main>
    </div>
  );
}
