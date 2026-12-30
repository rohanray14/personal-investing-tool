"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api, type WatchlistItem } from "@/lib/api";
import PageShell from "@/components/PageShell";

export default function WatchlistPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [ticker, setTicker] = useState("");
  const [targetPrice, setTargetPrice] = useState("");

  useEffect(() => {
    if (!isAuthenticated) return;
    api.getWatchlist().then(setItems).catch(() => {});
  }, [isAuthenticated]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticker) return;
    const item = await api.addToWatchlist({
      ticker: ticker.toUpperCase(),
      target_buy_price: targetPrice ? parseFloat(targetPrice) : undefined,
    });
    setItems([item, ...items]);
    setTicker("");
    setTargetPrice("");
  };

  const handleRemove = async (id: string) => {
    await api.removeFromWatchlist(id);
    setItems(items.filter((i) => i.id !== id));
  };

  if (isLoading) return <div className="p-8">Loading...</div>;

  const formatCurrency = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

  return (
    <PageShell>
      <div className="mb-6">
        <p className="text-caption font-semibold tracking-widest text-text-muted uppercase mb-1">Watchlist</p>
        <h1 className="text-heading text-text-primary">Watchlist</h1>
      </div>

      <form onSubmit={handleAdd} className="bg-white p-4 rounded-card border border-surface-divider mb-6 flex gap-4">
        <input
          type="text"
          placeholder="Ticker (e.g. AAPL)"
          value={ticker}
          onChange={(e) => setTicker(e.target.value)}
          className="flex-1 px-3.5 py-2.5 border border-surface-divider rounded-input bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-steel/30 focus:border-blue-steel"
        />
        <input
          type="number"
          step="0.01"
          placeholder="Target price (optional)"
          value={targetPrice}
          onChange={(e) => setTargetPrice(e.target.value)}
          className="w-48 px-3.5 py-2.5 border border-surface-divider rounded-input bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-steel/30 focus:border-blue-steel"
        />
        <button
          type="submit"
          className="px-5 py-2.5 bg-navy text-white text-sm font-semibold rounded-btn hover:bg-navy-mid transition-colors"
        >
          Add
        </button>
      </form>

      {items.length === 0 ? (
        <div className="bg-white rounded-card border border-surface-divider p-12 text-center">
          <p className="text-text-muted">Your watchlist is empty. Add tickers above to track them.</p>
        </div>
      ) : (
        <div className="bg-white rounded-card border border-surface-divider">
          <div className="divide-y divide-surface-divider">
            {items.map((item) => (
              <div key={item.id} className="px-6 py-4 flex justify-between items-center">
                <div>
                  <p className="font-semibold text-text-primary">{item.ticker}</p>
                  {item.notes && <p className="text-sm text-text-muted">{item.notes}</p>}
                </div>
                <div className="flex items-center gap-4">
                  {item.target_buy_price && (
                    <span className="text-sm text-text-muted font-mono">
                      Target: {formatCurrency(item.target_buy_price)}
                    </span>
                  )}
                  <button
                    onClick={() => handleRemove(item.id)}
                    className="text-accent-red hover:text-accent-red/80 text-sm font-medium"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </PageShell>
  );
}
