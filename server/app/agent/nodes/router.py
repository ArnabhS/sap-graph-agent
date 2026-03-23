import logging

from langchain_core.messages import HumanMessage, SystemMessage

from app.agent.state import AgentState
from app.llm.client import create_llm

logger = logging.getLogger(__name__)

ROUTER_SYSTEM_PROMPT = """You are an intent classifier for an SAP Order-to-Cash data analysis system.

Classify the user's query into exactly one of these categories:

- conversational: Greetings, casual messages (hi, hello, hey, thanks, bye), questions about the conversation itself (e.g. "what did I ask?", "do you remember?", "what was my first question?", "what have we discussed?"), or any follow-up that references prior dialogue rather than data.

- sql_query: Questions about aggregations, counts, totals, filtering, comparisons, rankings, averages, sums, or listing specific records. Examples: "total revenue by organization", "which products have the most orders", "show orders for customer X".

- graph_traversal: Questions about tracing flows, finding paths between entities, exploring relationships, checking completeness of O2C chains, or navigating connections. Examples: "trace the flow of billing document X", "find orders with incomplete deliveries", "what is connected to sales order Y".

- rejected: Questions completely unrelated to SAP Order-to-Cash data AND not conversational in nature. Examples: "write me a poem", "what's the weather?", "explain quantum physics".

Respond with ONLY the category name: conversational, sql_query, graph_traversal, or rejected. No explanation."""


async def router_node(state: AgentState) -> dict:
    llm = create_llm(model=state.get("model"))

    # Include recent conversation for context-aware routing of follow-up questions
    history_context = ""
    if state.get("conversation_history"):
        recent = state["conversation_history"][-4:]
        history_context = "\n\nRecent conversation:\n" + "\n".join(
            f"{'User' if m['role'] == 'user' else 'Assistant'}: {m['content'][:200]}" for m in recent
        )

    messages = [
        SystemMessage(content=ROUTER_SYSTEM_PROMPT),
        HumanMessage(content=f"{state['user_query']}{history_context}"),
    ]

    response = await llm.ainvoke(messages)
    intent = response.content.strip().lower().replace('"', "").replace("'", "")

    valid_intents = {"conversational", "sql_query", "graph_traversal", "rejected"}
    if intent not in valid_intents:
        logger.warning("Router returned unexpected intent '%s', defaulting to sql_query", intent)
        intent = "sql_query"

    logger.info("Router classified query as: %s", intent)
    return {"intent": intent}
