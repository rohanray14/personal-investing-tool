"use client";

import { useState, useRef, useEffect, useCallback } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface Message {
  role: "user" | "assistant";
  content: string;
}

export default function ChatPanel({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  const getToken = () =>
    typeof window !== "undefined" ? localStorage.getItem("token") : null;

  const sendWithText = useCallback(
    (text: string) => {
      setInput("");
      sendMessageWithText(text);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, streaming]
  );

  const sendMessageWithText = async (text: string) => {
    if (!text || streaming) return;

    const userMsg: Message = { role: "user", content: text };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInput("");
    setStreaming(true);

    // Add empty assistant message to stream into
    const assistantMsg: Message = { role: "assistant", content: "" };
    setMessages([...updatedMessages, assistantMsg]);

    try {
      const res = await fetch(`${API_BASE}/api/chat/portfolio`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Request failed: ${res.status}`);
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) throw new Error("No response body");

      let fullText = "";
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Process complete SSE lines
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6);
          if (payload === "[DONE]") break;

          try {
            const chunk = JSON.parse(payload);
            fullText += chunk;
            setMessages((prev) => {
              const updated = [...prev];
              updated[updated.length - 1] = {
                role: "assistant",
                content: fullText,
              };
              return updated;
            });
          } catch {
            // Skip malformed chunks
          }
        }
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Something went wrong";
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: `Sorry, I ran into an issue: ${errorMessage}`,
        };
        return updated;
      });
    } finally {
      setStreaming(false);
    }
  };

  const sendMessage = useCallback(() => {
    const text = input.trim();
    if (!text || streaming) return;
    setInput("");
    sendMessageWithText(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, streaming]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 w-full sm:w-[420px] bg-white border-l border-sand-200 shadow-2xl z-50 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-sand-200">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-forest-700 flex items-center justify-center">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
            >
              <path
                d="M8 2C4.7 2 2 4.7 2 8s2.7 6 6 6 6-2.7 6-6-2.7-6-6-6zm0 10.5c-.4 0-.8-.3-.8-.8s.3-.8.8-.8.8.3.8.8-.4.8-.8.8zm.8-3.3c0 .4-.3.8-.8.8s-.8-.3-.8-.8V5.8c0-.4.3-.8.8-.8s.8.3.8.8v3.4z"
                fill="#B3C5B6"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-forest-800">
              Portfolio Advisor
            </h3>
            <p className="text-xs text-sand-400">
              Ask about your portfolio
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="w-8 h-8 rounded-lg hover:bg-sand-100 flex items-center justify-center transition-colors"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
          >
            <path
              d="M4 4L12 12M12 4L4 12"
              stroke="#B8A67E"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-12 h-12 rounded-2xl bg-sage-100 flex items-center justify-center mb-3">
              <svg
                width="22"
                height="22"
                viewBox="0 0 22 22"
                fill="none"
              >
                <path
                  d="M11 2C5.5 2 1 6.5 1 12c0 2 .6 3.8 1.6 5.3L1 21l3.7-1.6c1.5 1 3.3 1.6 5.3 1.6 5.5 0 10-4.5 10-10S16.5 2 11 2z"
                  stroke="#6B8F72"
                  strokeWidth="1.5"
                  fill="none"
                />
              </svg>
            </div>
            <p className="text-sm font-medium text-forest-800 mb-1">
              How can I help?
            </p>
            <p className="text-xs text-sand-400 max-w-[260px]">
              Ask about your holdings, tax strategy, rebalancing, or
              anything about your portfolio.
            </p>

            {/* Suggested prompts */}
            <div className="mt-5 space-y-2 w-full">
              {[
                "How is my portfolio doing?",
                "Any tax loss harvesting opportunities?",
                "Should I rebalance?",
                "What are my biggest risks?",
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => sendWithText(prompt)}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl border border-sand-200 text-sm text-forest-700 hover:bg-sand-100/50 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-4">
          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-forest-700 text-white rounded-br-md"
                    : "bg-sand-100 text-forest-800 rounded-bl-md"
                }`}
              >
                {msg.content || (
                  <div className="flex items-center gap-1.5 py-1">
                    <div
                      className="w-1.5 h-1.5 bg-sand-300 rounded-full animate-bounce"
                      style={{ animationDelay: "0ms" }}
                    />
                    <div
                      className="w-1.5 h-1.5 bg-sand-300 rounded-full animate-bounce"
                      style={{ animationDelay: "150ms" }}
                    />
                    <div
                      className="w-1.5 h-1.5 bg-sand-300 rounded-full animate-bounce"
                      style={{ animationDelay: "300ms" }}
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input */}
      <div className="border-t border-sand-200 px-4 py-3">
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={streaming ? "Thinking..." : "Ask about your portfolio..."}
            disabled={streaming}
            className="flex-1 bg-sand-100/50 border border-sand-200 rounded-xl px-4 py-2.5 text-sm text-forest-800 placeholder-sand-400 focus:outline-none focus:border-sage-400 focus:ring-1 focus:ring-sage-400 disabled:opacity-50"
          />
          <button
            onClick={sendMessage}
            disabled={!input.trim() || streaming}
            className="px-4 py-2.5 bg-forest-700 text-white rounded-xl text-sm font-medium hover:bg-forest-800 disabled:opacity-40 transition-colors"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
            >
              <path
                d="M14 2L7 9M14 2L9.5 14L7 9M14 2L2 6.5L7 9"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
