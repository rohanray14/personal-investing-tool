"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface Message {
  role: "user" | "assistant";
  content: string;
}

export default function OnboardingPage() {
  const { isLoading } = useAuth();
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [started, setStarted] = useState(false);
  const [saving, setSaving] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!isLoading && !started) {
      setStarted(true);
      startConversation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  const getToken = () =>
    typeof window !== "undefined" ? localStorage.getItem("token") : null;

  const startConversation = async () => {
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
      setMessages([{ role: "assistant", content: data.content }]);
    } catch {
      setMessages([{ role: "assistant", content: "Hey! Welcome. Let's get to know you a bit so I can help build your investment strategy. What's your name?" }]);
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
        setTimeout(() => {
          router.push("/dashboard");
        }, 3000);
      }
    } catch {
      // Profile save failed — user can still proceed
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (isLoading) return null;

  return (
    <div className="min-h-screen bg-navy flex flex-col">
      {/* Header */}
      <div className="px-6 py-4 border-b border-navy-mid/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-blue-steel rounded-lg flex items-center justify-center">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 11L4.5 5.5L7.5 7.5L12 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="font-bold text-white text-sm">PIT</span>
        </div>
        <h1 className="text-lg font-semibold text-white mt-3">Welcome to your investing tool</h1>
        <p className="text-sm text-blue-pale">Let&apos;s build your personalized investment strategy</p>
      </div>

      {/* Chat area */}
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
                {msg.content.replace(/```json[\s\S]*?```/, "").trim()}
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
                Setting up your profile... Redirecting to dashboard.
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input */}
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
      </div>
    </div>
  );
}
