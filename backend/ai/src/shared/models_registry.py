from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from shared.settings import Settings, get_settings


@dataclass
class ResolvedModel:
    model: str
    temperature: float
    max_tokens: int | None = None


class ModelRegistry:
    def __init__(self, settings: Settings | None = None):
        self._settings = settings or get_settings()

    def get(self, agent: str, *, user_id: UUID | None = None, overrides: dict | None = None) -> ResolvedModel:
        overrides = overrides or {}
        key = agent.lower()
        if key in overrides and overrides[key]:
            model = str(overrides[key])
        else:
            env_map = {
                "concierge": self._settings.model_concierge,
                "memory": self._settings.model_memory,
                "intelligence": self._settings.model_intelligence,
                "companion": self._settings.model_companion,
                "research": self._settings.model_research,
                "nudge": self._settings.model_nudge,
                "quality": self._settings.model_quality,
                "judge": self._settings.model_judge or "openai/gpt-4o-mini",
            }
            model = env_map.get(key) or self._settings.default_model
        temp_map = {
            "concierge": self._settings.temp_concierge,
            "companion": self._settings.temp_companion,
            "quality": self._settings.temp_quality,
        }
        temperature = temp_map.get(key, 0.3)
        return ResolvedModel(model=model.strip(), temperature=temperature)

    def embedding_model(self) -> str:
        return self._settings.model_embedding


def parse_model_overrides(raw: str | dict | None) -> dict[str, Any]:
    if raw is None:
        return {}
    if isinstance(raw, dict):
        return raw
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return {}
