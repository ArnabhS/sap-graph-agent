import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
import type { ForceGraphMethods } from "react-force-graph-2d";
import { useGraphStore } from "../stores/graphStore";
import { useGraph } from "../hooks/useGraph";
import { NodeDetail } from "./NodeDetail";
import type { GraphEdge, GraphNode } from "../types";
import { NODE_COLORS } from "../types";
import { formatNodeType } from "../utils/formatters";

function useContainerSize(ref: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      setSize({ width, height });
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function GraphTypeLegend({ nodes }: { nodes: GraphNode[] }) {
  const entries = useMemo(() => {
    const seen = new Map<string, string>();
    for (const n of nodes) {
      const id = String(n.id ?? "");
      if (id.startsWith("TYPE:")) {
        const t = id.replace("TYPE:", "");
        if (!seen.has(t)) seen.set(t, NODE_COLORS[t] || "#71717a");
      } else if (n.type) {
        const t = n.type;
        if (!seen.has(t)) {
          seen.set(t, (typeof n.color === "string" && n.color) || NODE_COLORS[t] || "#71717a");
        }
      }
    }
    if (seen.size === 0) {
      return Object.entries(NODE_COLORS).sort(([a], [b]) => a.localeCompare(b));
    }
    return [...seen.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [nodes]);

  return (
    <div
      className="pointer-events-none absolute bottom-4 left-4 z-10 max-h-52 max-w-[200px] overflow-y-auto rounded-xl px-3 py-2.5"
      style={{
        background: "rgba(255,255,255,0.88)",
        border: "1px solid #e8e4db",
        backdropFilter: "blur(8px)",
        boxShadow: "0 2px 12px rgba(24,19,15,0.08)",
      }}
    >
      <p
        className="mb-2 text-[9px] font-semibold uppercase tracking-widest"
        style={{ color: "#8a8078" }}
      >
        Node types
      </p>
      <ul className="space-y-1.5">
        {entries.map(([type, color]) => (
          <li key={type} className="flex items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}88` }}
            />
            <span
              className="min-w-0 truncate text-[11px]"
              style={{ color: "#18130f", fontFamily: "'JetBrains Mono', monospace" }}
            >
              {type}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function GraphCanvas() {
  const {
    nodes,
    edges,
    selectedNode,
    highlightedNodeIds,
    expandedTypes,
    loading,
    selectNode,
  } = useGraphStore();
  const { fetchSummary, expandType, expandNode, fetchNodeDetail } = useGraph();
  const graphRef = useRef<ForceGraphMethods<GraphNode, GraphEdge>>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);
  const { width: canvasWidth, height: canvasHeight } = useContainerSize(containerRef);

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    if (highlightedNodeIds.size > 0 && graphRef.current) {
      const highlighted = nodes.filter((n) => highlightedNodeIds.has(n.id));
      if (highlighted.length > 0) {
        const first = highlighted[0];
        if (first.x !== undefined && first.y !== undefined) {
          graphRef.current.centerAt(first.x, first.y, 800);
          graphRef.current.zoom(2, 800);
        }
      }
    }
  }, [highlightedNodeIds, nodes]);

  const [connectionCount, setConnectionCount] = useState<number | undefined>();
  const pendingSelectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverNodeRef = useRef<GraphNode | null>(null);
  const hoverPosRef = useRef({ x: 0, y: 0 });
  const [hoverScreen, setHoverScreen] = useState<{ x: number; y: number } | null>(null);
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);

  const updateHoverScreenPos = useCallback(() => {
    const n = hoverNodeRef.current;
    if (!n || n.x === undefined || n.y === undefined || !graphRef.current) return;
    const p = graphRef.current.graph2ScreenCoords(n.x, n.y);
    const { x: lx, y: ly } = hoverPosRef.current;
    if (Math.abs(p.x - lx) < 0.25 && Math.abs(p.y - ly) < 0.25) return;
    hoverPosRef.current = { x: p.x, y: p.y };
    setHoverScreen({ x: p.x, y: p.y });
  }, []);

  useEffect(() => {
    if (!hoveredNode) return;
    const id = window.requestAnimationFrame(() => updateHoverScreenPos());
    return () => cancelAnimationFrame(id);
  }, [hoveredNode, nodes, updateHoverScreenPos]);

  useEffect(() => {
    return () => {
      if (pendingSelectRef.current) clearTimeout(pendingSelectRef.current);
    };
  }, []);

  const runNodeSelect = useCallback(
    async (node: GraphNode) => {
      const nid = String(node.id ?? "");
      if (nid.startsWith("TYPE:")) {
        const nodeType = nid.replace("TYPE:", "");
        if (!expandedTypes.has(nodeType)) expandType(nodeType);
        return;
      }
      const [detail, neighborsRes] = await Promise.all([
        fetchNodeDetail(nid),
        fetch(`/api/graph/node/${encodeURIComponent(nid)}/neighbors`).then((r) => r.json()),
      ]);
      setConnectionCount(neighborsRes.count ?? 0);
      selectNode(detail as GraphNode);
    },
    [expandedTypes, expandType, fetchNodeDetail, selectNode]
  );

  const expandNeighbors = useCallback(
    (node: GraphNode) => {
      const nid = String(node.id ?? "");
      if (!nid.startsWith("TYPE:")) expandNode(nid);
    },
    [expandNode]
  );

  const handleNodeClick = useCallback(
    (node: GraphNode, event: MouseEvent) => {
      if (event.detail >= 2) {
        if (pendingSelectRef.current) {
          clearTimeout(pendingSelectRef.current);
          pendingSelectRef.current = null;
        }
        expandNeighbors(node);
        return;
      }
      pendingSelectRef.current = window.setTimeout(() => {
        pendingSelectRef.current = null;
        void runNodeSelect(node);
      }, 280);
    },
    [expandNeighbors, runNodeSelect]
  );

  // Memoize by nodes/edges identity only — hoveredNode state changes must NOT recreate
  // this object, otherwise force-graph restarts the physics simulation on every hover.
  const graphData = useMemo(() => ({
    nodes: nodes.map((n) => ({ ...n })),
    links: edges.map((e) => ({ source: e.source, target: e.target, type: e.type })),
  }), [nodes, edges]);

  const paintNode = useCallback(
    (node: GraphNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
      if (node.x === undefined || node.y === undefined) return;

      const id = node.id?.toString() ?? "";
      const isHighlighted = highlightedNodeIds.has(id);
      const isTypeNode = id.startsWith("TYPE:");
      const radius = isTypeNode ? 8 : isHighlighted ? 5 : 3;
      const color = (node.color as string) || "#888";
      const rgb = hexToRgb(color);

      const glowLayers = [
        { extra: 18, alpha: 0.06 },
        { extra: 13, alpha: 0.1 },
        { extra: 9, alpha: 0.15 },
        { extra: 6, alpha: 0.2 },
        { extra: 4, alpha: 0.28 },
        { extra: 2, alpha: 0.35 },
      ];

      if (isHighlighted) {
        for (const { extra, alpha } of glowLayers) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, radius + extra, 0, 2 * Math.PI);
          if (rgb) {
            ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
          } else {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = color;
          }
          ctx.fill();
        }
        if (!rgb) ctx.globalAlpha = 1;
      }

      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();

      if (isTypeNode && node.label) {
        const fontPx = Math.max(2, 4 / globalScale);
        ctx.font = `${fontPx}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = "#18130f";
        ctx.fillText(String(node.label), node.x, node.y + radius + 2);
      }
    },
    [highlightedNodeIds]
  );

  const handleNodeHover = useCallback((node: GraphNode | null) => {
    // Unpin the previously hovered node so simulation can resume naturally
    const prev = hoverNodeRef.current;
    if (prev && prev !== node) {
      (prev as any).fx = undefined;
      (prev as any).fy = undefined;
    }

    // Pin the newly hovered node in place so it doesn't drift while the user aims
    if (node && node.x !== undefined && node.y !== undefined) {
      (node as any).fx = node.x;
      (node as any).fy = node.y;
    }

    hoverNodeRef.current = node;
    setHoveredNode(node);

    if (!node || node.x === undefined || node.y === undefined || !graphRef.current) {
      setHoverScreen(null);
      return;
    }
    const p = graphRef.current.graph2ScreenCoords(node.x, node.y);
    hoverPosRef.current = { x: p.x, y: p.y };
    setHoverScreen({ x: p.x, y: p.y });
  }, []);

  return (
    <div ref={containerRef} className="relative flex-1 overflow-hidden" style={{ background: "#f5f4f0" }}>
      {/* Loading overlay */}
      {loading && (
        <div
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          aria-busy="true"
          aria-label="Loading graph"
        >
          <div
            className="flex flex-col items-center gap-3 rounded-2xl px-6 py-5"
            style={{
              background: "rgba(249,248,245,0.92)",
              border: "1px solid rgba(232,228,219,0.9)",
              backdropFilter: "blur(12px)",
              boxShadow: "0 8px 32px rgba(24,19,15,0.15)",
            }}
          >
            <div
              className="h-7 w-7 animate-spin rounded-full border-2"
              style={{ borderColor: "#e8e4db", borderTopColor: "#0d7377" }}
            />
            <span className="text-xs font-medium" style={{ color: "#18130f" }}>
              Building graph…
            </span>
          </div>
        </div>
      )}

      <ForceGraph2D
        ref={graphRef}
        graphData={graphData}
        width={canvasWidth || undefined}
        height={canvasHeight || undefined}
        nodeCanvasObject={paintNode}
        nodePointerAreaPaint={(
          node: GraphNode,
          paintColor: string,
          ctx: CanvasRenderingContext2D,
        ) => {
          if (node.x === undefined || node.y === undefined) return;
          const id = node.id?.toString() ?? "";
          const r = id.startsWith("TYPE:") ? 8 : 4;
          ctx.beginPath();
          ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
          ctx.fillStyle = paintColor;
          ctx.fill();
        }}
        linkColor={() => "#c8c3b8"}
        linkWidth={0.8}
        linkDirectionalArrowLength={3}
        linkDirectionalArrowRelPos={1}
        onNodeClick={handleNodeClick}
        onNodeHover={handleNodeHover}
        onZoom={updateHoverScreenPos}
        onZoomEnd={updateHoverScreenPos}
        onRenderFramePost={updateHoverScreenPos}
        backgroundColor="#f5f4f0"
        cooldownTicks={120}
        d3AlphaDecay={0.04}
        d3VelocityDecay={0.4}
      />

      {/* Hover tooltip — light themed */}
      {hoveredNode && hoverScreen && (
        <div
          className="pointer-events-none absolute z-20 max-w-[min(90vw,200px)] -translate-x-1/2 -translate-y-[calc(100%+8px)] rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
          style={{
            left: hoverScreen.x,
            top: hoverScreen.y,
            background: "rgba(249,248,245,0.95)",
            border: "1px solid var(--border)",
            color: "var(--text)",
            backdropFilter: "blur(8px)",
            boxShadow: "0 4px 12px rgba(24,19,15,0.12)",
          }}
        >
          {hoveredNode.id?.toString().startsWith("TYPE:") ? (
            <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>
              {formatNodeType(String(hoveredNode.id).replace(/^TYPE:/, ""))}
            </span>
          ) : (
            <span>{formatNodeType(String(hoveredNode.type))}</span>
          )}
        </div>
      )}

      <GraphTypeLegend nodes={nodes} />

      {selectedNode && (
        <NodeDetail
          node={selectedNode}
          connectionCount={connectionCount}
          onClose={() => {
            setConnectionCount(undefined);
            selectNode(null);
          }}
        />
      )}
    </div>
  );
}
