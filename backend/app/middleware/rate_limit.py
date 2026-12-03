"""Simple in-process sliding-window rate limiter.

Deliberately dependency-free (documented choice): auth endpoints are limited
per client IP with an in-memory deque. For multi-process production
deployments this should be swapped for a shared store (e.g. Redis); the
interface stays the same.
"""

from __future__ import annotations

import time
from collections import defaultdict, deque

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings

# path prefix -> (max_requests, window_seconds)
LIMITS: dict[str, tuple[int, int]] = {
    "/api/v1/auth/login": (settings.auth_rate_limit, settings.auth_rate_window_seconds),
    "/api/v1/auth/register": (settings.auth_rate_limit, settings.auth_rate_window_seconds),
    "/api/v1/auth/forgot-password": (
        settings.auth_rate_limit,
        settings.auth_rate_window_seconds,
    ),
    "/api/v1/auth/reset-password": (
        settings.auth_rate_limit,
        settings.auth_rate_window_seconds,
    ),
    "/api/v1/auth/change-password": (
        settings.auth_rate_limit,
        settings.auth_rate_window_seconds,
    ),
}


class InMemoryRateLimiter:
    def __init__(self) -> None:
        self._hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)

    def allow(self, key: str, scope: str, limit: int, window: int) -> bool:
        now = time.monotonic()
        bucket = self._hits[(scope, key)]
        while bucket and now - bucket[0] > window:
            bucket.popleft()
        if len(bucket) >= limit:
            return False
        bucket.append(now)
        return True

    def retry_after(self, key: str, scope: str, window: int) -> int:
        bucket = self._hits.get((scope, key))
        if not bucket:
            return 1
        elapsed = time.monotonic() - bucket[0]
        return max(1, int(window - elapsed) + 1)


limiter = InMemoryRateLimiter()


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        path = request.url.path
        for prefix, (limit, window) in LIMITS.items():
            if path == prefix or path.startswith(prefix + "/"):
                client = request.client.host if request.client else "unknown"
                scope = f"auth:{prefix}"
                if not limiter.allow(client, scope, limit, window):
                    resp = JSONResponse(
                        {
                            "error": {
                                "code": "rate_limited",
                                "message": "Too many attempts. Please try again shortly.",
                            }
                        },
                        status_code=429,
                    )
                    resp.headers["Retry-After"] = str(
                        limiter.retry_after(client, scope, window)
                    )
                    return resp
                break
        return await call_next(request)
