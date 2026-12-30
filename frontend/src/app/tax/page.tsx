"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  api,
  type LTCGCountdown,
  type TaxLossCandidate,
  type TaxImpactPreview,
} from "@/lib/api";
import PageShell from "@/components/PageShell";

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
    <PageShell>
      <div className="mb-6">
        <p className="text-caption font-semibold tracking-widest text-text-muted uppercase mb-1">Tax</p>
        <h1 className="text-heading text-text-primary">Tax Strategy</h1>
      </div>

      {/* Tabs */}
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

      {/* LTCG Countdown */}
      {activeTab === "ltcg" && (
        <>
          {approachingLTCG.length > 0 && (
            <div className="bg-accent-amber-bg border border-accent-amber/20 rounded-btn p-4 mb-6">
              <p className="text-sm font-medium text-accent-amber">
                {approachingLTCG.length} lot(s) approaching long-term status within 60 days. Consider holding to reduce tax rate.
              </p>
            </div>
          )}

          {countdowns.length === 0 ? (
            <div className="bg-white rounded-card border border-surface-divider p-12 text-center">
              <p className="text-text-muted">No tax lots found. Connect your brokerage and sync data.</p>
            </div>
          ) : (
            <div className="bg-white rounded-card border border-surface-divider overflow-x-auto">
              <table className="min-w-full divide-y divide-surface-divider">
                <thead className="bg-surface-fog/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-text-muted uppercase tracking-wide">Ticker</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Qty</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Cost Basis</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-text-muted uppercase tracking-wide">Acquired</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Days Held</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Days to LT</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-text-muted uppercase tracking-wide">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Unrealized</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-divider">
                  {countdowns.map((c) => (
                    <tr key={c.lot_id} className="hover:bg-surface-raised transition-colors">
                      <td className="px-4 py-3 font-semibold text-text-primary">{c.ticker}</td>
                      <td className="px-4 py-3 text-right font-mono text-text-secondary">{c.quantity}</td>
                      <td className="px-4 py-3 text-right font-mono text-text-secondary">{fmt(c.cost_basis_per_share)}</td>
                      <td className="px-4 py-3 text-text-secondary">{c.acquired_date}</td>
                      <td className="px-4 py-3 text-right font-mono text-text-secondary">{c.days_held}</td>
                      <td className="px-4 py-3 text-right font-mono">
                        {c.is_long_term ? (
                          <span className="text-accent-green">--</span>
                        ) : (
                          <span className={c.days_until_long_term <= 30 ? "text-accent-amber font-bold" : "text-text-secondary"}>
                            {c.days_until_long_term}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-chip text-xs font-medium ${
                          c.is_long_term ? "bg-accent-green-bg text-accent-green" : "bg-surface-fog text-text-secondary"
                        }`}>
                          {c.is_long_term ? "Long-term" : "Short-term"}
                        </span>
                      </td>
                      <td className={`px-4 py-3 text-right font-medium font-mono ${c.unrealized_gain >= 0 ? "text-accent-green" : "text-accent-red"}`}>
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
            <div className="bg-white rounded-card border border-surface-divider p-12 text-center">
              <p className="text-text-muted">No tax loss harvesting candidates found.</p>
            </div>
          ) : (
            <>
              <div className="bg-surface-fog border border-surface-divider rounded-btn p-4 mb-6">
                <p className="text-sm text-text-secondary">
                  <strong>{candidates.length}</strong> positions with unrealized losses totaling{" "}
                  <strong className="font-mono">{fmt(candidates.reduce((s, c) => s + c.unrealized_loss, 0))}</strong>.
                  Harvesting these losses can offset capital gains.
                </p>
              </div>
              <div className="bg-white rounded-card border border-surface-divider overflow-x-auto">
                <table className="min-w-full divide-y divide-surface-divider">
                  <thead className="bg-surface-fog/50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-text-muted uppercase tracking-wide">Ticker</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Market Value</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Cost Basis</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-text-muted uppercase tracking-wide">Unrealized Loss</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-text-muted uppercase tracking-wide">Term</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-text-muted uppercase tracking-wide">Wash Sale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-divider">
                    {candidates.map((c) => (
                      <tr key={c.holding_id} className="hover:bg-surface-raised transition-colors">
                        <td className="px-4 py-3 font-semibold text-text-primary">{c.ticker}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-secondary">{fmt(c.market_value)}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-secondary">{fmt(c.cost_basis)}</td>
                        <td className="px-4 py-3 text-right text-accent-red font-medium font-mono">{fmt(c.unrealized_loss)}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-chip text-xs font-medium ${c.is_long_term ? "bg-accent-green-bg text-accent-green" : "bg-surface-fog text-text-secondary"}`}>
                            {c.is_long_term ? "Long" : "Short"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {c.has_wash_sale_risk ? (
                            <span className="text-accent-red text-sm font-medium">
                              Risk (until {c.wash_sale_window_end})
                            </span>
                          ) : (
                            <span className="text-accent-green text-sm">Clear</span>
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
          <form onSubmit={handlePreview} className="bg-white p-6 rounded-card border border-surface-divider mb-6 space-y-4">
            <h3 className="font-semibold text-text-primary">Preview tax impact before selling</h3>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm text-text-secondary mb-1">Ticker</label>
                <input
                  type="text"
                  value={previewTicker}
                  onChange={(e) => setPreviewTicker(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-surface-divider rounded-input bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-steel/30 focus:border-blue-steel"
                  placeholder="AAPL"
                />
              </div>
              <div>
                <label className="block text-sm text-text-secondary mb-1">Quantity</label>
                <input
                  type="number"
                  step="0.01"
                  value={previewQty}
                  onChange={(e) => setPreviewQty(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-surface-divider rounded-input bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-steel/30 focus:border-blue-steel"
                />
              </div>
              <div>
                <label className="block text-sm text-text-secondary mb-1">Current Price</label>
                <input
                  type="number"
                  step="0.01"
                  value={previewPrice}
                  onChange={(e) => setPreviewPrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-surface-divider rounded-input bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-steel/30 focus:border-blue-steel"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-navy text-white text-sm font-semibold rounded-btn hover:bg-navy-mid transition-colors"
            >
              Preview
            </button>
          </form>

          {preview && (
            <div className="bg-white p-6 rounded-card border border-surface-divider space-y-3">
              <h3 className="font-semibold text-text-primary">Tax Impact: {preview.ticker}</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-text-muted">Proceeds</p>
                  <p className="font-medium font-mono text-text-primary">{fmt(preview.proceeds)}</p>
                </div>
                <div>
                  <p className="text-text-muted">Cost Basis</p>
                  <p className="font-medium font-mono text-text-primary">{fmt(preview.cost_basis)}</p>
                </div>
                <div>
                  <p className="text-text-muted">Gain/Loss</p>
                  <p className={`font-medium font-mono ${preview.gain_loss >= 0 ? "text-accent-green" : "text-accent-red"}`}>
                    {fmt(preview.gain_loss)}
                  </p>
                </div>
                <div>
                  <p className="text-text-muted">Term</p>
                  <p className="font-medium text-text-primary">{preview.is_long_term ? "Long-term" : "Short-term"}</p>
                </div>
                <div>
                  <p className="text-text-muted">Tax Rate</p>
                  <p className="font-medium font-mono text-text-primary">{(preview.effective_rate * 100).toFixed(0)}%</p>
                </div>
                <div>
                  <p className="text-text-muted">Estimated Tax</p>
                  <p className="font-bold font-mono text-accent-red">{fmt(preview.estimated_tax)}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </PageShell>
  );
}
