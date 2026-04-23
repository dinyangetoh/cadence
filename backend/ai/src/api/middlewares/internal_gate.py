from __future__ import annotations

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from shared.settings import get_settings


class InternalGateMiddleware(BaseHTTPMiddleware):
    """When INTERNAL_API_SECRET is set: only /health and /internal/* are served;
    /internal/* requires the x-internal-secret header.
    """

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if path == "/health":
            return await call_next(request)

        s = get_settings()
        secret = (s.internal_api_secret or "").strip()
        if not secret:
            return await call_next(request)

        if path.startswith("/internal/"):
            if request.headers.get("x-internal-secret") != secret:
                return JSONResponse({"detail": "Forbidden"}, status_code=403)
            return await call_next(request)

        return JSONResponse({"detail": "Not Found"}, status_code=404)
