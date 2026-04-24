from __future__ import annotations

import logging
import os
from typing import Any

import structlog

from shared.settings import Settings


def apply_langsmith_env(settings: Settings) -> None:
    if not settings.langsmith_api_key:
        return
    os.environ["LANGCHAIN_TRACING_V2"] = "true"
    os.environ["LANGCHAIN_API_KEY"] = settings.langsmith_api_key
    if settings.langsmith_project:
        os.environ["LANGCHAIN_PROJECT"] = settings.langsmith_project
    if settings.langsmith_endpoint:
        ep = settings.langsmith_endpoint.rstrip("/")
        os.environ["LANGSMITH_ENDPOINT"] = ep
        os.environ["LANGCHAIN_ENDPOINT"] = ep


def _inject_app_context(
    logger: Any, method_name: str, event_dict: dict[str, Any]
) -> dict[str, Any]:
    event_dict.setdefault("app", "cadence")
    event_dict.setdefault("env", os.getenv("ENV", "development"))
    return event_dict


def configure_logging() -> None:
    env = os.getenv("ENV", "development")

    shared_processors: list[Any] = [
        structlog.contextvars.merge_contextvars,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.add_log_level,
        structlog.processors.CallsiteParameterAdder(
            [
                structlog.processors.CallsiteParameter.MODULE,
                structlog.processors.CallsiteParameter.FUNC_NAME,
            ]
        ),
        _inject_app_context,
        structlog.processors.StackInfoRenderer(),
    ]

    if env == "development":
        processors: list[Any] = [*shared_processors, structlog.dev.ConsoleRenderer()]
    else:
        processors = [
            *shared_processors,
            structlog.processors.ExceptionRenderer(),
            structlog.processors.JSONRenderer(),
        ]

    structlog.configure(
        processors=processors,
        wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
        context_class=dict,
        logger_factory=structlog.PrintLoggerFactory(),
        cache_logger_on_first_use=False,
    )


def get_logger():
    return structlog.get_logger()
