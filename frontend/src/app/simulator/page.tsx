"use client";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api, type SimulatedTrade, type SimulationResult } from "@/lib/api";
import PageShell from "@/components/PageShell";
import AllocationChart from "@/components/AllocationChart";

interface TradeRow {
  ticker: string;
  action: string;
  quantity: string;
  price: string;
}

export default function SimulatorPage() {
  return (
    <Suspense fallback={<div className="p-8">Loading...</div>}>
      <SimulatorInner />
    </Suspense>
  );
}

function SimulatorInner() {
  const { isLoading } = useAuth();
  const searchParams = useSearchParams();

  const [trades, setTrades] = useState<TradeRow[]>([
    { ticker: "", action: "buy", quantity: "", price: "" },
  ]);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prefilled, setPrefilled] = useState(false);

  useEffect(() => {
    const prefillParam = searchParams.get("prefill");
    if (!prefillParam) return;

    try {
      const parsed = JSON.parse(prefillParam) as { ticker: string; action: string; amount: number }[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const rows: TradeRow[] = parsed.map((t) => ({
          ticker: t.ticker,
          action: t.action,
          quantity: "",
          price: String(t.amount),
        }));
        setTrades(rows);
        setPrefilled(true);
      }
    } catch {
      // Invalid prefill param, ignore
    }
  }, [searchParams]);

  const addRow = () => {
    setTrades([...trades, { ticker: "", action: "buy", quantity: "", price: "" }]);
  };

  const removeRow = (i: number) => {
    setTrades(trades.filter((_, idx) => idx !== i));
  };

  const updateRow = (i: number, field: keyof TradeRow, value: string) => {
    const updated = [...trades];
    updated[i] = { ...updated[i], [field]: value };
    setTrades(updated);
  };

  const handleSimulate = async () => {
    const valid = trades.filter((t) => t.ticker && t.quantity && t.price);
    if (valid.length === 0) return;

    setRunning(true);
    setError(null);
    try {
      const simTrades: SimulatedTrade[] = valid.map((t) => ({
        ticker: t.ticker.toUpperCase(),
        action: t.action,
        quantity: parseFloat(t.quantity),
        price: parseFloat(t.price),
      }));
      const res = await api.simulate(simTrades);
      setResult(res);
    } catch {
      setError("Simulation failed. Check your inputs and try again.");
    } finally {
      setRunning(false);
    }
  };

  if (isLoading) return <div className="p-8">Loading...</div>;

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
  const fmtPct = (n: number) => `${(n * 100).toFixed(2)}%`;

  return (
    <PageShell>
      <div className="mb-6">
        <p className="text-caption font-semibold tracking-widest text-text-muted uppercase mb-1">Simulator</p>
        <h1 className="text-heading text-text-primary">What-If Simulator</h1>
      </div>

      {prefilled && (
        <div className="bg-surface-fog border border-surface-divider rounded-btn px-4 py-3 mb-4">
          <p className="text-sm text-text-secondary">
            Pre-filled from rebalance suggestions. Add quantities and prices, then run the simulation.
          </p>
        </div>
      )}

      {/* Trade input */}
      <div className="bg-white rounded-card border border-surface-divider p-5 mb-6">
        <h3 className="text-subheading text-text-primary mb-3">Hypothetical Trades</h3>
        <div className="space-y-3">
          {trades.map((t, i) => (
            <div key={i} className="flex gap-3 items-center">
              <input
                type="text"
                placeholder="Ticker"
                value={t.ticker}
                onChange={(e) => updateRow(i, "ticker", e.target.value)}
                className="w-28 px-3.5 py-2.5 border border-surface-divider rounded-input text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-steel/30 focus:border-blue-steel"
              />
              <select
                value={t.action}
                onChange={(e) => updateRow(i, "action", e.target.value)}
                className="px-3.5 py-2.5 border border-surface-divider rounded-input text-sm bg-white"
              >
                <option value="buy">Buy</option>
                <option value="sell">Sell</option>
              </select>
              <input
                type="number"
                placeholder="Qty"
                value={t.quantity}
                onChange={(e) => updateRow(i, "quantity", e.target.value)}
                className="w-24 px-3.5 py-2.5 border border-surface-divider rounded-input text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-steel/30 focus:border-blue-steel"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Price"
                value={t.price}
                onChange={(e) => updateRow(i, "price", e.target.value)}
                className="w-28 px-3.5 py-2.5 border border-surface-divider rounded-input text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-steel/30 focus:border-blue-steel"
              />
              {trades.length > 1 && (
                <button
                  onClick={() => removeRow(i)}
                  className="text-accent-red hover:text-accent-red/80 text-sm"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-3 mt-4">
          <button
            onClick={addRow}
            className="px-4 py-2 border border-surface-divider rounded-btn text-sm text-text-secondary hover:bg-surface-fog transition-colors"
          >
            + Add Trade
          </button>
          <button
            onClick={handleSimulate}
            disabled={running}
            className="px-5 py-2 bg-navy text-white rounded-btn text-sm font-semibold hover:bg-navy-mid transition-colors disabled:opacity-50"
          >
            {running ? "Simulating..." : "Run Simulation"}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-accent-red-bg border border-accent-red/20 rounded-card p-4 mb-6 text-center">
          <p className="text-sm text-accent-red">{error}</p>
        </div>
      )}

      {result && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-white px-5 py-4 rounded-card border border-surface-divider">
              <p className="text-caption text-text-muted">Before</p>
              <p className="text-xl font-bold font-mono text-text-primary">{fmt(result.before.total_market_value)}</p>
              <p className="text-sm text-text-muted font-mono">Drift: {fmtPct(result.drift_before)}</p>
            </div>
            <div className="bg-white px-5 py-4 rounded-card border border-surface-divider">
              <p className="text-caption text-text-muted">After</p>
              <p className="text-xl font-bold font-mono text-text-primary">{fmt(result.after.total_market_value)}</p>
              <p className="text-sm text-text-muted font-mono">Drift: {fmtPct(result.drift_after)}</p>
            </div>
            <div className="bg-white px-5 py-4 rounded-card border border-surface-divider">
              <p className="text-caption text-text-muted">Impact</p>
              <p className={`text-xl font-bold ${result.improvement ? "text-accent-green" : "text-accent-red"}`}>
                {result.improvement ? "Improved" : "Worsened"} Alignment
              </p>
              <p className="text-sm text-text-muted font-mono">
                Drift {result.drift_after < result.drift_before ? "decreased" : "increased"} by{" "}
                {fmtPct(Math.abs(result.drift_after - result.drift_before))}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div>
              <h3 className="text-subheading text-text-muted mb-3">Before</h3>
              <div className="grid grid-cols-1 gap-4">
                <AllocationChart data={result.before.style} title="Style" />
                <AllocationChart data={result.before.cap} title="Market Cap" />
              </div>
            </div>
            <div>
              <h3 className="text-subheading text-text-muted mb-3">After</h3>
              <div className="grid grid-cols-1 gap-4">
                <AllocationChart data={result.after.style} title="Style" />
                <AllocationChart data={result.after.cap} title="Market Cap" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-card border border-surface-divider">
            <div className="px-5 py-3 border-b border-surface-divider">
              <h3 className="text-subheading text-text-primary">Trade Details</h3>
            </div>
            <div className="divide-y divide-surface-divider">
              {result.trades.map((t, i) => (
                <div key={i} className="px-5 py-2.5 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-chip text-xs font-medium ${
                      t.action === "buy" ? "bg-accent-green-bg text-accent-green" : "bg-accent-red-bg text-accent-red"
                    }`}>
                      {t.action.toUpperCase()}
                    </span>
                    <span className="font-semibold text-sm text-text-primary">{t.ticker}</span>
                    <span className="text-text-muted text-sm font-mono">{t.quantity} @ {fmt(t.price)}</span>
                  </div>
                  <span className="font-medium text-sm font-mono text-text-primary">{fmt(t.value)}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </PageShell>
  );
}
