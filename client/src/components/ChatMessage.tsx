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
      <div
        className={`flex max-w-[85%] gap-2.5 ${isUser ? "flex-row-reverse order-1" : "flex-row items-start"}`}
      >
        {!isUser && (
          <div
            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-600/50 bg-gradient-to-br from-zinc-800/90 to-zinc-900/90 text-[11px] font-semibold uppercase tracking-widest text-teal-400/95 shadow-[0_0_0_1px_rgba(45,212,191,0.12)]"
            aria-hidden
          >
            A
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div
            className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed transition-[box-shadow,transform,border-color] duration-200 ${
              isUser
                ? "rounded-br-md border border-teal-500/25 bg-gradient-to-br from-teal-900/85 via-teal-950/80 to-cyan-950/75 text-teal-50 shadow-[0_1px_0_0_rgba(45,212,191,0.08)] hover:border-teal-400/35 hover:shadow-[0_4px_24px_-8px_rgba(45,212,191,0.25)]"
                : "rounded-bl-md border border-zinc-700/35 bg-zinc-900/55 text-zinc-200 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] hover:border-zinc-600/50 hover:bg-zinc-900/70"
            }`}
          >
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>

          {message.sql && (
            <button
              type="button"
              onClick={() => setSqlExpanded(!sqlExpanded)}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-950/50 px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-emerald-400/95 shadow-[0_0_0_1px_rgba(16,185,129,0.08)] transition-colors hover:border-emerald-400/40 hover:bg-emerald-950/70 hover:text-emerald-300"
            >
              <span className="text-emerald-500/80">●</span>
              <span>sql</span>
              <span className="text-emerald-500/70" aria-hidden>
                {sqlExpanded ? "▴" : "▾"}
              </span>
            </button>
          )}

          {message.sql && sqlExpanded && (
            <pre className="mt-2 overflow-x-auto rounded-lg border border-zinc-800/80 bg-[#070a09] p-3 font-mono text-[11px] leading-relaxed text-emerald-400/85 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.06),0_8px_32px_-12px_rgba(0,0,0,0.6)]">
              <code className="text-emerald-400/90">{message.sql}</code>
            </pre>
          )}

          <p
            className={`mt-1.5 text-[10px] tabular-nums text-zinc-600 ${isUser ? "text-right" : "text-left"}`}
          >
            {formatTimestamp(message.timestamp)}
          </p>
        </div>
      </div>
    </div>
  );
}
