import json
import logging
import re

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig

from app.agent.state import AgentState
from app.graph.models import NODE_PREFIX
from app.llm.client import create_llm

logger = logging.getLogger(__name__)

FORMATTER_SYSTEM_PROMPT = """You are a helpful assistant that explains SAP Order-to-Cash data analysis results in clear, concise natural language.

Given a user's question and the raw query results, provide a clear answer. Rules:
- Reference actual data from the results — never invent or hallucinate values
- Use specific numbers, IDs, and names from the results
- Format large result sets as summaries (e.g., "The top 5 products by billing count are...")
- Keep responses concise but complete
- If results are empty, say so clearly
- When mentioning entity IDs, use their full form (e.g., sales order 740506, billing document 90504248)"""

PREFIX_PATTERN = re.compile(
    r"\b(" + "|".join(re.escape(p) for p in NODE_PREFIX.values()) + r"):([A-Za-z0-9\-]+)"
)


def _extract_node_ids(text: str) -> list[str]:
    return [f"{m.group(1)}:{m.group(2)}" for m in PREFIX_PATTERN.finditer(text)]


async def formatter_node(state: AgentState, config: RunnableConfig) -> dict:
    """Format results into natural language.

    Uses llm.ainvoke() so that LangGraph's messages stream mode
    can transparently intercept and emit tokens to the WebSocket handler.
    The config parameter is required for proper context propagation in async nodes.
    """
    if state.get("error"):
        return {"response": f"I encountered an issue: {state['error']}"}

    llm = create_llm(model=state.get("model"), streaming=True)

    results_context = ""
    if state.get("sql_results") is not None:
        results_data = state["sql_results"][:50]
        results_context = f"SQL Query: {state.get('sql_query', 'N/A')}\nResults ({len(state['sql_results'])} rows):\n{json.dumps(results_data, indent=2, default=str)}"
    elif state.get("traversal_results") is not None:
        results_context = f"Graph Traversal Results:\n{json.dumps(state['traversal_results'], indent=2, default=str)}"
    else:
        return {"response": "No results were generated for your query."}

    messages = [
        SystemMessage(content=FORMATTER_SYSTEM_PROMPT),
        HumanMessage(content=f"User question: {state['user_query']}\n\n{results_context}"),
    ]

    # Use ainvoke — LangGraph's messages stream mode intercepts the LLM callback
    # and streams tokens to the WebSocket handler automatically.
    response = await llm.ainvoke(messages, config=config)
    full_response = response.content

    highlighted = list(state.get("highlighted_nodes", []))
    if state.get("sql_results"):
        for row in state["sql_results"][:20]:
            for val in row.values():
                if isinstance(val, str):
                    highlighted.extend(_extract_node_ids(val))

    return {"response": full_response, "highlighted_nodes": highlighted}
