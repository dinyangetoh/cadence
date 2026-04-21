from __future__ import annotations

from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.memory import MemorySaver

from agents.graph import build_graph
from api.auth.routes import router as auth_router
from api.chat.routes import router as chat_router
from api.dev.routes import router as dev_router
from api.interactions.routes import router as interactions_router
from api.people.routes import router as people_router
from api.telegram.routes import router as telegram_router
from shared.checkpoint_dsn import to_psycopg_dsn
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

    dsn = to_psycopg_dsn(s.database_url)
    pg_cp_conn = None
    checkpointer = None
    try:
        from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
        from psycopg import AsyncConnection
        from psycopg.rows import dict_row

        pg_cp_conn = await AsyncConnection.connect(
            dsn, autocommit=True, prepare_threshold=0, row_factory=dict_row
        )
        checkpointer = AsyncPostgresSaver(conn=pg_cp_conn)
        await checkpointer.setup()
    except Exception:
        log.exception("checkpoint_postgres_unavailable_using_memory")
        if pg_cp_conn is not None:
            await pg_cp_conn.close()
            pg_cp_conn = None
        checkpointer = MemorySaver()

    app.state.graph = build_graph(checkpointer=checkpointer)
    app.state.checkpoint_pg_conn = pg_cp_conn

    yield

    await vk.close()
    if pg_cp_conn is not None:
        await pg_cp_conn.close()


def create_app() -> FastAPI:
    s = get_settings()
    origins = [o.strip() for o in s.cors_origins.split(",") if o.strip()]
    app = FastAPI(title="SocialOrbit", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins or ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(auth_router)
    app.include_router(chat_router)
    app.include_router(people_router)
    app.include_router(interactions_router)
    app.include_router(telegram_router)
    app.include_router(dev_router)

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    return app


app = create_app()
