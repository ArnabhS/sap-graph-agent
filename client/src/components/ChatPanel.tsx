import {
  useRef,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useChatStore } from "../stores/chatStore";
import { useWebSocket } from "../hooks/useWebSocket";
import { ChatMessage } from "./ChatMessage";

const CHAT_ANIMATIONS = `
  @keyframes chat-dot {
    0%, 80%, 100% { opacity: 0.25; transform: translateY(0); }
    40%            { opacity: 1;    transform: translateY(-2px); }
  }
  @keyframes cursor-blink {
    0%, 49% { opacity: 1; }
    50%, 100%{ opacity: 0; }
  }
`;

function WelcomeState() {
  return (
    <div className="flex flex-1 items-center justify-center px-6">
      <div
        className="w-full max-w-[270px] rounded-2xl p-6 text-center"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          boxShadow: "0 2px 16px rgba(24,19,15,0.05)",
        }}
      >
        {/* Graph glyph */}
        <div
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl"
          style={{ background: "var(--accent-light)", border: "1px solid rgba(13,115,119,0.2)" }}
        >
          <svg
            viewBox="0 0 56 56"
            className="h-9 w-9"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            strokeLinecap="round"
            aria-hidden
          >
            <circle cx="11" cy="17" r="5" fill="var(--accent)" fillOpacity="0.12" />
            <circle cx="46" cy="13" r="5" fill="var(--accent)" fillOpacity="0.12" />
            <circle cx="33" cy="43" r="6" fill="var(--accent)" fillOpacity="0.15" />
            <circle cx="13" cy="41" r="4" fill="var(--accent)" fillOpacity="0.08" />
            <path d="M16 17 L28 39" opacity="0.5" />
            <path d="M41 16 L36 38" opacity="0.5" />
            <path d="M17 40 L27 43" opacity="0.4" />
            <path d="M11 22 L42 16" opacity="0.3" />
          </svg>
        </div>

        <p
          className="text-sm font-semibold"
          style={{ color: "var(--text)", letterSpacing: "-0.01em" }}
        >
          Graph Agent
        </p>
        <p
          className="mt-1.5 text-xs leading-relaxed"
          style={{ color: "var(--text-muted)" }}
        >
          Ask about orders, deliveries, billing, or payments.{" "}
          <span style={{ color: "var(--accent)", fontStyle: "italic" }}>
            &ldquo;Which products have the most billing documents?&rdquo;
          </span>
        </p>

        {/* Animated dots */}
        <div className="mt-4 flex justify-center gap-1.5" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-1.5 w-1.5 rounded-full"
              style={{
                background: "var(--accent)",
                opacity: 0.35,
                animation: `chat-dot 1.4s ease-in-out ${i * 0.18}s infinite`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function StatusChip({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-center py-1">
      <span
        className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs"
        style={{
          background: "var(--cream)",
          border: "1px solid var(--border)",
          color: "var(--text-muted)",
        }}
      >
        <span
          className="h-3 w-3 shrink-0 animate-spin rounded-full border-2"
          style={{ borderColor: "var(--border)", borderTopColor: "var(--accent)" }}
          aria-hidden
        />
        {children}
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

  const handleResumeSession = () => setShowResumeBanner(false);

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
    <div
      className="flex w-[340px] shrink-0 flex-col"
      style={{
        background: "var(--cream)",
        borderLeft: "1px solid var(--border)",
      }}
    >
      <style>{CHAT_ANIMATIONS}</style>

      {/* Panel header */}
      <div
        className="relative px-5 py-3.5"
        style={{
          background: "var(--surface)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <h2
          className="text-sm font-semibold leading-none"
          style={{ color: "var(--text)", letterSpacing: "-0.01em" }}
        >
          Chat with Graph
        </h2>
        <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
          Order to Cash
        </p>
      </div>

      {/* Session resume banner */}
      {showResumeBanner && (
        <div
          className="px-5 py-3.5"
          style={{
            background: "var(--accent-light)",
            borderBottom: "1px solid rgba(13,115,119,0.2)",
          }}
        >
          <p className="mb-2.5 text-xs font-medium" style={{ color: "var(--accent-hover)" }}>
            Continue previous session?
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleResumeSession}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
              style={{ background: "var(--accent)" }}
            >
              Yes, continue
            </button>
            <button
              type="button"
              onClick={handleNewSession}
              className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                color: "var(--text-muted)",
              }}
            >
              New session
            </button>
          </div>
        </div>
      )}

      {/* Welcome or messages */}
      {messages.length === 0 && !isStreaming && !showResumeBanner ? (
        <WelcomeState />
      ) : (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} />
          ))}

          {/* Streaming bubble */}
          {isStreaming && streamingContent && (
            <div className="flex justify-start">
              <div className="flex max-w-[88%] gap-2.5 items-start">
                <div
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tracking-wide select-none"
                  style={{
                    background: "var(--accent-light)",
                    color: "var(--accent)",
                    border: "1px solid rgba(13,115,119,0.25)",
                  }}
                  aria-hidden
                >
                  A
                </div>
                <div
                  className="min-w-0 rounded-2xl px-4 py-2.5 text-sm leading-relaxed"
                  style={{
                    background: "var(--surface)",
                    color: "var(--text)",
                    border: "1px solid var(--border)",
                    borderRadius: "18px 18px 18px 6px",
                    boxShadow: "0 1px 4px rgba(24,19,15,0.05)",
                  }}
                >
                  <p className="whitespace-pre-wrap">{streamingContent}</p>
                  <span
                    className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] align-text-bottom"
                    style={{
                      background: "var(--accent)",
                      animation: "cursor-blink 0.9s step-end infinite",
                    }}
                    aria-hidden
                  />
                </div>
              </div>
            </div>
          )}

          {statusMessage && !streamingContent && (
            <StatusChip>{statusMessage}</StatusChip>
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Input form */}
      <form
        onSubmit={handleSubmit}
        className="p-3"
        style={{
          background: "var(--surface)",
          borderTop: "1px solid var(--border)",
        }}
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about orders, deliveries, customers…"
            disabled={isStreaming}
            className="flex-1 rounded-xl px-4 py-2.5 text-sm outline-none transition-all disabled:opacity-50"
            style={{
              background: "var(--cream)",
              border: "1px solid var(--border)",
              color: "var(--text)",
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = "var(--accent)";
              e.currentTarget.style.boxShadow = "0 0 0 3px rgba(13,115,119,0.08)";
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = "var(--border)";
              e.currentTarget.style.boxShadow = "none";
            }}
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            aria-label="Send message"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: "var(--accent)", color: "#fff" }}
            onMouseEnter={(e) => {
              if (!e.currentTarget.disabled)
                e.currentTarget.style.background = "var(--accent-hover)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "var(--accent)";
            }}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden
            >
              <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </form>
    </div>
  );
}
