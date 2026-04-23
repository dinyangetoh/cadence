from __future__ import annotations

import json


def parse_sqs_body(raw: str) -> dict:
    try:
        outer = json.loads(raw)
    except json.JSONDecodeError:
        return {}
    if isinstance(outer, dict) and "Message" in outer:
        inner = outer["Message"]
        if isinstance(inner, str):
            try:
                return json.loads(inner)
            except json.JSONDecodeError:
                return {}
        if isinstance(inner, dict):
            return inner
    return outer if isinstance(outer, dict) else {}
