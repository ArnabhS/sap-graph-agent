import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
import type { ForceGraphMethods } from "react-force-graph-2d";
import { useGraphStore } from "../stores/graphStore";
import { useGraph } from "../hooks/useGraph";
import { NodeDetail } from "./NodeDetail";
import type { GraphEdge, GraphNode } from "../types";
import { NODE_COLORS } from "../types";
import { formatNodeType } from "../utils/formatters";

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
    <div className="pointer-events-none absolute bottom-4 left-4 z-10 max-h-48 max-w-[min(100%,240px)] overflow-y-auto rounded-xl border border-zinc-700/40 bg-zinc-950/70 px-3 py-2 shadow-lg backdrop-blur-xl">
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
        Types
      </p>
      <ul className="space-y-1">
        {entries.map(([type, color]) => (
          <li key={type} className="flex items-center gap-2 text-[11px] text-zinc-400">
            <span
              className="h-2 w-2 shrink-0 rounded-full shadow-[0_0_10px_currentColor]"
              style={{ color, backgroundColor: color }}
            />
            <span className="min-w-0 truncate font-mono">{type}</span>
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
    if (!n || n.x === undefined || n.y === undefined || !graphRef.current) {
      return;
    }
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
        if (!expandedTypes.has(nodeType)) {
          expandType(nodeType);
        }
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
      if (!nid.startsWith("TYPE:")) {
        expandNode(nid);
      }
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

  const graphData = {
    nodes: nodes.map((n) => ({ ...n })),
    links: edges.map((e) => ({ source: e.source, target: e.target, type: e.type })),
  };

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
        { extra: 22, alpha: 0.028 },
        { extra: 16, alpha: 0.045 },
        { extra: 12, alpha: 0.065 },
        { extra: 8, alpha: 0.095 },
        { extra: 5, alpha: 0.13 },
        { extra: 3, alpha: 0.17 },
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
        ctx.fillStyle = "#e4e4e7";
        ctx.fillText(String(node.label), node.x, node.y + radius + 2);
      }
    },
    [highlightedNodeIds]
  );

  const handleNodeHover = useCallback((node: GraphNode | null) => {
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
    <div className="relative flex-1 bg-[#050507]">
      {loading && (
        <div
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          aria-busy="true"
          aria-label="Loading graph"
        >
          <div className="flex flex-col items-center gap-3 rounded-xl border border-zinc-800/60 bg-zinc-950/80 px-5 py-4 shadow-xl backdrop-blur-sm">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-700 border-t-zinc-300" />
            <span className="text-xs font-medium tracking-wide text-zinc-500">Loading</span>
          </div>
        </div>
      )}

      <ForceGraph2D
        ref={graphRef}
        graphData={graphData}
        nodeCanvasObject={paintNode}
        nodePointerAreaPaint={(
          node: GraphNode,
          paintColor: string,
          ctx: CanvasRenderingContext2D,
          _globalScale: number
        ) => {
          if (node.x === undefined || node.y === undefined) return;
          const id = node.id?.toString() ?? "";
          const r = id.startsWith("TYPE:") ? 8 : 4;
          ctx.beginPath();
          ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
          ctx.fillStyle = paintColor;
          ctx.fill();
        }}
        linkColor={() => "#27272a"}
        linkWidth={0.5}
        linkDirectionalArrowLength={3}
        linkDirectionalArrowRelPos={1}
        onNodeClick={handleNodeClick}
        onNodeHover={handleNodeHover}
        onZoom={updateHoverScreenPos}
        onZoomEnd={updateHoverScreenPos}
        onRenderFramePost={updateHoverScreenPos}
        backgroundColor="#050507"
        cooldownTicks={100}
      />

      {hoveredNode && hoverScreen && (
        <div
          className="pointer-events-none absolute z-20 max-w-[min(90vw,240px)] -translate-x-1/2 -translate-y-[calc(100%+8px)] rounded-lg border border-zinc-700/50 bg-zinc-950/90 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 shadow-lg backdrop-blur-md"
          style={{ left: hoverScreen.x, top: hoverScreen.y }}
        >
          {hoveredNode.id?.toString().startsWith("TYPE:") ? (
            <span className="font-mono text-zinc-300">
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
