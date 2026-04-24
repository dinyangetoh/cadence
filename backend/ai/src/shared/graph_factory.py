from __future__ import annotations

from typing import Any

import structlog
from langgraph.checkpoint.memory import MemorySaver
from psycopg import sql

from graph.builder import build_graph
from shared.checkpoint_dsn import to_psycopg_dsn
from shared.settings import Settings, get_settings

log = structlog.get_logger()

# Isolated schema so checkpoint DDL never collides with app tables / orphaned pg types in public.
_CHECKPOINT_SCHEMA = "langgraph_checkpoint"


async def build_langgraph_stack(settings: Settings | None = None) -> tuple[Any, Any | None]:
    """Return (compiled_graph, psycopg_async_conn_or_none). Caller must close conn when shutting down."""
    s = settings or get_settings()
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
        await pg_cp_conn.execute(
            sql.SQL("CREATE SCHEMA IF NOT EXISTS {}").format(sql.Identifier(_CHECKPOINT_SCHEMA))
        )
        await pg_cp_conn.execute(
            sql.SQL("SET search_path TO {}, public").format(sql.Identifier(_CHECKPOINT_SCHEMA))
        )
        checkpointer = AsyncPostgresSaver(conn=pg_cp_conn)
        await checkpointer.setup()
    except Exception:
        log.exception("checkpoint_postgres_unavailable_using_memory")
        if pg_cp_conn is not None:
            await pg_cp_conn.close()
            pg_cp_conn = None
        checkpointer = MemorySaver()

    graph = build_graph(checkpointer=checkpointer)
    return graph, pg_cp_conn
