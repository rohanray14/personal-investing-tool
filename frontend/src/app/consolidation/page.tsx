"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  api,
  type ConsolidatedPosition,
  type OverlapItem,
  type FeeAnalysis,
} from "@/lib/api";
import Navbar from "@/components/Navbar";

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
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Portfolio Consolidation</h1>

        <div className="border-b border-gray-200 mb-6">
          <div className="flex space-x-8">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={`pb-3 text-sm font-medium border-b-2 ${
                  activeTab === t.key
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700"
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
              <div className="bg-white rounded-lg shadow-sm border p-12 text-center">
                <p className="text-gray-500">No holdings found across accounts.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {positions.map((p) => (
                  <div key={p.ticker} className="bg-white rounded-lg shadow-sm border p-5">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h3 className="font-bold text-lg">{p.ticker}</h3>
                        <div className="flex gap-2 mt-1">
                          {p.style && <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded capitalize">{p.style}</span>}
                          {p.market_cap && <span className="text-xs bg-purple-100 text-purple-800 px-2 py-0.5 rounded capitalize">{p.market_cap}</span>}
                          {p.sector && <span className="text-xs bg-gray-100 text-gray-800 px-2 py-0.5 rounded capitalize">{p.sector}</span>}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-lg">{fmt(p.total_market_value)}</p>
                        <p className={`text-sm ${p.unrealized_gain >= 0 ? "text-green-600" : "text-red-600"}`}>
                          {fmt(p.unrealized_gain)} ({fmtPct(p.unrealized_gain_pct)})
                        </p>
                        <p className="text-xs text-gray-400">{fmtPct(p.weight_pct)} of portfolio</p>
                      </div>
                    </div>
                    {p.accounts.length > 1 && (
                      <div className="border-t pt-3">
                        <p className="text-xs text-gray-500 mb-2">Held in {p.accounts.length} accounts:</p>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                          {p.accounts.map((a, i) => (
                            <div key={i} className="text-xs bg-gray-50 rounded p-2">
                              <p className="font-medium capitalize">{a.account_type.replace("_", " ")}</p>
                              <p>{a.quantity} shares &middot; {fmt(a.market_value)}</p>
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
              <div className="bg-white rounded-lg shadow-sm border p-12 text-center">
                <p className="text-gray-500">No overlapping positions detected. Your accounts are well-organized.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {overlaps.map((o) => (
                  <div key={o.ticker} className="bg-white rounded-lg shadow-sm border p-5">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h3 className="font-bold">{o.ticker}</h3>
                        <p className="text-sm text-gray-500">In {o.account_count} accounts</p>
                      </div>
                      <p className="font-bold">{fmt(o.total_market_value)}</p>
                    </div>
                    <div className="bg-blue-50 rounded p-3">
                      <p className="text-sm text-blue-800">{o.suggestion}</p>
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
                <div className="bg-white rounded-lg shadow-sm border p-6 mb-6">
                  <p className="text-sm text-gray-500">Estimated Annual Fees</p>
                  <p className="text-3xl font-bold text-gray-900">{fmt(fees.total_estimated_annual_fees)}</p>
                </div>
                <div className="bg-white rounded-lg shadow-sm border overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Account</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Value</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Fee Rate</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Annual Fee</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {fees.accounts.map((a) => (
                        <tr key={a.account_id}>
                          <td className="px-4 py-3 font-medium">{a.account_name || a.account_id.slice(0, 8)}</td>
                          <td className="px-4 py-3 capitalize">{a.account_type.replace("_", " ")}</td>
                          <td className="px-4 py-3 text-right">{fmt(a.total_value)}</td>
                          <td className="px-4 py-3 text-right">{(a.estimated_fee_rate * 100).toFixed(2)}%</td>
                          <td className="px-4 py-3 text-right font-medium">{fmt(a.estimated_annual_fee)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="bg-white rounded-lg shadow-sm border p-12 text-center">
                <p className="text-gray-500">No accounts found for fee analysis.</p>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
