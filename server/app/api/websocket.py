import json
import logging
import uuid

import redis.asyncio as aioredis
from fastapi import WebSocket, WebSocketDisconnect

from app.agent.graph import agent_graph
from app.agent.state import AgentState
from app.core.settings import settings

logger = logging.getLogger(__name__)

_redis: aioredis.Redis | None = None
_memory_sessions: dict[str, list[dict]] = {}


async def init_redis():
    global _redis
    if not settings.redis_url:
        logger.warning("No REDIS_URL configured — using in-memory session storage")
        return
    try:
        _redis = aioredis.from_url(settings.redis_url, decode_responses=True)
        await _redis.ping()
        logger.info("Connected to Redis")
    except Exception as e:
        logger.warning("Redis connection failed (%s) — falling back to in-memory storage", e)
        _redis = None


async def _get_history(session_id: str) -> list[dict]:
    if _redis:
        try:
            data = await _redis.get(f"session:{session_id}")
            if data:
                return json.loads(data)
        except Exception as e:
            logger.warning("Redis read failed: %s", e)
    return _memory_sessions.get(session_id, [])


async def _save_history(session_id: str, history: list[dict]):
    trimmed = history[-20:]
    if _redis:
        try:
            await _redis.set(f"session:{session_id}", json.dumps(trimmed), ex=settings.session_ttl)
            return
        except Exception as e:
            logger.warning("Redis write failed: %s", e)
    _memory_sessions[session_id] = trimmed


async def websocket_handler(websocket: WebSocket):
    session_id = websocket.query_params.get("session_id") or str(uuid.uuid4())
    await websocket.accept()
    await websocket.send_json({"type": "session", "session_id": session_id})

    history = await _get_history(session_id)
    if history:
        await websocket.send_json({"type": "history", "messages": history})

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_json({"type": "error", "message": "Invalid JSON"})
                continue

            if data.get("type") != "query":
                continue

            user_message = data.get("message", "").strip()
            model = data.get("model", settings.default_model)
            if not user_message:
                continue

            history = await _get_history(session_id)
            history.append({"role": "user", "content": user_message})

            await websocket.send_json({"type": "status", "status": "routing", "message": "Classifying your question..."})

            initial_state: AgentState = {
                "user_query": user_message,
                "session_id": session_id,
                "model": model,
                "intent": "",
                "sql_query": None,
                "sql_results": None,
                "traversal_results": None,
                "highlighted_nodes": [],
                "response": "",
                "error": None,
                "conversation_history": history,
            }

            try:
                final_state = None
                async for event_type, event_data in agent_graph.astream(
                    initial_state,
                    stream_mode=["updates", "messages"],
                ):
                    if event_type == "updates":
                        for node_name, update in event_data.items():
                            if node_name == "router":
                                intent = update.get("intent", "")
                                status_map = {
                                    "sql_query": ("generating_sql", "Generating SQL query..."),
                                    "graph_traversal": ("traversing", "Analyzing graph relationships..."),
                                    "conversational": ("thinking", ""),
                                    "rejected": ("rejected", ""),
                                }
                                if intent in status_map:
                                    st, msg = status_map[intent]
                                    if msg:
                                        await websocket.send_json({"type": "status", "status": st, "message": msg})

                            if node_name == "sql_query":
                                sql = update.get("sql_query")
                                if sql:
                                    await websocket.send_json({"type": "sql", "query": sql})
                                    await websocket.send_json({"type": "status", "status": "formatting", "message": "Composing answer..."})

                            if node_name == "graph_traversal":
                                await websocket.send_json({"type": "status", "status": "formatting", "message": "Composing answer..."})

                            if node_name in ("formatter", "conversational", "rejected"):
                                final_state = update

                    elif event_type == "messages":
                        msg_chunk, metadata = event_data
                        streaming_nodes = {"formatter", "conversational"}
                        if msg_chunk.content and metadata.get("langgraph_node") in streaming_nodes:
                            await websocket.send_json({"type": "stream", "token": msg_chunk.content})

                if final_state:
                    response_text = final_state.get("response", "")
                    highlighted = final_state.get("highlighted_nodes", [])

                    if highlighted:
                        await websocket.send_json({"type": "highlights", "node_ids": highlighted})

                    await websocket.send_json({"type": "done", "full_response": response_text})

                    history.append({"role": "assistant", "content": response_text})
                    await _save_history(session_id, history)

            except Exception as e:
                logger.exception("Agent pipeline error")
                await websocket.send_json({"type": "error", "message": "I'm having trouble processing your request. Please try again."})

    except WebSocketDisconnect:
        logger.info("WebSocket disconnected: session %s", session_id)
