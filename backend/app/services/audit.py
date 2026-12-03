"""Audit log recording (sanitised before/after payloads)."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy.orm import Session

from app.models import AuditLog
from app.utils.payloads import sanitize


def record_audit(
    db: Session,
    *,
    business_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    action: str,
    entity_type: str,
    entity_id: uuid.UUID,
    before: Any = None,
    after: Any = None,
    reason: str | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    log = AuditLog(
        business_id=business_id,
        actor_user_id=actor_user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        before_data=sanitize(before) if before is not None else None,
        after_data=sanitize(after) if after is not None else None,
        reason=reason,
        ip_address=ip_address,
    )
    db.add(log)
    return log
