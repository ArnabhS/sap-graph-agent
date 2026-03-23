import { useCallback, useEffect, useRef } from "react";
import { useChatStore } from "../stores/chatStore";
import { useGraphStore } from "../stores/graphStore";
import type { WSResponse, ChatMessage } from "../types";

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sessionIdRef = useRef<string | null>(null);
  const {
    addMessage,
    appendStreamToken,
    finalizeStream,
    setSql,
    setStatus,
    setSessionId,
    setStreaming,
    setMessages,
    sessionId,
  } = useChatStore();

  const MODEL = "anthropic/claude-3.5-haiku";
  const { setHighlights } = useGraphStore();

  // Keep ref in sync to avoid reconnection loops from sessionId state changes
  sessionIdRef.current = sessionId;

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const sid = sessionIdRef.current;
    const params = sid ? `?session_id=${sid}` : "";
    // Derive WebSocket URL from the env variable, swapping http(s) → ws(s)
    const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";
    const wsBase = apiBase.replace(/^http/, "ws");
    const ws = new WebSocket(`${wsBase}/ws/chat${params}`);

    ws.onopen = () => {
      wsRef.current = ws;
    };

    ws.onmessage = (event) => {
      const data: WSResponse = JSON.parse(event.data);

      switch (data.type) {
        case "session":
          if (data.session_id) setSessionId(data.session_id);
          break;
        case "history":
          if ((data as any).messages) {
            const restored: ChatMessage[] = (data as any).messages.map((m: any) => ({
              id: crypto.randomUUID(),
              role: m.role,
              content: m.content,
              timestamp: Date.now(),
            }));
            setMessages(restored);
          }
          break;
        case "status":
          setStatus(data.message ?? null);
          break;
        case "sql":
          setSql(data.query ?? null);
          break;
        case "stream":
          if (data.token) appendStreamToken(data.token);
          break;
        case "highlights":
          if (data.node_ids) setHighlights(data.node_ids);
          break;
        case "done":
          if (data.full_response) finalizeStream(data.full_response);
          break;
        case "error":
          finalizeStream(data.message ?? "An error occurred.");
          break;
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      setStreaming(false);
      setStatus(null);
      reconnectTimer.current = setTimeout(connect, 3000);
    };

    ws.onerror = () => ws.close();
  }, []); // No sessionId dependency — uses ref to avoid reconnection loop

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const sendQuery = useCallback(
    (message: string) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

      const userMsg = {
        id: crypto.randomUUID(),
        role: "user" as const,
        content: message,
        timestamp: Date.now(),
      };
      addMessage(userMsg);
      setStreaming(true);

      wsRef.current.send(
        JSON.stringify({
          type: "query",
          message,
          model: MODEL,
          conversation_id: crypto.randomUUID(),
        })
      );
    },
    [addMessage, setStreaming]
  );

  return { sendQuery, isConnected: wsRef.current?.readyState === WebSocket.OPEN };
}
