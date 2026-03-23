import logging

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig

from app.agent.state import AgentState
from app.llm.client import create_llm

logger = logging.getLogger(__name__)

CONVERSATIONAL_SYSTEM_PROMPT = """You are a helpful AI assistant embedded in an SAP Order-to-Cash analytics tool.

Your role here is to:
- Respond warmly to greetings and casual messages
- Answer questions about the current conversation — recall what the user asked, what you answered, and in what order
- Politely remind the user what this tool is primarily for (analyzing SAP O2C data: orders, deliveries, billing, payments, customers, products) when appropriate, without being dismissive

Be concise and friendly. When the user asks about memory or history (e.g. "what was my first question?", "do you remember what I asked?"), look at the conversation history provided and answer accurately."""


async def conversational_node(state: AgentState, config: RunnableConfig) -> dict:
    """Handle greetings and memory/history queries using full conversation context."""
    llm = create_llm(model=state.get("model"), streaming=True)

    messages: list = [SystemMessage(content=CONVERSATIONAL_SYSTEM_PROMPT)]

    history = state.get("conversation_history", [])
    # conversation_history already includes the current user message as the last entry.
    # Feed the full history as a proper message sequence so the LLM can recall it.
    for entry in history:
        role = entry.get("role", "")
        content = entry.get("content", "")
        if role == "user":
            messages.append(HumanMessage(content=content))
        elif role == "assistant":
            messages.append(AIMessage(content=content))

    response = await llm.ainvoke(messages, config=config)
    logger.info("Conversational response generated")
    return {"response": response.content}
