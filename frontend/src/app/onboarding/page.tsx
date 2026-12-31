"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type Step = "welcome" | "risk_profile" | "broker_connect" | "complete";

const STEPS: { key: Step; label: string }[] = [
  { key: "welcome", label: "Welcome" },
  { key: "risk_profile", label: "Risk Profile" },
  { key: "broker_connect", label: "Connect Broker" },
  { key: "complete", label: "All Set" },
];

interface Message {
  role: "user" | "assistant";
  content: string;
}

export default function OnboardingPage() {
  const { isLoading } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");

  // Chat state (risk profile step)
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [started, setStarted] = useState(false);
  const [saving, setSaving] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Broker connect state
  const [brokerages, setBrokerages] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [brokerSearch, setBrokerSearch] = useState("");
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const getToken = () =>
    typeof window !== "undefined" ? localStorage.getItem("token") : null;

  const startConversation = async () => {
    if (started) return;
    setStarted(true);
    setSending(true);
    try {
      const res = await fetch(`${API_BASE}/api/chat/onboarding`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          messages: [{ role: "user", content: "Hi, I'm new here. Help me set up my investment profile." }],
        }),
      });
      const data = await res.json();
      setMessages([{ role: "assistant", content: data.content || "Hey! Welcome. Let's get to know you a bit so I can help build your investment strategy. What brings you here today?" }]);
    } catch {
      setMessages([
        { role: "assistant", content: "Hey! Welcome. Let's get to know you a bit so I can help build your investment strategy. What brings you here today?" },
      ]);
    } finally {
      setSending(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || sending) return;

    const userMsg: Message = { role: "user", content: input.trim() };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInput("");
    setSending(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat/onboarding`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ messages: updatedMessages }),
      });
      const data = await res.json();
      const assistantMsg: Message = { role: "assistant", content: data.content };
      setMessages([...updatedMessages, assistantMsg]);

      const jsonMatch = data.content.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[1]);
          if (parsed.complete && parsed.profile) {
            await saveProfile(parsed.profile);
          }
        } catch {
          // JSON parse failed, continue conversation
        }
      }
    } catch {
      setMessages([
        ...updatedMessages,
        { role: "assistant", content: "Sorry, I had a hiccup. Could you try that again?" },
      ]);
    } finally {
      setSending(false);
    }
  };

  const saveProfile = async (profile: Record<string, unknown>) => {
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/chat/onboarding/complete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify(profile),
      });
      if (res.ok) {
        setTimeout(() => setStep("broker_connect"), 2000);
      }
    } catch {
      // Profile save failed
    } finally {
      setSaving(false);
    }
  };

  const loadBrokerages = async () => {
    try {
      const list = await api.getSnapTradeBrokerages();
      setBrokerages(list.map((b) => ({ id: b.id, name: b.name, slug: b.slug })));
    } catch {
      setBrokerages([]);
    }
  };

  const connectBroker = async (slug?: string) => {
    setConnecting(true);
    try {
      const { redirect_url } = await api.getSnapTradeConnectUrl(slug);
      window.open(redirect_url, "_blank");
    } catch {
      // Connection failed
    } finally {
      setConnecting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const currentStepIndex = STEPS.findIndex((s) => s.key === step);

  if (isLoading) return null;

  return (
    <div className="min-h-screen bg-navy flex flex-col">
      {/* Header with Progress */}
      <div className="px-6 py-4 border-b border-navy-mid/50">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-7 h-7 bg-blue-steel rounded-lg flex items-center justify-center">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 11L4.5 5.5L7.5 7.5L12 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="font-bold text-white text-sm">PIT</span>
        </div>

        {/* Progress Bar */}
        <div className="flex items-center gap-2 max-w-md">
          {STEPS.map((s, i) => (
            <div key={s.key} className="flex items-center flex-1">
              <div className="flex items-center gap-2 flex-1">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    i < currentStepIndex
                      ? "bg-accent-green text-white"
                      : i === currentStepIndex
                      ? "bg-blue-steel text-white"
                      : "bg-navy-mid text-blue-pale/50"
                  }`}
                >
                  {i < currentStepIndex ? (
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                      <path d="M3 6l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </div>
                <span
                  className={`text-xs hidden sm:block ${
                    i === currentStepIndex ? "text-white font-medium" : "text-blue-pale/50"
                  }`}
                >
                  {s.label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div
                  className={`h-px flex-1 mx-2 ${
                    i < currentStepIndex ? "bg-accent-green" : "bg-navy-mid"
                  }`}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Step Content */}
      <div className="flex-1 flex flex-col">
        {/* STEP 1: Welcome */}
        {step === "welcome" && (
          <div className="flex-1 flex items-center justify-center px-6">
            <div className="max-w-lg text-center">
              <div className="w-16 h-16 bg-blue-steel/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                  <path d="M4 26L10 14L16 18L28 6" stroke="#4A90B8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-white mb-3">
                Welcome to your investing tool
              </h1>
              <p className="text-blue-pale text-sm leading-relaxed mb-2">
                We&apos;ll help you understand your portfolio, track your allocations, and make smarter investing decisions.
              </p>
              <p className="text-blue-pale/70 text-sm leading-relaxed mb-8">
                First, let&apos;s build your risk profile through a quick conversation. Then you can connect your brokerage to import your holdings.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  onClick={() => {
                    setStep("risk_profile");
                    startConversation();
                  }}
                  className="px-6 py-3 bg-blue-steel text-white rounded-xl text-sm font-semibold hover:bg-blue-steel/80 transition-colors"
                >
                  Let&apos;s get started
                </button>
                <button
                  onClick={() => setStep("broker_connect")}
                  className="px-6 py-3 bg-navy-mid text-blue-pale rounded-xl text-sm font-medium hover:bg-navy-mid/80 transition-colors border border-white/10"
                >
                  Skip to broker connect
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Risk Profile (AI Chat) */}
        {step === "risk_profile" && (
          <>
            <div className="flex-1 overflow-y-auto px-4 py-6 max-w-2xl mx-auto w-full">
              <div className="space-y-4">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === "user"
                          ? "bg-blue-steel text-white rounded-br-md"
                          : "bg-navy-mid/80 text-blue-pale rounded-bl-md"
                      }`}
                    >
                      {(msg.content || "").replace(/```json[\s\S]*?```/, "").trim()}
                    </div>
                  </div>
                ))}

                {sending && (
                  <div className="flex justify-start">
                    <div className="bg-navy-mid/80 rounded-2xl rounded-bl-md px-4 py-3">
                      <div className="flex space-x-1.5">
                        <div className="w-2 h-2 bg-blue-pale/50 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                        <div className="w-2 h-2 bg-blue-pale/50 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                        <div className="w-2 h-2 bg-blue-pale/50 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                      </div>
                    </div>
                  </div>
                )}

                {saving && (
                  <div className="flex justify-center">
                    <div className="bg-accent-green/20 border border-accent-green/30 rounded-xl px-6 py-3 text-sm text-accent-green">
                      Profile saved! Moving to broker connection...
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Chat Input */}
            <div className="border-t border-navy-mid/50 px-4 py-4">
              <div className="max-w-2xl mx-auto flex gap-3">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={sending ? "Thinking..." : "Type your answer..."}
                  disabled={sending || saving}
                  className="flex-1 bg-navy-mid border border-navy-light/30 rounded-xl px-4 py-3 text-sm text-white placeholder-blue-pale/50 focus:outline-none focus:border-blue-steel focus:ring-1 focus:ring-blue-steel disabled:opacity-50"
                />
                <button
                  onClick={sendMessage}
                  disabled={!input.trim() || sending || saving}
                  className="px-5 py-3 bg-blue-steel text-white rounded-xl text-sm font-semibold hover:bg-blue-light disabled:opacity-40 transition-colors"
                >
                  Send
                </button>
              </div>
              <div className="max-w-2xl mx-auto mt-2 flex justify-end">
                <button
                  onClick={() => setStep("broker_connect")}
                  className="text-xs text-blue-pale/50 hover:text-blue-pale transition-colors"
                >
                  Skip this step
                </button>
              </div>
            </div>
          </>
        )}

        {/* STEP 3: Broker Connect */}
        {step === "broker_connect" && (
          <div className="flex-1 flex items-center justify-center px-6">
            <div className="max-w-lg w-full">
              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-blue-steel/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                    <rect x="4" y="8" width="20" height="14" rx="2" stroke="#4A90B8" strokeWidth="2" fill="none" />
                    <path d="M4 12H24" stroke="#4A90B8" strokeWidth="2" />
                    <path d="M8 18H14" stroke="#4A90B8" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
                <h2 className="text-xl font-bold text-white mb-2">Connect your brokerage</h2>
                <p className="text-sm text-blue-pale">
                  Link your accounts to import holdings automatically. You can always do this later from Settings.
                </p>
              </div>

              {/* Search & connect */}
              <div className="mb-6">
                <input
                  type="text"
                  placeholder="Search brokerages..."
                  value={brokerSearch}
                  onChange={(e) => {
                    setBrokerSearch(e.target.value);
                    if (brokerages.length === 0) loadBrokerages();
                  }}
                  onFocus={() => { if (brokerages.length === 0) loadBrokerages(); }}
                  className="w-full bg-navy-mid border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-blue-pale/50 focus:outline-none focus:border-blue-steel"
                />
                {brokerages.length > 0 && (
                  <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-white/10 bg-navy-mid divide-y divide-white/5">
                    {brokerages
                      .filter((b) => b.name.toLowerCase().includes(brokerSearch.toLowerCase()))
                      .map((b) => (
                        <button
                          key={b.id}
                          onClick={() => connectBroker(b.slug)}
                          disabled={connecting}
                          className="w-full flex items-center justify-between px-4 py-3 text-sm text-blue-pale hover:bg-white/5 transition-colors disabled:opacity-50"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-blue-steel/15 rounded-lg flex items-center justify-center text-xs font-bold text-blue-steel">
                              {b.name.charAt(0)}
                            </div>
                            <span className="text-white font-medium">{b.name}</span>
                          </div>
                          <svg className="text-blue-pale/30" width="14" height="14" viewBox="0 0 14 14" fill="none">
                            <path d="M5 3L9 7L5 11" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                          </svg>
                        </button>
                      ))}
                    {brokerages.filter((b) => b.name.toLowerCase().includes(brokerSearch.toLowerCase())).length === 0 && (
                      <div className="px-4 py-3 text-sm text-blue-pale/50 text-center">No brokerages match your search</div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3">
                <button
                  onClick={() => setStep("complete")}
                  className="w-full px-6 py-3 bg-blue-steel text-white rounded-xl text-sm font-semibold hover:bg-blue-steel/80 transition-colors"
                >
                  Continue to Dashboard
                </button>
                <button
                  onClick={() => setStep("complete")}
                  className="text-xs text-blue-pale/50 hover:text-blue-pale transition-colors"
                >
                  I&apos;ll connect later
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Complete */}
        {step === "complete" && (
          <div className="flex-1 flex items-center justify-center px-6">
            <div className="max-w-lg text-center">
              <div className="w-16 h-16 bg-accent-green/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                  <path d="M8 16l5 5 11-11" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-white mb-3">You&apos;re all set!</h2>
              <p className="text-blue-pale text-sm leading-relaxed mb-8">
                Your dashboard is ready. You can always update your risk profile or connect more brokerages from Settings.
              </p>
              <button
                onClick={() => router.push("/dashboard")}
                className="px-8 py-3 bg-blue-steel text-white rounded-xl text-sm font-semibold hover:bg-blue-steel/80 transition-colors"
              >
                Go to Dashboard
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
