import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

import db.models  # noqa: F401 — register SQLModel tables
from shared.settings import get_settings
from sqlmodel import SQLModel

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Prisma (Nest) owns these tables; autogenerate must not emit drops for them.
PRISMA_OWNED_TABLES = frozenset(
    {
        "users",
        "user_settings",
        "people",
        "interactions",
        "commitments",
        "calendar_connections",
        "telegram_links",
        "chat_threads",
        "chat_messages",
    }
)


def include_object(object, name, type_, reflected, compare_to):
    if type_ == "table" and name in PRISMA_OWNED_TABLES:
        return False
    return True


target_metadata = SQLModel.metadata


def get_url() -> str:
    return get_settings().database_url.replace("+asyncpg", "")


def run_migrations_offline() -> None:
    url = get_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object,
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata, include_object=include_object)

    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    configuration = config.get_section(config.config_ini_section) or {}
    configuration["sqlalchemy.url"] = get_settings().database_url
    connectable = async_engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
