from typing import TypedDict


class AgentState(TypedDict):
    user_query: str
    session_id: str
    model: str
    intent: str
    sql_query: str | None
    sql_results: list[dict] | None
    traversal_results: dict | None
    highlighted_nodes: list[str]
    response: str
    error: str | None
    conversation_history: list[dict]
