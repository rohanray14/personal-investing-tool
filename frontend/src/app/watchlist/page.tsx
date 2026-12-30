"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api, type WatchlistItem } from "@/lib/api";
import Navbar from "@/components/Navbar";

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
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Watchlist</h1>

        <form onSubmit={handleAdd} className="bg-white p-4 rounded-lg shadow-sm border mb-6 flex gap-4">
          <input
            type="text"
            placeholder="Ticker (e.g. AAPL)"
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            className="flex-1 px-3 py-2 border rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
          />
          <input
            type="number"
            step="0.01"
            placeholder="Target price (optional)"
            value={targetPrice}
            onChange={(e) => setTargetPrice(e.target.value)}
            className="w-48 px-3 py-2 border rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            Add
          </button>
        </form>

        {items.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm border p-12 text-center">
            <p className="text-gray-500">Your watchlist is empty. Add tickers above to track them.</p>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm border">
            <div className="divide-y">
              {items.map((item) => (
                <div key={item.id} className="px-6 py-4 flex justify-between items-center">
                  <div>
                    <p className="font-medium text-gray-900">{item.ticker}</p>
                    {item.notes && <p className="text-sm text-gray-500">{item.notes}</p>}
                  </div>
                  <div className="flex items-center gap-4">
                    {item.target_buy_price && (
                      <span className="text-sm text-gray-500">
                        Target: {formatCurrency(item.target_buy_price)}
                      </span>
                    )}
                    <button
                      onClick={() => handleRemove(item.id)}
                      className="text-red-500 hover:text-red-700 text-sm"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
