"use client";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api, type SimulatedTrade, type SimulationResult } from "@/lib/api";
import Navbar from "@/components/Navbar";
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

  // Pre-populate trades from URL (from Performance rebalance suggestions)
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
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">What-If Simulator</h1>

        {/* Prefill notice */}
        {prefilled && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 mb-4">
            <p className="text-sm text-blue-800">
              Pre-filled from rebalance suggestions. Add quantities and prices, then run the simulation.
            </p>
          </div>
        )}

        {/* Trade input */}
        <div className="bg-white rounded-lg border p-5 mb-6">
          <h3 className="text-sm font-medium text-gray-700 mb-3">Hypothetical Trades</h3>
          <div className="space-y-3">
            {trades.map((t, i) => (
              <div key={i} className="flex gap-3 items-center">
                <input
                  type="text"
                  placeholder="Ticker"
                  value={t.ticker}
                  onChange={(e) => updateRow(i, "ticker", e.target.value)}
                  className="w-28 px-3 py-2 border rounded-md text-sm"
                />
                <select
                  value={t.action}
                  onChange={(e) => updateRow(i, "action", e.target.value)}
                  className="px-3 py-2 border rounded-md text-sm"
                >
                  <option value="buy">Buy</option>
                  <option value="sell">Sell</option>
                </select>
                <input
                  type="number"
                  placeholder="Qty"
                  value={t.quantity}
                  onChange={(e) => updateRow(i, "quantity", e.target.value)}
                  className="w-24 px-3 py-2 border rounded-md text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="Price"
                  value={t.price}
                  onChange={(e) => updateRow(i, "price", e.target.value)}
                  className="w-28 px-3 py-2 border rounded-md text-sm"
                />
                {trades.length > 1 && (
                  <button
                    onClick={() => removeRow(i)}
                    className="text-red-500 hover:text-red-700 text-sm"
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
              className="px-3 py-1.5 border border-gray-300 rounded-md text-sm text-gray-600 hover:bg-gray-50"
            >
              + Add Trade
            </button>
            <button
              onClick={handleSimulate}
              disabled={running}
              className="px-4 py-1.5 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {running ? "Simulating..." : "Run Simulation"}
            </button>
          </div>
        </div>

        {/* Error state */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 text-center">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Results */}
        {result && (
          <>
            {/* Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="bg-white px-5 py-4 rounded-lg border">
                <p className="text-xs text-gray-500">Before</p>
                <p className="text-xl font-bold">{fmt(result.before.total_market_value)}</p>
                <p className="text-sm text-gray-500">Drift: {fmtPct(result.drift_before)}</p>
              </div>
              <div className="bg-white px-5 py-4 rounded-lg border">
                <p className="text-xs text-gray-500">After</p>
                <p className="text-xl font-bold">{fmt(result.after.total_market_value)}</p>
                <p className="text-sm text-gray-500">Drift: {fmtPct(result.drift_after)}</p>
              </div>
              <div className="bg-white px-5 py-4 rounded-lg border">
                <p className="text-xs text-gray-500">Impact</p>
                <p className={`text-xl font-bold ${result.improvement ? "text-green-600" : "text-red-600"}`}>
                  {result.improvement ? "Improved" : "Worsened"} Alignment
                </p>
                <p className="text-sm text-gray-500">
                  Drift {result.drift_after < result.drift_before ? "decreased" : "increased"} by{" "}
                  {fmtPct(Math.abs(result.drift_after - result.drift_before))}
                </p>
              </div>
            </div>

            {/* Before/After Charts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div>
                <h3 className="text-sm font-medium text-gray-500 mb-3">Before</h3>
                <div className="grid grid-cols-1 gap-4">
                  <AllocationChart data={result.before.style} title="Style" />
                  <AllocationChart data={result.before.cap} title="Market Cap" />
                </div>
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-500 mb-3">After</h3>
                <div className="grid grid-cols-1 gap-4">
                  <AllocationChart data={result.after.style} title="Style" />
                  <AllocationChart data={result.after.cap} title="Market Cap" />
                </div>
              </div>
            </div>

            {/* Trade details */}
            <div className="bg-white rounded-lg border">
              <div className="px-5 py-3 border-b">
                <h3 className="text-sm font-medium text-gray-700">Trade Details</h3>
              </div>
              <div className="divide-y">
                {result.trades.map((t, i) => (
                  <div key={i} className="px-5 py-2.5 flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                        t.action === "buy" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                      }`}>
                        {t.action.toUpperCase()}
                      </span>
                      <span className="font-medium text-sm">{t.ticker}</span>
                      <span className="text-gray-500 text-sm">{t.quantity} @ {fmt(t.price)}</span>
                    </div>
                    <span className="font-medium text-sm">{fmt(t.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
