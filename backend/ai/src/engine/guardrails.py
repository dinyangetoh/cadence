from __future__ import annotations

from datetime import date
from typing import Any

import structlog
from langchain_core.runnables import RunnableConfig

from graph.state import CadenceState

log = structlog.get_logger()

_RATE_LIMIT_PER_MIN = 10
_DAILY_COST_CAP_USD = 1.00
_MAX_MESSAGE_CHARS = 4000

_CRON_CHANNELS = ("cron_brief", "cron_nudge")


def daily_cost_key(user_id: str, day: str) -> str:
    return f"cadence:cost:{user_id}:{day}"


async def guardrails_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
    channel = state.get("channel", "web")

    # cron jobs are trusted internal invocations — skip all checks
    if channel in _CRON_CHANNELS:
        return {"guardrail_denied": False}

    message = state.get("incoming_message") or ""

    # 1. message length
    if len(message) > _MAX_MESSAGE_CHARS:
        return {
            "response": f"Your message is too long. Please keep it under {_MAX_MESSAGE_CHARS:,} characters.",
            "guardrail_denied": True,
        }

    conf = config.get("configurable", {})
    valkey = conf.get("valkey")

    if valkey is None:
        return {"guardrail_denied": False}

    user_id = state.get("user_id", "anonymous")

    # 2. per-user rate limit: 10 requests/minute
    rate_key = f"cadence:rate:{user_id}:chat"
    try:
        count = await valkey.incr_expire(rate_key, 60)
        if count > _RATE_LIMIT_PER_MIN:
            return {
                "response": "You're sending messages too quickly. Please wait a moment before trying again.",
                "guardrail_denied": True,
            }
    except Exception:
        log.warning("guardrails_rate_limit_check_failed", user_id=user_id)

    # 3. daily cost cap: $1.00/user/day
    today = date.today().isoformat()
    cost_key = daily_cost_key(user_id, today)
    try:
        raw = await valkey.get(cost_key)
        if raw is not None and float(raw) >= _DAILY_COST_CAP_USD:
            return {
                "response": "Daily usage limit reached. Your limit resets at midnight UTC.",
                "guardrail_denied": True,
            }
    except Exception:
        log.warning("guardrails_cost_cap_check_failed", user_id=user_id)

    return {"guardrail_denied": False}
