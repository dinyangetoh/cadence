from __future__ import annotations

import asyncio
import json

import aiobotocore.session
import structlog

from shared.langgraph_runtime import build_langgraph_stack
from shared.observability import apply_langsmith_env, configure_logging
from shared.settings import get_settings
from shared.valkey import ValkeyClient
from workers.brief_job import run_brief_from_sqs_body
from workers.nudge_job import run_nudge_from_sqs_body

log = structlog.get_logger()


async def _brief_poll_loop(graph, vk) -> None:
    settings = get_settings()
    session = aiobotocore.session.get_session()
    while True:
        url = (settings.sqs_brief_scan_url or "").strip()
        if not url:
            await asyncio.sleep(60)
            continue
        try:
            async with session.create_client("sqs", region_name=settings.sqs_region) as client:
                resp = await client.receive_message(
                    QueueUrl=url,
                    WaitTimeSeconds=20,
                    MaxNumberOfMessages=5,
                    VisibilityTimeout=300,
                )
                for msg in resp.get("Messages", []):
                    raw = msg.get("Body") or "{}"
                    try:
                        await run_brief_from_sqs_body(
                            graph=graph,
                            valkey=vk,
                            settings=settings,
                            raw_body=raw if isinstance(raw, str) else json.dumps(raw),
                        )
                    except Exception:
                        log.exception("brief_sqs_handler_failed")
                        continue
                    await client.delete_message(QueueUrl=url, ReceiptHandle=msg["ReceiptHandle"])
        except Exception:
            log.exception("brief_sqs_poll_failed")
            await asyncio.sleep(30)


async def _nudge_poll_loop(graph, vk) -> None:
    settings = get_settings()
    session = aiobotocore.session.get_session()
    while True:
        url = (settings.sqs_nudge_scan_url or "").strip()
        if not url:
            await asyncio.sleep(60)
            continue
        try:
            async with session.create_client("sqs", region_name=settings.sqs_region) as client:
                resp = await client.receive_message(
                    QueueUrl=url,
                    WaitTimeSeconds=20,
                    MaxNumberOfMessages=5,
                    VisibilityTimeout=300,
                )
                for msg in resp.get("Messages", []):
                    raw = msg.get("Body") or "{}"
                    try:
                        await run_nudge_from_sqs_body(
                            graph=graph,
                            valkey=vk,
                            settings=settings,
                            raw_body=raw if isinstance(raw, str) else json.dumps(raw),
                        )
                    except Exception:
                        log.exception("nudge_sqs_handler_failed")
                        continue
                    await client.delete_message(QueueUrl=url, ReceiptHandle=msg["ReceiptHandle"])
        except Exception:
            log.exception("nudge_sqs_poll_failed")
            await asyncio.sleep(30)


async def _run() -> None:
    configure_logging()
    settings = get_settings()
    apply_langsmith_env(settings)
    vk = ValkeyClient()
    await vk.connect()
    graph, pg_conn = await build_langgraph_stack(settings)
    try:
        await asyncio.gather(
            _brief_poll_loop(graph, vk),
            _nudge_poll_loop(graph, vk),
        )
    finally:
        await vk.close()
        if pg_conn is not None:
            await pg_conn.close()


def main() -> None:
    asyncio.run(_run())


if __name__ == "__main__":
    main()
