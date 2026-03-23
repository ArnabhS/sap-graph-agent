from langchain_openai import ChatOpenAI

from app.core.settings import settings

AVAILABLE_MODELS = {
    "anthropic/claude-3.5-haiku": "Claude 3.5 Haiku",
    "anthropic/claude-sonnet-4.5": "Claude Sonnet 4.5",
    "anthropic/claude-sonnet-4.6": "Claude Sonnet 4.6",
    "minimax/minimax-m2.5:free": "MiniMax M2.5 (Free)",
    "minimax/minimax-m2.7": "MiniMax M2.7",
}


def create_llm(model: str | None = None, streaming: bool = False) -> ChatOpenAI:
    model_id = model or settings.default_model
    if model_id not in AVAILABLE_MODELS:
        model_id = settings.default_model

    return ChatOpenAI(
        model=model_id,
        openai_api_key=settings.openrouter_api_key,
        openai_api_base="https://openrouter.ai/api/v1",
        streaming=streaming,
        temperature=0,
        max_tokens=4096,
    )
