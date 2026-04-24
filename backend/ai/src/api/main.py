from __future__ import annotations

from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.middlewares.internal_gate import InternalGateMiddleware
from api.middlewares.logging import LoggingMiddleware
from api.routes.dev import router as dev_router
from api.routes.health import router as health_router
from api.routes.ingest import router as ingest_router
from api.routes.internal_invoke import router as internal_invoke_router
from api.routes.telegram import router as telegram_router
from api.routes.transcribe import router as transcribe_router
from engine import sse as sse_bus
from mcp_server.server import mcp
from shared.graph_factory import build_langgraph_stack
from shared.observability import apply_langsmith_env, configure_logging
from shared.settings import get_settings
from shared.valkey import ValkeyClient

log = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_logging()
    s = get_settings()
    apply_langsmith_env(s)
    log.info("app_startup", env=s.env)

    vk = ValkeyClient()
    await vk.connect()
    app.state.valkey = vk
    sse_bus.configure_valkey(vk)

    graph, pg_cp_conn = await build_langgraph_stack(s)
    app.state.graph = graph
    app.state.checkpoint_pg_conn = pg_cp_conn

    yield

    await vk.close()
    if pg_cp_conn is not None:
        await pg_cp_conn.close()


def create_app() -> FastAPI:
    s = get_settings()
    origins = [o.strip() for o in s.cors_origins.split(",") if o.strip()]
    app = FastAPI(title="Cadence AI", lifespan=lifespan)
    app.add_middleware(LoggingMiddleware)
    app.add_middleware(InternalGateMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins
        or [
            "http://localhost:3001",
            "http://127.0.0.1:3001",
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health_router)
    app.include_router(internal_invoke_router, prefix="/internal")
    app.include_router(telegram_router, prefix="/internal")
    app.include_router(transcribe_router, prefix="/internal")
    app.include_router(ingest_router, prefix="/internal")
    app.include_router(dev_router, prefix="/internal")
    app.mount("/internal/mcp", mcp.http_app(path="/", transport="sse"))

    return app


app = create_app()
