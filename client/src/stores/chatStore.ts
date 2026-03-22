import { create } from "zustand";
import type { ChatMessage } from "../types";

interface ChatState {
  messages: ChatMessage[];
  isStreaming: boolean;
  streamingContent: string;
  currentSql: string | null;
  statusMessage: string | null;
  sessionId: string | null;
  selectedModel: string;

  addMessage: (message: ChatMessage) => void;
  appendStreamToken: (token: string) => void;
  finalizeStream: (fullResponse: string) => void;
  setSql: (sql: string | null) => void;
  setStatus: (status: string | null) => void;
  setSessionId: (id: string) => void;
  setSelectedModel: (model: string) => void;
  setStreaming: (streaming: boolean) => void;
  setMessages: (messages: ChatMessage[]) => void;
  clearMessages: () => void;
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  isStreaming: false,
  streamingContent: "",
  currentSql: null,
  statusMessage: null,
  sessionId: localStorage.getItem("sap_session_id"),
  selectedModel: "minimax/minimax-m2.5:free",

  addMessage: (message) =>
    set((state) => ({ messages: [...state.messages, message] })),

  appendStreamToken: (token) =>
    set((state) => ({
      streamingContent: state.streamingContent + token,
      isStreaming: true,
    })),

  finalizeStream: (fullResponse) =>
    set((state) => {
      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: fullResponse,
        sql: state.currentSql ?? undefined,
        timestamp: Date.now(),
      };
      return {
        messages: [...state.messages, assistantMsg],
        streamingContent: "",
        isStreaming: false,
        currentSql: null,
        statusMessage: null,
      };
    }),

  setSql: (sql) => set({ currentSql: sql }),

  setStatus: (status) => set({ statusMessage: status }),

  setSessionId: (id) => {
    localStorage.setItem("sap_session_id", id);
    set({ sessionId: id });
  },

  setSelectedModel: (model) => set({ selectedModel: model }),

  setStreaming: (streaming) => set({ isStreaming: streaming }),

  setMessages: (messages) => set({ messages }),

  clearMessages: () =>
    set({ messages: [], streamingContent: "", currentSql: null, statusMessage: null }),
}));
