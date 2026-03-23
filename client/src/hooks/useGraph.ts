import { useCallback } from "react";
import { useGraphStore } from "../stores/graphStore";
import type { GraphNode, GraphEdge } from "../types";
import { NODE_COLORS } from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

export function useGraph() {
  const { setGraphData, addExpandedNodes, addExpandedType, setLoading } =
    useGraphStore();

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/graph/summary`);
      const data = await res.json();
      const nodes: GraphNode[] = data.nodes.map((n: GraphNode) => ({
        ...n,
        label: `${n.type} (${n.count})`,
        color: n.color || NODE_COLORS[n.type] || "#888",
      }));
      setGraphData(nodes, data.edges);
    } finally {
      setLoading(false);
    }
  }, [setGraphData, setLoading]);

  const expandType = useCallback(
    async (nodeType: string) => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/graph/nodes?type=${nodeType}&limit=50`);
        const data = await res.json();
        const color = NODE_COLORS[nodeType] || "#888";
        const newNodes: GraphNode[] = data.nodes.map((n: GraphNode) => ({
          ...n,
          color,
          label: n.id,
        }));
        const newEdges: GraphEdge[] = newNodes.map((n) => ({
          source: `TYPE:${nodeType}`,
          target: n.id,
          type: "INSTANCE_OF",
        }));
        addExpandedNodes(newNodes, newEdges);
        addExpandedType(nodeType);
      } finally {
        setLoading(false);
      }
    },
    [addExpandedNodes, addExpandedType, setLoading]
  );

  const expandNode = useCallback(
    async (nodeId: string) => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/graph/node/${encodeURIComponent(nodeId)}/neighbors`);
        const data = await res.json();
        const newNodes: GraphNode[] = data.neighbors.map((n: Record<string, unknown>) => ({
          id: n.id as string,
          type: (n.type as string) || "Unknown",
          color: NODE_COLORS[(n.type as string) || ""] || "#888",
          label: n.id as string,
        }));
        const newEdges: GraphEdge[] = data.neighbors.map((n: Record<string, unknown>) => {
          if (n.direction === "incoming") {
            return { source: n.id as string, target: nodeId, type: (n.edge_type as string) || "" };
          }
          return { source: nodeId, target: n.id as string, type: (n.edge_type as string) || "" };
        });
        addExpandedNodes(newNodes, newEdges);
      } finally {
        setLoading(false);
      }
    },
    [addExpandedNodes, setLoading]
  );

  const fetchNodeDetail = useCallback(async (nodeId: string) => {
    const res = await fetch(`${API_BASE}/api/graph/node/${encodeURIComponent(nodeId)}`);
    return await res.json();
  }, []);

  return { fetchSummary, expandType, expandNode, fetchNodeDetail };
}
