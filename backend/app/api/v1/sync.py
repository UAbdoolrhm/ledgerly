"""Sync endpoints (PRD §7.11) — protocol documented in docs/API.md."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api.v1.helpers import client_ip
from app.core.database import get_db
from app.core.dependencies import BusinessContext, get_business_context
from app.schemas.sync import PullOut, PushIn, PushOut, SyncStatusOut
from app.services import sync as sync_service

router = APIRouter(prefix="/sync", tags=["sync"])


@router.post("/push", response_model=PushOut)
def push(
    data: PushIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    return sync_service.push(db, ctx, data, ip=client_ip(request))


@router.get("/pull", response_model=PullOut)
def pull(
    cursor: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    return sync_service.pull(db, ctx, cursor=cursor, limit=limit)


@router.get("/status", response_model=SyncStatusOut)
def status(
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    return sync_service.status(db, ctx)
