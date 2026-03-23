import { useEffect, useState } from "react";
import { useGraphStore } from "../stores/graphStore";
import { formatNodeType } from "../utils/formatters";

function GraphIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="5" cy="5" r="2.5" fill="var(--accent)" fillOpacity="0.8" />
      <circle cx="19" cy="7" r="2.5" fill="var(--accent)" fillOpacity="0.4" />
      <circle cx="8" cy="19" r="2.5" fill="var(--accent)" fillOpacity="0.4" />
      <circle cx="18" cy="18" r="2.5" fill="var(--accent)" fillOpacity="0.6" />
      <path
        d="M7 6.5h6M13 6.5L10.5 17M10.5 17l-3.5 1.5M15 18l2.5-9.5"
        stroke="var(--accent)"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeOpacity="0.6"
      />
    </svg>
  );
}

const SEP = (
  <span style={{ color: "var(--text-faint)", fontSize: "0.7rem", userSelect: "none" }}>
    /
  </span>
);

export function Header() {
  const { nodes, edges, selectedNode, expandedTypes, highlightedNodeIds } = useGraphStore();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.ok && setConnected(true))
      .catch(() => {});
  }, []);

  // Derive the right-most breadcrumb segment from graph state
  const instanceNodes = nodes.filter((n) => !String(n.id).startsWith("TYPE:"));
  const totalNodes = instanceNodes.length > 0 ? instanceNodes.length : nodes.length;
  const totalEdges = edges.filter((e) => e.type !== "INSTANCE_OF").length;

  // Build breadcrumb trail
  const crumbs: { label: string; sub?: string }[] = [
    { label: "Order to Cash" },
  ];

  if (selectedNode) {
    const nodeId = String(selectedNode.id ?? "");
    if (!nodeId.startsWith("TYPE:")) {
      crumbs.push({
        label: formatNodeType(selectedNode.type ?? ""),
        sub: nodeId.length > 20 ? nodeId.slice(0, 20) + "…" : nodeId,
      });
    } else {
      crumbs.push({ label: formatNodeType(nodeId.replace("TYPE:", "")) });
    }
  } else if (highlightedNodeIds.size > 0) {
    crumbs.push({ label: `${highlightedNodeIds.size} highlighted` });
  } else if (expandedTypes.size > 0) {
    const last = [...expandedTypes].at(-1)!;
    crumbs.push({ label: formatNodeType(last) });
  }

  return (
    <header
      className="relative flex h-12 shrink-0 items-center justify-between px-5"
      style={{
        background: "var(--surface)",
        borderBottom: "1px solid var(--border)",
      }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[1px]"
        style={{
          background:
            "linear-gradient(90deg, transparent, var(--accent) 30%, var(--accent) 70%, transparent)",
          opacity: 0.15,
        }}
        aria-hidden
      />

      {/* Left: dynamic breadcrumb */}
      <div className="flex items-center gap-2.5">
        <span className="relative flex h-2 w-2 shrink-0" title={connected ? "Connected" : "Connecting"}>
          <span
            className="absolute inline-flex h-full w-full animate-ping rounded-full"
            style={{ background: connected ? "#22c55e" : "#f59e0b", opacity: 0.4 }}
          />
          <span
            className="relative inline-flex h-2 w-2 rounded-full"
            style={{ background: connected ? "#22c55e" : "#f59e0b" }}
          />
        </span>

        <GraphIcon />

        <nav className="flex items-center gap-2" aria-label="Graph context">
          <span className="text-sm" style={{ color: "var(--text-muted)", fontWeight: 400 }}>
            Mapping
          </span>

          {crumbs.map((crumb, i) => (
            <span key={i} className="flex items-center gap-2">
              {SEP}
              <span className="flex flex-col leading-none">
                <span
                  className="text-sm"
                  style={{
                    color: i === crumbs.length - 1 ? "var(--text)" : "var(--text-muted)",
                    fontWeight: i === crumbs.length - 1 ? 600 : 400,
                    letterSpacing: "-0.015em",
                  }}
                >
                  {crumb.label}
                </span>
                {crumb.sub && (
                  <span
                    className="text-[9px] leading-none mt-0.5"
                    style={{
                      color: "var(--text-faint)",
                      fontFamily: "'JetBrains Mono', monospace",
                    }}
                  >
                    {crumb.sub}
                  </span>
                )}
              </span>
            </span>
          ))}
        </nav>
      </div>

      {/* Right: live graph stats */}
      {totalNodes > 0 && (
        <div
          className="flex items-center gap-1.5 text-[11px] tabular-nums"
          style={{
            color: "var(--text-faint)",
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          <span>{totalNodes.toLocaleString()} nodes</span>
          <span style={{ color: "var(--border)" }}>·</span>
          <span>{totalEdges.toLocaleString()} edges</span>
        </div>
      )}
    </header>
  );
}
