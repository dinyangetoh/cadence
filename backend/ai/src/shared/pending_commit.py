from __future__ import annotations

import re

PENDING_COMMIT_PATTERN = re.compile(r"\s*\[PENDING_COMMIT:([^\]]{1,500})\]\s*$", re.UNICODE)
PENDING_COMMIT_REDIS_PREFIX = "pc:"


def pending_commit_redis_key(run_id: str) -> str:
    return f"{PENDING_COMMIT_REDIS_PREFIX}{run_id}"


def strip_pending_commit(text: str) -> tuple[str, str | None]:
    m = PENDING_COMMIT_PATTERN.search(text)
    if not m:
        return text, None
    title = m.group(1).strip()
    return PENDING_COMMIT_PATTERN.sub("", text).strip(), title if title else None
