from __future__ import annotations

import asyncio
import json
import os

import structlog

from shared.langgraph_runtime import build_langgraph_stack
from shared.observability import apply_langsmith_env, configure_logging
from shared.settings import get_settings
from shared.valkey import ValkeyClient
from workers.brief_job import run_brief_from_sqs_body
from workers.nudge_job import run_nudge_from_sqs_body

log = structlog.get_logger()


async def _process_one(
    *,
    graph,
    valkey,
    settings,
    raw: str,
    job: str,
) -> None:
    if job == "nudge":
        await run_nudge_from_sqs_body(
            graph=graph,
            valkey=valkey,
            settings=settings,
            raw_body=raw,
        )
    else:
        await run_brief_from_sqs_body(
            graph=graph,
            valkey=valkey,
            settings=settings,
            raw_body=raw,
        )


async def _run_job(event: dict, job: str) -> list[dict]:
    failures: list[dict] = []
    configure_logging()
    settings = get_settings()
    apply_langsmith_env(settings)
    vk = ValkeyClient()
    await vk.connect()
    graph, pg_conn = await build_langgraph_stack(settings)
    try:
        for record in event.get("Records", []):
            mid = record.get("messageId") or ""
            body = record.get("Body") or "{}"
            raw = body if isinstance(body, str) else json.dumps(body)
            try:
                await _process_one(graph=graph, valkey=vk, settings=settings, raw=raw, job=job)
            except Exception:
                log.exception("lambda_worker_record_failed", job=job, message_id=mid)
                if mid:
                    failures.append({"itemIdentifier": mid})
    finally:
        await vk.close()
        if pg_conn is not None:
            await pg_conn.close()
    return failures


def handler(event, context):
    job = os.environ.get("WORKER_JOB", "brief").lower().strip()
    if job not in ("brief", "nudge"):
        job = "brief"
    failures = asyncio.run(_run_job(event, job))
    return {"batchItemFailures": failures}
