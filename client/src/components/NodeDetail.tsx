import { useCallback, useEffect, useState } from "react";
import type { GraphNode } from "../types";
import { formatNodeType } from "../utils/formatters";

interface NodeDetailProps {
  node: GraphNode;
  connectionCount?: number;
  onClose: () => void;
}

const HIDDEN_KEYS = new Set([
  "id", "type", "color", "label", "x", "y",
  "vx", "vy", "fx", "fy", "count", "__indexColor", "index",
]);

const MAX_VISIBLE_FIELDS = 10;
const CONNECTION_DOTS = 10;

function ConnectionViz({ count, accent }: { count: number; accent: string }) {
  const filled = Math.min(CONNECTION_DOTS, Math.max(0, count));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1" aria-hidden>
        {Array.from({ length: CONNECTION_DOTS }, (_, i) => (
          <span
            key={i}
            className="h-1.5 flex-1 min-w-0 rounded-full transition-colors duration-200"
            style={{
              backgroundColor: i < filled ? accent : "#e8e4db",
              boxShadow: i < filled ? `0 0 4px ${accent}55` : undefined,
            }}
          />
        ))}
      </div>
      <p
        className="text-right tabular-nums text-xs"
        style={{ color: "#8a8078", fontFamily: "'JetBrains Mono', monospace" }}
      >
        {count} connections
      </p>
    </div>
  );
}

export function NodeDetail({ node, connectionCount, onClose }: NodeDetailProps) {
  const fields = Object.entries(node).filter(([key]) => !HIDDEN_KEYS.has(key));
  const visibleFields = fields.slice(0, MAX_VISIBLE_FIELDS);
  const hiddenCount = fields.length - visibleFields.length;

  const accent = node.color ?? "#0d7377";
  const [mounted, setMounted] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const copyId = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(node.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }, [node.id]);

  return (
    <div
      className={`absolute top-4 left-4 z-20 w-80 overflow-hidden rounded-2xl shadow-2xl transition-all duration-300 ease-out ${
        mounted ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
      }`}
      style={{
        background: "var(--surface)",
        border: "1px solid var(--border)",
        boxShadow: "0 8px 40px rgba(24,19,15,0.12), 0 2px 8px rgba(24,19,15,0.06)",
      }}
    >
      {/* Colored accent bar */}
      <div
        className="h-1 w-full"
        style={{
          background: `linear-gradient(90deg, ${accent}, ${accent}99, transparent)`,
        }}
      />

      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ borderBottom: "1px solid var(--border-soft)" }}
      >
        <div className="min-w-0 flex-1">
          <h3
            className="text-sm font-semibold leading-none"
            style={{ color: "var(--text)", letterSpacing: "-0.01em" }}
          >
            {formatNodeType(node.type)}
          </h3>
          <button
            type="button"
            onClick={() => void copyId()}
            className="group mt-1 flex items-center gap-1.5 text-left"
            title="Copy ID"
          >
            <span
              className="break-all text-[11px]"
              style={{
                color: "var(--text-muted)",
                fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              {node.id}
            </span>
            <span
              className="shrink-0 rounded px-1 py-0.5 text-[9px] font-medium uppercase tracking-wide transition-colors"
              style={{
                background: copied ? "#e0f4f3" : "var(--cream)",
                color: copied ? "var(--accent)" : "var(--text-faint)",
                border: "1px solid var(--border)",
              }}
            >
              {copied ? "✓" : "copy"}
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="ml-3 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-lg leading-none transition-colors"
          style={{ color: "var(--text-muted)", background: "var(--cream)" }}
          aria-label="Close"
        >
          ×
        </button>
      </div>

      {/* Fields */}
      <div className="max-h-64 space-y-1.5 overflow-y-auto px-4 py-3 text-xs">
        {visibleFields.map(([key, value]) => (
          <div key={key} className="flex justify-between gap-3">
            <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>{key}</span>
            <span
              className="truncate text-right"
              style={{
                color: "var(--text)",
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: "0.7rem",
              }}
            >
              {typeof value === "object" ? JSON.stringify(value) : String(value ?? "—")}
            </span>
          </div>
        ))}
        {hiddenCount > 0 && (
          <p className="pt-1 text-[11px] italic" style={{ color: "var(--text-faint)" }}>
            +{hiddenCount} more fields
          </p>
        )}
      </div>

      {/* Connections */}
      <div
        className="px-4 py-3 text-xs"
        style={{ borderTop: "1px solid var(--border-soft)" }}
      >
        <p
          className="mb-2 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-faint)" }}
        >
          Connections
        </p>
        {connectionCount !== undefined ? (
          <ConnectionViz count={connectionCount} accent={accent} />
        ) : (
          <span style={{ color: "var(--text-faint)" }}>—</span>
        )}
      </div>
    </div>
  );
}
