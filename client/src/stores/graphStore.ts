import { create } from "zustand";
import type { GraphNode, GraphEdge } from "../types";

interface GraphState {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNode: GraphNode | null;
  highlightedNodeIds: Set<string>;
  expandedTypes: Set<string>;
  loading: boolean;

  setGraphData: (nodes: GraphNode[], edges: GraphEdge[]) => void;
  selectNode: (node: GraphNode | null) => void;
  setHighlights: (ids: string[]) => void;
  clearHighlights: () => void;
  addExpandedNodes: (nodes: GraphNode[], edges: GraphEdge[]) => void;
  addExpandedType: (type: string) => void;
  setLoading: (loading: boolean) => void;
}

export const useGraphStore = create<GraphState>((set) => ({
  nodes: [],
  edges: [],
  selectedNode: null,
  highlightedNodeIds: new Set(),
  expandedTypes: new Set(),
  loading: false,

  setGraphData: (nodes, edges) => set({ nodes, edges }),

  selectNode: (node) => set({ selectedNode: node }),

  setHighlights: (ids) => set({ highlightedNodeIds: new Set(ids) }),

  clearHighlights: () => set({ highlightedNodeIds: new Set() }),

  addExpandedNodes: (newNodes, newEdges) =>
    set((state) => {
      const existingIds = new Set(state.nodes.map((n) => n.id));
      const uniqueNodes = newNodes.filter((n) => !existingIds.has(n.id));
      const existingEdgeKeys = new Set(
        state.edges.map((e) => `${e.source}-${e.target}`)
      );
      const uniqueEdges = newEdges.filter(
        (e) => !existingEdgeKeys.has(`${e.source}-${e.target}`)
      );
      return {
        nodes: [...state.nodes, ...uniqueNodes],
        edges: [...state.edges, ...uniqueEdges],
      };
    }),

  addExpandedType: (type) =>
    set((state) => ({
      expandedTypes: new Set([...state.expandedTypes, type]),
    })),

  setLoading: (loading) => set({ loading }),
}));
