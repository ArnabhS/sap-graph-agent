import { useCallback, useEffect, useState } from "react";
import type { GraphNode } from "../types";
import { formatNodeType } from "../utils/formatters";

interface NodeDetailProps {
  node: GraphNode;
  connectionCount?: number;
  onClose: () => void;
}

const HIDDEN_KEYS = new Set([
  "id",
  "type",
  "color",
  "label",
  "x",
  "y",
  "vx",
  "vy",
  "fx",
  "fy",
  "count",
  "__indexColor",
  "index",
]);
const MAX_VISIBLE_FIELDS = 10;
const CONNECTION_DOTS = 12;

function ConnectionViz({
  count,
  accent,
}: {
  count: number;
  accent: string;
}) {
  const filled = Math.min(CONNECTION_DOTS, Math.max(0, count));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5" aria-hidden>
        {Array.from({ length: CONNECTION_DOTS }, (_, i) => (
          <span
            key={i}
            className="h-1.5 flex-1 min-w-0 rounded-full transition-colors duration-200"
            style={{
              backgroundColor:
                i < filled ? accent : "rgba(63, 63, 70, 0.45)",
              boxShadow:
                i < filled ? `0 0 6px ${accent}55` : undefined,
            }}
          />
        ))}
      </div>
      <div className="flex items-center justify-end gap-2 text-zinc-500">
        <span className="font-mono tabular-nums text-zinc-400">{count}</span>
      </div>
    </div>
  );
}

export function NodeDetail({ node, connectionCount, onClose }: NodeDetailProps) {
  const fields = Object.entries(node).filter(([key]) => !HIDDEN_KEYS.has(key));
  const visibleFields = fields.slice(0, MAX_VISIBLE_FIELDS);
  const hiddenCount = fields.length - visibleFields.length;

  const accent = node.color ?? "#71717a";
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
      className={`absolute top-4 left-4 z-20 w-80 overflow-hidden rounded-2xl border border-zinc-700/50 bg-zinc-900/90 shadow-2xl backdrop-blur-xl transition-all duration-300 ease-out ${
        mounted ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
      }`}
    >
      <div
        className="h-1 w-full"
        style={{
          background: `linear-gradient(90deg, ${accent}, ${accent}99, transparent)`,
          boxShadow: `0 0 20px ${accent}44`,
        }}
      />
      <div className="flex items-center justify-between border-b border-zinc-800/50 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-zinc-100">
            {formatNodeType(node.type)}
          </h3>
          <button
            type="button"
            onClick={() => void copyId()}
            className="group mt-0.5 w-full cursor-pointer text-left font-mono text-xs text-zinc-500 transition-colors hover:text-zinc-300"
            title="Copy id"
          >
            <span className="break-all">{node.id}</span>
            <span className="ml-2 inline-block text-[10px] uppercase tracking-wide text-zinc-600 group-hover:text-zinc-400">
              {copied ? "Copied" : "Copy"}
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 text-lg leading-none text-zinc-500 transition-colors hover:text-zinc-300"
          aria-label="Close"
        >
          ×
        </button>
      </div>
      <div className="max-h-72 space-y-1.5 overflow-y-auto px-4 py-3 text-xs">
        {visibleFields.map(([key, value]) => (
          <div key={key} className="flex justify-between gap-3">
            <span className="shrink-0 text-zinc-500">{key}</span>
            <span className="truncate text-right font-mono text-zinc-300">
              {typeof value === "object" ? JSON.stringify(value) : String(value ?? "—")}
            </span>
          </div>
        ))}
        {hiddenCount > 0 && (
          <p className="pt-1 italic text-zinc-600">+{hiddenCount} more fields</p>
        )}
      </div>
      <div className="border-t border-zinc-800/50 px-4 py-3 text-xs text-zinc-500">
        <p className="mb-2 font-medium uppercase tracking-wide text-zinc-600">
          Connections
        </p>
        {connectionCount !== undefined ? (
          <ConnectionViz count={connectionCount} accent={accent} />
        ) : (
          <span className="text-zinc-600">—</span>
        )}
      </div>
    </div>
  );
}
