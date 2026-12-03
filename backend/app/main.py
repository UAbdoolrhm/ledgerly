"""FastAPI application: CORS, middleware, routers, health, error envelope."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1 import (
    auth as auth_api,
)
from app.api.v1 import (
    businesses as businesses_api,
)
from app.api.v1 import (
    customers as customers_api,
)
from app.api.v1 import (
    deliveries as deliveries_api,
)
from app.api.v1 import (
    payments as payments_api,
)
from app.api.v1 import (
    products as products_api,
)
from app.api.v1 import (
    reports as reports_api,
)
from app.api.v1 import (
    sales as sales_api,
)
from app.api.v1 import (
    sync as sync_api,
)
from app.core.config import settings
from app.core.database import get_engine
from app.core.errors import AppError
from app.middleware.csrf import CSRFMiddleware
from app.middleware.rate_limit import RateLimitMiddleware
from app.middleware.request_context import RequestContextMiddleware

logger = logging.getLogger("ledgerly")

API_PREFIX = "/api/v1"


def _envelope(status: int, code: str, message: str, details: Any = None,
              request_id: Any = None) -> JSONResponse:
    err: dict[str, Any] = {"code": code, "message": message}
    if details is not None:
        err["details"] = details
    body: dict[str, Any] = {"error": err}
    if request_id:
        body["request_id"] = request_id
    return JSONResponse(body, status_code=status)


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(request: Request, exc: AppError) -> JSONResponse:
        return _envelope(
            exc.status_code,
            exc.code,
            exc.message,
            exc.details,
            getattr(request.state, "request_id", None),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        details = [
            {
                "field": ".".join(str(p) for p in err.get("loc", [])),
                "message": err.get("msg", "invalid value"),
                "type": err.get("type", "value_error"),
            }
            for err in exc.errors()
        ]
        return _envelope(
            422,
            "validation_error",
            "Request validation failed.",
            details,
            getattr(request.state, "request_id", None),
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = "not_found" if exc.status_code == 404 else "http_error"
        detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
        return _envelope(
            exc.status_code, code, detail, None, getattr(request.state, "request_id", None)
        )

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
        # Never leak stack traces or DB details to clients.
        logger.exception("Unhandled error (request_id=%s)",
                         getattr(request.state, "request_id", None))
        return _envelope(
            500,
            "internal_error",
            "An unexpected error occurred. Please try again.",
            None,
            getattr(request.state, "request_id", None),
        )


@asynccontextmanager
async def lifespan(app: FastAPI):
    get_engine()  # warm up the engine
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="Ledgerly — multi-tenant digital business logbook API.",
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    # Order matters: first added = outermost. CORS first so preflights bypass
    # CSRF/rate-limit; request context outermost of the app middleware so the
    # request id is available to error responses raised in later middleware.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID"],
    )
    app.add_middleware(CSRFMiddleware)
    app.add_middleware(RateLimitMiddleware)
    app.add_middleware(RequestContextMiddleware)

    register_exception_handlers(app)

    @app.get("/health", tags=["health"])
    def health() -> dict[str, str]:
        return {"status": "ok", "service": "ledgerly-backend"}

    @app.get("/health/ready", tags=["health"])
    def ready():
        try:
            with get_engine().connect() as conn:
                conn.execute(text("SELECT 1"))
            return {"status": "ready", "database": "up"}
        except Exception:
            logger.exception("Readiness check failed")
            return JSONResponse(
                {"error": {"code": "database_unavailable",
                           "message": "Database is unavailable."},
                 "status": "not_ready"},
                status_code=503,
            )

    app.include_router(auth_api.router, prefix=API_PREFIX)
    app.include_router(businesses_api.router, prefix=API_PREFIX)
    app.include_router(customers_api.router, prefix=API_PREFIX)
    app.include_router(products_api.router, prefix=API_PREFIX)
    app.include_router(sales_api.router, prefix=API_PREFIX)
    app.include_router(payments_api.router, prefix=API_PREFIX)
    app.include_router(deliveries_api.router, prefix=API_PREFIX)
    app.include_router(reports_api.router, prefix=API_PREFIX)
    app.include_router(sync_api.router, prefix=API_PREFIX)

    return app


app = create_app()
