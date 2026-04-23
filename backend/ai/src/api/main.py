from __future__ import annotations

from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.middlewares.internal_gate import InternalGateMiddleware
from api.routes.auth import router as auth_router
from api.routes.briefs import router as briefs_router
from api.routes.calendar import router as calendar_router
from api.routes.chat import router as chat_router
from api.routes.commitments import router as commitments_router
from api.routes.dev import router as dev_router
from api.routes.health import router as health_router
from api.routes.interactions import router as interactions_router
from api.routes.people import router as people_router
from api.routes.settings import router as settings_router
from api.routes.telegram import router as telegram_router
from shared.langgraph_runtime import build_langgraph_stack
from shared.observability import apply_langsmith_env
from shared.settings import get_settings
from shared.valkey import ValkeyClient

log = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    apply_langsmith_env(s)

    vk = ValkeyClient()
    await vk.connect()
    app.state.valkey = vk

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
    app = FastAPI(title="Cadence", lifespan=lifespan)
    app.add_middleware(InternalGateMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins or ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health_router)
    app.include_router(auth_router)
    app.include_router(chat_router)
    app.include_router(people_router)
    app.include_router(settings_router)
    app.include_router(interactions_router)
    app.include_router(commitments_router)
    app.include_router(briefs_router)
    app.include_router(calendar_router)
    app.include_router(telegram_router)
    app.include_router(dev_router)

    return app


app = create_app()
