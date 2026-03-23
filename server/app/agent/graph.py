from langgraph.graph import END, START, StateGraph

from app.agent.nodes.conversational import conversational_node
from app.agent.nodes.formatter import formatter_node
from app.agent.nodes.graph_traversal import graph_traversal_node
from app.agent.nodes.router import router_node
from app.agent.nodes.sql_query import sql_query_node
from app.agent.state import AgentState

REJECTION_MESSAGE = "I can only help with SAP Order-to-Cash data — orders, deliveries, billing, payments, customers, products, and plants. Please ask a question about those topics."


async def rejection_node(state: AgentState) -> dict:
    return {"response": REJECTION_MESSAGE}


def _route_intent(state: AgentState) -> str:
    intent = state.get("intent", "rejected")
    if intent == "sql_query":
        return "sql_query"
    elif intent == "graph_traversal":
        return "graph_traversal"
    elif intent == "conversational":
        return "conversational"
    return "rejected"


def build_agent_graph():
    builder = StateGraph(AgentState)

    builder.add_node("router", router_node)
    builder.add_node("sql_query", sql_query_node)
    builder.add_node("graph_traversal", graph_traversal_node)
    builder.add_node("formatter", formatter_node)
    builder.add_node("conversational", conversational_node)
    builder.add_node("rejected", rejection_node)

    builder.add_edge(START, "router")
    builder.add_conditional_edges(
        "router",
        _route_intent,
        {
            "sql_query": "sql_query",
            "graph_traversal": "graph_traversal",
            "conversational": "conversational",
            "rejected": "rejected",
        },
    )
    builder.add_edge("sql_query", "formatter")
    builder.add_edge("graph_traversal", "formatter")
    builder.add_edge("formatter", END)
    builder.add_edge("conversational", END)
    builder.add_edge("rejected", END)

    return builder.compile()


agent_graph = build_agent_graph()
