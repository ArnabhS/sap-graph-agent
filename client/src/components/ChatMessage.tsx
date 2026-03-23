import { useState } from "react";
import type { ChatMessage as ChatMessageType } from "../types";
import { formatTimestamp } from "../utils/formatters";

interface ChatMessageProps {
  message: ChatMessageType;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const [sqlExpanded, setSqlExpanded] = useState(false);
  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`flex max-w-[88%] gap-2.5 ${isUser ? "flex-row-reverse" : "flex-row items-start"}`}>
        {/* Agent avatar */}
        {!isUser && (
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
        )}

        <div className="min-w-0 flex-1">
          {/* Bubble */}
          <div
            className="rounded-2xl px-4 py-2.5 text-sm leading-relaxed"
            style={
              isUser
                ? {
                    background: "var(--accent)",
                    color: "#fff",
                    borderRadius: "18px 18px 6px 18px",
                    boxShadow: "0 1px 8px rgba(13,115,119,0.18)",
                  }
                : {
                    background: "var(--surface)",
                    color: "var(--text)",
                    border: "1px solid var(--border)",
                    borderRadius: "18px 18px 18px 6px",
                    boxShadow: "0 1px 4px rgba(24,19,15,0.05)",
                  }
            }
            
          >
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>

          {/* SQL toggle */}
          {message.sql && (
            <button
              type="button"
              onClick={() => setSqlExpanded(!sqlExpanded)}
              className="mt-2 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.1em] transition-colors"
              style={{
                background: sqlExpanded ? "#ecfdf5" : "var(--cream)",
                border: "1px solid #a7f3d0",
                color: "#065f46",
                fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              sql
              <span style={{ opacity: 0.6 }}>{sqlExpanded ? "▴" : "▾"}</span>
            </button>
          )}

          {message.sql && sqlExpanded && (
            <pre
              className="mt-2 overflow-x-auto rounded-lg p-3 text-[11px] leading-relaxed"
              style={{
                background: "#f6fffe",
                border: "1px solid #a7f3d0",
                color: "#065f46",
                fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              <code>{message.sql}</code>
            </pre>
          )}

          <p
            className="mt-1.5 text-[10px] tabular-nums"
            style={{ color: "var(--text-faint)", textAlign: isUser ? "right" : "left" }}
          >
            {formatTimestamp(message.timestamp)}
          </p>
        </div>
      </div>
    </div>
  );
}
