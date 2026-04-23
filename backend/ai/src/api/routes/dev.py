from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from ulid import ULID

from api.deps import get_current_user, get_valkey
from db.models import User
from db.session import get_session_factory
from engine.runner import invoke_agent_graph
from graph.state import CadenceState
from shared.settings import get_settings

router = APIRouter(prefix="/dev", tags=["dev"])


class DevInvokeBody(BaseModel):
    text: str
    channel: str = "web"


@router.post("/agent/invoke")
async def dev_agent_invoke(
    body: DevInvokeBody,
    request: Request,
    user: Annotated[User, Depends(get_current_user)],
):
    if get_settings().env == "production":
        raise HTTPException(status_code=404, detail="Not found")
    valkey = get_valkey(request)
    graph = request.app.state.graph
    run_id = str(ULID())
    langgraph_thread = f"{user.id}:dev:{run_id}"
    state: CadenceState = {
        "user_id": str(user.id),
        "channel": body.channel,
        "incoming_message": body.text,
        "correlation_id": run_id,
        "cost_usd": 0.0,
    }
    async with get_session_factory()() as session:
        out = await invoke_agent_graph(
            db=session,
            valkey=valkey,
            graph=graph,
            state=state,
            langgraph_thread_id=langgraph_thread,
            run_id=run_id,
            user_id=user.id,
        )
    return {
        "run_id": run_id,
        "response": out.get("response"),
        "execution_plan": out.get("execution_plan"),
        "cost_usd": out.get("cost_usd"),
        "quality_score": out.get("quality_score"),
        "langsmith_run_url": out.get("langsmith_run_url"),
    }
