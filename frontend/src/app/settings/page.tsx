"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import {
  api,
  type RiskProfile,
  type RiskProfileCreate,
  type SnapTradeBrokerage,
  type BrokerConnection,
} from "@/lib/api";
import PageShell from "@/components/PageShell";

const QUESTIONS = [
  {
    key: "investment_horizon",
    label: "What is your investment time horizon?",
    options: [
      { value: "short", label: "Short (< 3 years)" },
      { value: "medium", label: "Medium (3-10 years)" },
      { value: "long", label: "Long (10+ years)" },
    ],
  },
  {
    key: "risk_tolerance",
    label: "How would you describe your risk tolerance?",
    options: [
      { value: "conservative", label: "Conservative - protect my capital" },
      { value: "moderate", label: "Moderate - balanced growth" },
      { value: "aggressive", label: "Aggressive - maximize returns" },
    ],
  },
  {
    key: "income_stability",
    label: "How stable is your income?",
    options: [
      { value: "stable", label: "Stable - salaried employment" },
      { value: "variable", label: "Variable - freelance / commission" },
      { value: "retired", label: "Retired - living off savings" },
    ],
  },
  {
    key: "loss_reaction",
    label: "If your portfolio dropped 20%, what would you do?",
    options: [
      { value: "sell", label: "Sell to prevent further losses" },
      { value: "hold", label: "Hold and wait for recovery" },
      { value: "buy_more", label: "Buy more at lower prices" },
    ],
  },
  {
    key: "experience_level",
    label: "What is your investing experience level?",
    options: [
      { value: "beginner", label: "Beginner - just getting started" },
      { value: "intermediate", label: "Intermediate - a few years" },
      { value: "advanced", label: "Advanced - experienced investor" },
    ],
  },
];

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-8">Loading...</div>}>
      <SettingsContent />
    </Suspense>
  );
}

