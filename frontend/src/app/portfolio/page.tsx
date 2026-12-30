"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api, type Holding } from "@/lib/api";
import Navbar from "@/components/Navbar";

export default function PortfolioPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [holdings, setHoldings] = useState<Holding[]>([]);

  useEffect(() => {
    if (!isAuthenticated) return;
    api.getHoldings().then(setHoldings).catch(() => {});
  }, [isAuthenticated]);

  if (isLoading) return <div className="p-8">Loading...</div>;

  const formatCurrency = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

  const formatPct = (n: number) => `${(n * 100).toFixed(2)}%`;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Portfolio</h1>

        {holdings.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm border p-12 text-center">
            <p className="text-gray-500">No holdings yet. Connect your brokerage to see your positions.</p>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm border overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ticker</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Qty</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Avg Cost</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Price</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Market Value</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Gain/Loss</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Style</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Cap</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sector</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {holdings.map((h) => (
                  <tr key={h.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium text-gray-900">{h.ticker}</td>
                    <td className="px-6 py-4 text-right text-gray-700">{h.quantity}</td>
                    <td className="px-6 py-4 text-right text-gray-700">{formatCurrency(h.avg_cost_basis)}</td>
                    <td className="px-6 py-4 text-right text-gray-700">{formatCurrency(h.current_price)}</td>
                    <td className="px-6 py-4 text-right text-gray-700">{formatCurrency(h.market_value)}</td>
                    <td className={`px-6 py-4 text-right font-medium ${
                      h.unrealized_gain >= 0 ? "text-green-600" : "text-red-600"
                    }`}>
                      {formatCurrency(h.unrealized_gain)} ({formatPct(h.unrealized_gain_pct)})
                    </td>
                    <td className="px-6 py-4 text-gray-500 capitalize">{h.style || "-"}</td>
                    <td className="px-6 py-4 text-gray-500 capitalize">{h.market_cap || "-"}</td>
                    <td className="px-6 py-4 text-gray-500 capitalize">{h.sector || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
