"""CSRF double-submit protection.

The server issues a readable ``ledgerly_csrf`` cookie. State-changing
requests must echo its value in the ``X-CSRF-Token`` header. Because a
cross-site attacker cannot read the cookie, a matching header proves the
request came from the application origin.

Session tokens live in an httpOnly cookie and are never readable by JS.
"""

from __future__ import annotations

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings
from app.core.security import csrf_token_valid, new_csrf_token

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def _error_response(status: int, code: str, message: str, rid: str) -> JSONResponse:
    resp = JSONResponse({"error": {"code": code, "message": message}}, status_code=status)
    resp.headers["X-Request-ID"] = rid
    return resp


class CSRFMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        cookie_token = request.cookies.get(settings.csrf_cookie_name)
        issue_new = cookie_token is None
        rid = getattr(request.state, "request_id", "")

        def ensure_cookie(resp: Response) -> Response:
            if issue_new:
                resp.set_cookie(
                    settings.csrf_cookie_name,
                    new_csrf_token(),
                    httponly=False,  # readable by JS so it can be echoed in headers
                    secure=settings.cookie_secure,
                    samesite=settings.cookie_samesite,
                    max_age=60 * 60 * 24 * 7,
                    path="/",
                )
            return resp

        if request.method not in SAFE_METHODS:
            header_token = request.headers.get("X-CSRF-Token")
            if not csrf_token_valid(cookie_token, header_token):
                return ensure_cookie(
                    _error_response(
                        403,
                        "csrf_failed",
                        "CSRF token missing or invalid. Reload the page and try again.",
                        rid,
                    )
                )

        response = await call_next(request)
        return ensure_cookie(response)
