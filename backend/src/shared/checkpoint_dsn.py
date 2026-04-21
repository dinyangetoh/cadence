"""Convert SQLAlchemy async URL (asyncpg) to psycopg DSN for LangGraph AsyncPostgresSaver."""


def to_psycopg_dsn(database_url: str) -> str:
    if database_url.startswith("postgresql+asyncpg://"):
        return database_url.replace("postgresql+asyncpg://", "postgresql://", 1)
    return database_url
