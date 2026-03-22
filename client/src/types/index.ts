export interface GraphNode {
  id: string;
  type: string;
  label?: string;
  count?: number;
  color?: string;
  x?: number;
  y?: number;
  [key: string]: unknown;
}

export interface GraphEdge {
  source: string;
  target: string;
  type: string;
  count?: number;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  sql?: string;
  timestamp: number;
}

export interface WSMessage {
  type: "query";
  message: string;
  model?: string;
  conversation_id?: string;
}

export interface WSResponse {
  type: "status" | "sql" | "stream" | "highlights" | "done" | "error" | "session" | "history";
  status?: string;
  message?: string;
  query?: string;
  token?: string;
  node_ids?: string[];
  full_response?: string;
  session_id?: string;
  messages?: ChatMessage[];
}

export interface ModelOption {
  id: string;
  name: string;
}

export const NODE_COLORS: Record<string, string> = {
  SalesOrder: "#3b82f6",
  SalesOrderItem: "#60a5fa",
  Delivery: "#22c55e",
  DeliveryItem: "#4ade80",
  BillingDocument: "#f97316",
  BillingDocumentItem: "#fb923c",
  JournalEntry: "#8b5cf6",
  Payment: "#a855f7",
  Customer: "#ef4444",
  Product: "#14b8a6",
  Plant: "#f59e0b",
};
