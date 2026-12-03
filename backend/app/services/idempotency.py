"""Idempotency claims backed by the sync_operations table.

Protocol:
- same key + same payload  -> replay the original result (HTTP 200)
- same key + other payload -> 409 idempotency_conflict
- unique (business_id, idempotency_key) enforced by the database, so
  concurrent duplicates are safe: the loser gets an IntegrityError and
  re-reads the winner's row.
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError
from app.models import SyncOperation
from app.utils.payloads import payload_hash


def claim(
    db: Session,
    *,
    business_id: uuid.UUID,
    user_id: uuid.UUID,
    idempotency_key: str | None,
    operation_type: str,
    entity_type: str,
    entity_id: uuid.UUID,
    payload: Any,
) -> tuple[bool, SyncOperation | None]:
    """Try to claim an idempotency key.

    Returns ``(True, None)`` when the key was freshly claimed (caller should
    perform the operation), or ``(False, existing)`` when the same key with
    the same payload already exists (replay). Raises ConflictError when the
    key was used with a different payload.
    """
    if not idempotency_key:
        return True, None

    request_hash = payload_hash(payload)
    existing = db.execute(
        select(SyncOperation).where(
            SyncOperation.business_id == business_id,
            SyncOperation.idempotency_key == idempotency_key,
        )
    ).scalar_one_or_none()
    if existing is not None:
        if existing.request_hash != request_hash:
            raise ConflictError(
                "This idempotency key was already used with a different payload.",
                code="idempotency_conflict",
            )
        return False, existing

    op = SyncOperation(
        business_id=business_id,
        user_id=user_id,
        idempotency_key=idempotency_key,
        operation_type=operation_type,
        entity_type=entity_type,
        entity_id=entity_id,
        request_hash=request_hash,
        result_status="pending",
        result_payload=None,
    )
    db.add(op)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        existing = db.execute(
            select(SyncOperation).where(
                SyncOperation.business_id == business_id,
                SyncOperation.idempotency_key == idempotency_key,
            )
        ).scalar_one_or_none()
        if existing is None:  # pragma: no cover - defensive
            raise
        if existing.request_hash != request_hash:
            raise ConflictError(
                "This idempotency key was already used with a different payload.",
                code="idempotency_conflict",
            ) from None
        return False, existing
    return True, op


def finish(
    db: Session,
    op: SyncOperation | None,
    *,
    status: str,
    payload: dict[str, Any] | None,
) -> None:
    if op is None:
        return
    op.result_status = status
    op.result_payload = payload
