"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api, type RiskProfile, type RiskProfileCreate } from "@/lib/api";
import Navbar from "@/components/Navbar";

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
  const { isAuthenticated, isLoading } = useAuth();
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
  }, [isAuthenticated]);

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

  if (isLoading) return <div className="p-8">Loading...</div>;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Settings</h1>

        <div className="bg-white rounded-lg shadow-sm border p-6 mb-6">
          <h2 className="text-lg font-medium text-gray-900 mb-4">Risk Profile</h2>
          {profile && (
            <p className="text-sm text-gray-500 mb-6">
              Current score: <span className="font-medium">{profile.computed_score}</span>
            </p>
          )}

          <div className="space-y-6">
            {QUESTIONS.map((q) => (
              <div key={q.key}>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {q.label}
                </label>
                <div className="space-y-2">
                  {q.options.map((opt) => (
                    <label key={opt.value} className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name={q.key}
                        value={opt.value}
                        checked={answers[q.key as keyof RiskProfileCreate] === opt.value}
                        onChange={(e) => setAnswers({ ...answers, [q.key]: e.target.value } as RiskProfileCreate)}
                        className="text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-gray-700">{opt.label}</span>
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
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Profile"}
            </button>
            {saved && <span className="text-sm text-green-600">Saved!</span>}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border p-6">
          <h2 className="text-lg font-medium text-gray-900 mb-4">Broker Connections</h2>
          <button
            onClick={async () => {
              try {
                const { redirect_url } = await api.getSchwabConnectUrl();
                window.location.href = redirect_url;
              } catch {
                alert("Failed to start Schwab connection. Check your API credentials.");
              }
            }}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            Connect Schwab
          </button>
        </div>
      </main>
    </div>
  );
}
