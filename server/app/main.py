import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.core.settings import settings
from app.api.websocket import init_redis, websocket_handler
from app.core.database import close_connections, get_write_connection
from app.graph.manager import GraphManager
from app.ingestion.graph_builder import build_graph
from app.ingestion.loader import ingest_all

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting up — ingesting data...")
    conn = get_write_connection()
    ingest_all(conn)

    logger.info("Building graph...")
    graph = build_graph(conn)
    GraphManager.initialize(graph)

    await init_redis()

    logger.info("Startup complete")
    yield

    close_connections()
    logger.info("Shutdown complete")


app = FastAPI(title="SAP Graph Agent", lifespan=lifespan)

_origins = [o.strip() for o in settings.allowed_origins.split(",")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.websocket("/ws/chat")
async def ws_chat(websocket: WebSocket):
    await websocket_handler(websocket)
