import { useRef, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useChatStore } from "../stores/chatStore";
import { useWebSocket } from "../hooks/useWebSocket";
import { ChatMessage } from "./ChatMessage";

const CHAT_ANIMATIONS = `
  @keyframes chat-dot {
    0%, 80%, 100% { opacity: 0.25; transform: translateY(0); }
    40% { opacity: 1; transform: translateY(-2px); }
  }
  @keyframes chat-cursor-blink {
    0%, 49% { opacity: 1; }
    50%, 100% { opacity: 0; }
  }
`;

function WelcomeGraphGlyph() {
  return (
    <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center">
      <div
        className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br from-teal-500/10 via-zinc-900/40 to-cyan-950/30 shadow-[inset_0_0_0_1px_rgba(45,212,191,0.12)]"
        aria-hidden
      />
      <svg
        viewBox="0 0 64 64"
        className="relative h-11 w-11 text-teal-400/90"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        aria-hidden
      >
        <circle cx="12" cy="20" r="5" className="fill-teal-500/15" />
        <circle cx="52" cy="16" r="5" className="fill-teal-500/15" />
        <circle cx="36" cy="48" r="6" className="fill-teal-500/20" />
        <circle cx="14" cy="46" r="4" className="fill-teal-500/10" />
        <path d="M17 20 L31 44" opacity="0.55" />
        <path d="M47 19 L40 43" opacity="0.55" />
        <path d="M18 45 L30 48" opacity="0.4" />
        <path d="M12 25 L48 18" opacity="0.35" />
      </svg>
      <div className="absolute -bottom-1 flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="h-1 w-1 rounded-full bg-teal-400/70"
            style={{
              animation: `chat-dot 1.2s ease-in-out ${i * 0.15}s infinite`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function StatusChip({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-center py-1">
      <span className="inline-flex items-center gap-2 rounded-full border border-zinc-800/80 bg-zinc-900/60 px-3 py-1.5 text-xs text-zinc-500">
        <span
          className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-zinc-600 border-t-teal-400/90 animate-spin"
          aria-hidden
        />
        <span className="text-zinc-400">{children}</span>
      </span>
    </div>
  );
}

export function ChatPanel() {
  const {
    messages,
    isStreaming,
    streamingContent,
    statusMessage,
    setSessionId,
    clearMessages,
  } = useChatStore();
  const { sendQuery } = useWebSocket();
  const [input, setInput] = useState("");
  const [showResumeBanner, setShowResumeBanner] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const storedSession = localStorage.getItem("sap_session_id");
    if (storedSession && messages.length === 0) {
      setShowResumeBanner(true);
    }
  }, []);

  const handleResumeSession = () => {
    setShowResumeBanner(false);
  };

  const handleNewSession = () => {
    localStorage.removeItem("sap_session_id");
    setSessionId("");
    clearMessages();
    setShowResumeBanner(false);
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    sendQuery(trimmed);
    setInput("");
  };

  return (
    <div className="flex w-[340px] shrink-0 flex-col border-l border-zinc-800/50 bg-zinc-950/60 backdrop-blur-sm">
      <style>{CHAT_ANIMATIONS}</style>
      <div className="relative overflow-hidden border-b border-zinc-800/50 px-4 py-3">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.03) 2px, rgba(255,255,255,0.03) 3px)",
          }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-teal-500/35 to-transparent"
          aria-hidden
        />
        <h2 className="relative text-sm font-semibold tracking-tight text-zinc-100">Chat with Graph</h2>
        <p className="relative mt-0.5 text-xs text-zinc-500">Order to Cash</p>
      </div>

      {showResumeBanner && (
        <div className="border-b border-teal-900/30 bg-gradient-to-r from-teal-950/35 via-zinc-950/40 to-zinc-950/30 px-4 py-3">
          <p className="mb-2 text-xs text-zinc-300">Continue previous session?</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleResumeSession}
              className="rounded-lg bg-teal-700/90 px-3 py-1 text-xs text-white transition-colors hover:bg-teal-600"
            >
              Yes, continue
            </button>
            <button
              type="button"
              onClick={handleNewSession}
              className="rounded-lg bg-zinc-800 px-3 py-1 text-xs text-zinc-300 transition-colors hover:bg-zinc-700"
            >
              New session
            </button>
          </div>
        </div>
      )}

      {messages.length === 0 && !isStreaming && !showResumeBanner && (
        <div className="flex flex-1 items-center justify-center px-6">
          <div className="text-center">
            <WelcomeGraphGlyph />
            <p className="text-sm text-zinc-400">Graph Agent</p>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
              Ask questions about the Order to Cash process. Try &quot;Which products have the most billing
              documents?&quot;
            </p>
          </div>
        </div>
      )}

      {(messages.length > 0 || isStreaming) && (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} />
          ))}

          {isStreaming && streamingContent && (
            <div className="flex justify-start">
              <div className="flex max-w-[85%] gap-2.5">
                <div
                  className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-600/50 bg-gradient-to-br from-zinc-800/90 to-zinc-900/90 text-[11px] font-semibold uppercase tracking-widest text-teal-400/95 shadow-[0_0_0_1px_rgba(45,212,191,0.12)]"
                  aria-hidden
                >
                  A
                </div>
                <div className="min-w-0 rounded-2xl rounded-bl-md border border-zinc-700/35 bg-zinc-900/55 px-4 py-2.5 text-sm leading-relaxed text-zinc-200 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
                  <p className="whitespace-pre-wrap">{streamingContent}</p>
                  <span
                    className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] bg-teal-400/90 align-text-bottom"
                    style={{ animation: "chat-cursor-blink 1s step-end infinite" }}
                    aria-hidden
                  />
                </div>
              </div>
            </div>
          )}

          {statusMessage && !streamingContent && <StatusChip>{statusMessage}</StatusChip>}

          <div ref={messagesEndRef} />
        </div>
      )}

      <form onSubmit={handleSubmit} className="border-t border-zinc-800/50 p-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about orders, billing, deliveries, or customers…"
            disabled={isStreaming}
            className="flex-1 rounded-xl border border-zinc-700/45 bg-zinc-900/80 px-4 py-2.5 text-sm text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-teal-500/40 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            aria-label="Send message"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-[0_0_0_1px_rgba(45,212,191,0.15)] transition-[transform,box-shadow] hover:shadow-[0_4px_20px_-6px_rgba(45,212,191,0.35)] disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </form>
    </div>
  );
}
