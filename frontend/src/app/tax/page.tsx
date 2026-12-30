"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  api,
  type LTCGCountdown,
  type TaxLossCandidate,
  type TaxImpactPreview,
} from "@/lib/api";
import Navbar from "@/components/Navbar";

export default function TaxPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [countdowns, setCountdowns] = useState<LTCGCountdown[]>([]);
  const [candidates, setCandidates] = useState<TaxLossCandidate[]>([]);
  const [preview, setPreview] = useState<TaxImpactPreview | null>(null);
  const [previewTicker, setPreviewTicker] = useState("");
  const [previewQty, setPreviewQty] = useState("");
  const [previewPrice, setPreviewPrice] = useState("");
  const [activeTab, setActiveTab] = useState<"ltcg" | "tlh" | "preview">("ltcg");

  useEffect(() => {
    if (!isAuthenticated) return;
    Promise.all([
      api.getLTCGCountdowns().catch(() => []),
      api.getTaxLossCandidates().catch(() => []),
    ]).then(([c, t]) => {
      setCountdowns(c as LTCGCountdown[]);
      setCandidates(t as TaxLossCandidate[]);
    });
  }, [isAuthenticated]);

  const handlePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewTicker || !previewQty || !previewPrice) return;
    const result = await api.previewTaxImpact({
      ticker: previewTicker.toUpperCase(),
      quantity: parseFloat(previewQty),
      current_price: parseFloat(previewPrice),
    });
    setPreview(result);
  };

  if (isLoading) return <div className="p-8">Loading...</div>;

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

  const tabs = [
    { key: "ltcg" as const, label: "LTCG Countdown" },
    { key: "tlh" as const, label: "Tax Loss Harvesting" },
    { key: "preview" as const, label: "Tax Impact Preview" },
  ];

  const approachingLTCG = countdowns.filter(
    (c) => !c.is_long_term && c.days_until_long_term <= 60
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Tax Strategy</h1>

        {/* Tabs */}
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

        {/* LTCG Countdown */}
        {activeTab === "ltcg" && (
          <>
            {approachingLTCG.length > 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
                <p className="text-sm font-medium text-yellow-800">
                  {approachingLTCG.length} lot(s) approaching long-term status within 60 days. Consider holding to reduce tax rate.
                </p>
              </div>
            )}

            {countdowns.length === 0 ? (
              <div className="bg-white rounded-lg shadow-sm border p-12 text-center">
                <p className="text-gray-500">No tax lots found. Connect your brokerage and sync data.</p>
              </div>
            ) : (
              <div className="bg-white rounded-lg shadow-sm border overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ticker</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Qty</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Cost Basis</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Acquired</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Days Held</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Days to LT</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Unrealized</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {countdowns.map((c) => (
                      <tr key={c.lot_id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium">{c.ticker}</td>
                        <td className="px-4 py-3 text-right">{c.quantity}</td>
                        <td className="px-4 py-3 text-right">{fmt(c.cost_basis_per_share)}</td>
                        <td className="px-4 py-3">{c.acquired_date}</td>
                        <td className="px-4 py-3 text-right">{c.days_held}</td>
                        <td className="px-4 py-3 text-right">
                          {c.is_long_term ? (
                            <span className="text-green-600">--</span>
                          ) : (
                            <span className={c.days_until_long_term <= 30 ? "text-yellow-600 font-bold" : ""}>
                              {c.days_until_long_term}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                            c.is_long_term ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"
                          }`}>
                            {c.is_long_term ? "Long-term" : "Short-term"}
                          </span>
                        </td>
                        <td className={`px-4 py-3 text-right font-medium ${c.unrealized_gain >= 0 ? "text-green-600" : "text-red-600"}`}>
                          {fmt(c.unrealized_gain)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* Tax Loss Harvesting */}
        {activeTab === "tlh" && (
          <>
            {candidates.length === 0 ? (
              <div className="bg-white rounded-lg shadow-sm border p-12 text-center">
                <p className="text-gray-500">No tax loss harvesting candidates found.</p>
              </div>
            ) : (
              <>
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
                  <p className="text-sm text-blue-800">
                    <strong>{candidates.length}</strong> positions with unrealized losses totaling{" "}
                    <strong>{fmt(candidates.reduce((s, c) => s + c.unrealized_loss, 0))}</strong>.
                    Harvesting these losses can offset capital gains.
                  </p>
                </div>
                <div className="bg-white rounded-lg shadow-sm border overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ticker</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Market Value</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Cost Basis</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Unrealized Loss</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Term</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Wash Sale</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {candidates.map((c) => (
                        <tr key={c.holding_id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 font-medium">{c.ticker}</td>
                          <td className="px-4 py-3 text-right">{fmt(c.market_value)}</td>
                          <td className="px-4 py-3 text-right">{fmt(c.cost_basis)}</td>
                          <td className="px-4 py-3 text-right text-red-600 font-medium">{fmt(c.unrealized_loss)}</td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded text-xs ${c.is_long_term ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}`}>
                              {c.is_long_term ? "Long" : "Short"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {c.has_wash_sale_risk ? (
                              <span className="text-red-600 text-sm font-medium">
                                Risk (until {c.wash_sale_window_end})
                              </span>
                            ) : (
                              <span className="text-green-600 text-sm">Clear</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}

        {/* Tax Impact Preview */}
        {activeTab === "preview" && (
          <div className="max-w-xl">
            <form onSubmit={handlePreview} className="bg-white p-6 rounded-lg shadow-sm border mb-6 space-y-4">
              <h3 className="font-medium text-gray-900">Preview tax impact before selling</h3>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Ticker</label>
                  <input
                    type="text"
                    value={previewTicker}
                    onChange={(e) => setPreviewTicker(e.target.value)}
                    className="w-full px-3 py-2 border rounded-md"
                    placeholder="AAPL"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Quantity</label>
                  <input
                    type="number"
                    step="0.01"
                    value={previewQty}
                    onChange={(e) => setPreviewQty(e.target.value)}
                    className="w-full px-3 py-2 border rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Current Price</label>
                  <input
                    type="number"
                    step="0.01"
                    value={previewPrice}
                    onChange={(e) => setPreviewPrice(e.target.value)}
                    className="w-full px-3 py-2 border rounded-md"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                Preview
              </button>
            </form>

            {preview && (
              <div className="bg-white p-6 rounded-lg shadow-sm border space-y-3">
                <h3 className="font-medium text-gray-900">Tax Impact: {preview.ticker}</h3>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">Proceeds</p>
                    <p className="font-medium">{fmt(preview.proceeds)}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Cost Basis</p>
                    <p className="font-medium">{fmt(preview.cost_basis)}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Gain/Loss</p>
                    <p className={`font-medium ${preview.gain_loss >= 0 ? "text-green-600" : "text-red-600"}`}>
                      {fmt(preview.gain_loss)}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Term</p>
                    <p className="font-medium">{preview.is_long_term ? "Long-term" : "Short-term"}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Tax Rate</p>
                    <p className="font-medium">{(preview.effective_rate * 100).toFixed(0)}%</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Estimated Tax</p>
                    <p className="font-bold text-red-600">{fmt(preview.estimated_tax)}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