function SettingsContent() {
  const { isAuthenticated, isLoading } = useAuth();
  const searchParams = useSearchParams();
  const [profile, setProfile] = useState<RiskProfile | null>(null);
  const [answers, setAnswers] = useState<RiskProfileCreate>({
    investment_horizon: "",
    risk_tolerance: "",
    income_stability: "",
    loss_reaction: "",
    experience_level: "",
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // SnapTrade state
  const [brokerages, setBrokerages] = useState<SnapTradeBrokerage[]>([]);
  const [brokerSearch, setBrokerSearch] = useState("");
  const [connecting, setConnecting] = useState<string | null>(null);
  const [connections, setConnections] = useState<BrokerConnection[]>([]);
  const [snapConnected, setSnapConnected] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;

    api.getRiskProfile().then((p) => {
      setProfile(p);
      setAnswers({
        investment_horizon: p.investment_horizon,
        risk_tolerance: p.risk_tolerance,
        income_stability: p.income_stability,
        loss_reaction: p.loss_reaction,
        experience_level: p.experience_level,
      });
    }).catch(() => {});

    // Load brokerages and connections
    api.getSnapTradeBrokerages().then(setBrokerages).catch(() => {});
    api.getBrokerConnections().then(setConnections).catch(() => {});
  }, [isAuthenticated]);

  // Handle SnapTrade callback
  useEffect(() => {
    if (searchParams.get("snaptrade") === "connected") {
      api.confirmSnapTradeConnection().then(() => {
        setSnapConnected(true);
        api.getBrokerConnections().then(setConnections).catch(() => {});
      }).catch(() => {});
    }
  }, [searchParams]);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      const result = await api.createRiskProfile(answers);
      setProfile(result);
      setSaved(true);
    } catch {
      // handle error
    } finally {
      setSaving(false);
    }
  };

  const connectBrokerage = async (slug?: string) => {
    setConnecting(slug || "any");
    try {
      const { redirect_url } = await api.getSnapTradeConnectUrl(slug);
      window.location.href = redirect_url;
    } catch {
      alert("Failed to start connection. Make sure SnapTrade credentials are configured.");
      setConnecting(null);
    }
  };

  const filteredBrokerages = brokerages.filter(
    (b) =>
      b.enabled &&
      !b.maintenance_mode &&
      b.name.toLowerCase().includes(brokerSearch.toLowerCase())
  );

  const activeConnections = connections.filter((c) => c.status === "active");

  if (isLoading) return <div className="p-8">Loading...</div>;

  return (
    <PageShell>
      <div className="max-w-3xl">
        <div className="mb-6">
          <p className="text-caption font-semibold tracking-widest text-text-muted uppercase mb-1">Settings</p>
          <h1 className="text-heading text-text-primary">Account Settings</h1>
        </div>

        {/* Connected accounts */}
        {(activeConnections.length > 0 || snapConnected) && (
          <div className="bg-white rounded-card border border-surface-divider p-6 mb-6">
            <h2 className="text-subheading text-text-primary mb-4">Connected Accounts</h2>
            {snapConnected && (
              <div className="flex items-center gap-3 px-4 py-3 bg-accent-green-bg rounded-btn mb-3">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M4 8L7 11L12 5" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="text-sm font-medium text-accent-green">Brokerage connected successfully!</span>
              </div>
            )}
            <div className="divide-y divide-surface-divider">
              {activeConnections.map((conn) => (
                <div key={conn.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-text-primary capitalize">{conn.broker}</p>
                    <p className="text-caption text-text-muted">
                      Connected {new Date(conn.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {conn.can_trade === false && (
                      <span className="text-caption font-medium text-accent-amber bg-accent-amber-bg px-2.5 py-1 rounded-chip">
                        Read Only
                      </span>
                    )}
                    <span className="text-caption font-medium text-accent-green bg-accent-green-bg px-2.5 py-1 rounded-chip">
                      Active
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Broker connections — Volaren-style list */}
        <div className="bg-white rounded-card border border-surface-divider p-6 mb-6">
          <h2 className="text-subheading text-text-primary mb-1">Connect a brokerage</h2>
          <p className="text-caption text-text-muted mb-4">
            Link your brokerage account to import your portfolio.
          </p>

          {/* Search */}
          <div className="relative mb-4">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
            >
              <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.2" />
              <path d="M11 11L14 14" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              value={brokerSearch}
              onChange={(e) => setBrokerSearch(e.target.value)}
              placeholder="Search brokerages..."
              className="w-full pl-9 pr-4 py-2.5 bg-surface-raised border border-surface-divider rounded-input text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-blue-steel focus:ring-1 focus:ring-blue-steel/30"
            />
          </div>

          {/* Brokerage list */}
          <div className="divide-y divide-surface-divider">
            {filteredBrokerages.map((b) => (
              <button
                key={b.id}
                onClick={() => connectBrokerage(b.slug)}
                disabled={connecting !== null}
                className="w-full flex items-center justify-between py-3.5 px-1 hover:bg-surface-raised transition-colors disabled:opacity-50 group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-btn bg-surface-fog flex items-center justify-center text-xs font-bold text-text-secondary">
                    {b.name.charAt(0)}
                  </div>
                  <span className="text-sm font-medium text-text-primary group-hover:text-navy-mid">
                    {b.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {connecting === b.slug ? (
                    <span className="text-caption text-text-muted">Connecting...</span>
                  ) : (
                    <span className="text-caption text-text-muted">~1 min</span>
                  )}
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="text-text-muted">
                    <path d="M5 3L9 7L5 11" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                  </svg>
                </div>
              </button>
            ))}

            {filteredBrokerages.length === 0 && brokerages.length > 0 && (
              <p className="py-4 text-sm text-text-muted text-center">No brokerages match your search.</p>
            )}

            {brokerages.length === 0 && (
              <div className="py-6 text-center">
                <p className="text-sm text-text-muted mb-3">
                  Configure SnapTrade credentials to see available brokerages.
                </p>
                <p className="text-caption text-text-muted">
                  Add <code className="font-mono bg-surface-fog px-1.5 py-0.5 rounded text-text-secondary">SNAPTRADE_CLIENT_ID</code> and{" "}
                  <code className="font-mono bg-surface-fog px-1.5 py-0.5 rounded text-text-secondary">SNAPTRADE_CONSUMER_KEY</code> to your .env
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Risk Profile */}
        <div className="bg-white rounded-card border border-surface-divider p-6 mb-6">
          <h2 className="text-subheading text-text-primary mb-4">Risk Profile</h2>
          {profile && (
            <p className="text-sm text-text-muted mb-6">
              Current score: <span className="font-semibold font-mono text-text-primary">{profile.computed_score}</span>
            </p>
          )}

          <div className="space-y-6">
            {QUESTIONS.map((q) => (
              <div key={q.key}>
                <label className="block text-sm font-medium text-text-secondary mb-2">
                  {q.label}
                </label>
                <div className="space-y-2">
                  {q.options.map((opt) => (
                    <label key={opt.value} className="flex items-center gap-3 cursor-pointer group">
                      <input
                        type="radio"
                        name={q.key}
                        value={opt.value}
                        checked={answers[q.key as keyof RiskProfileCreate] === opt.value}
                        onChange={(e) => setAnswers({ ...answers, [q.key]: e.target.value } as RiskProfileCreate)}
                        className="text-blue-steel focus:ring-blue-steel/30"
                      />
                      <span className="text-sm text-text-secondary group-hover:text-text-primary">{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 flex items-center gap-4">
            <button
              onClick={handleSave}
              disabled={saving || Object.values(answers).some((v) => !v)}
              className="px-5 py-2.5 bg-navy text-white text-sm font-semibold rounded-btn hover:bg-navy-mid transition-colors disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Profile"}
            </button>
            {saved && <span className="text-sm text-accent-green font-medium">Saved!</span>}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
