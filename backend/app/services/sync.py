"""Offline synchronisation service (PRD §8 / §7.11).

Protocol (documented in docs/API.md):
- push: batched queued operations; each carries an idempotency key.
  Sale/payment operations delegate to the same idempotent services used by
  the online endpoints, so a key can never create two records.
- pull: cursor = last received server timestamp (UTC, strictly greater);
  changes are at-least-once and the client applies them idempotently by
  entity id. Client clocks are never trusted.
- status: server time + entity counts + next cursor.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.dependencies import BusinessContext
from app.core.errors import AppError, ValidationError
from app.models import Customer, Delivery, Payment, Product, Sale
from app.schemas.customer import CustomerCreateIn
from app.schemas.payment import PaymentCreateIn
from app.schemas.product import ProductCreateIn
from app.schemas.sale import SaleCreateIn
from app.schemas.sync import PushIn, SyncOpResultOut
from app.services import idempotency as idem
from app.services import payment as payment_service
from app.services import product as product_service
from app.services import sale as sale_service
from app.services.customer import create_customer

SUPPORTED = ["customer.create", "payment.create", "product.create", "sale.create"]

PULL_TYPES = {
    "sale": Sale,
    "customer": Customer,
    "product": Product,
    "payment": Payment,
    "delivery": Delivery,
}


def _serialize_entity(obj: Any) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for col in obj.__table__.columns:
        value = getattr(obj, col.name)
        if isinstance(value, datetime):
            value = value.isoformat()
        elif isinstance(value, uuid.UUID) or hasattr(value, "as_tuple"):
            value = str(value)
        out[col.name] = value
    return out


def push(
    db: Session,
    ctx: BusinessContext,
    data: PushIn,
    ip: str | None = None,
) -> dict[str, Any]:
    ctx.require_role("staff", "admin", "owner")
    results: list[SyncOpResultOut] = []
    applied = duplicates = errors = 0

    for op in data.operations:
        try:
            if op.operation_type == "sale.create":
                payload = SaleCreateIn.model_validate(op.payload)
                sale, duplicate = sale_service.create_sale(
                    db, ctx, payload, idempotency_key=op.idempotency_key, ip=ip
                )
                result = SyncOpResultOut(
                    idempotency_key=op.idempotency_key,
                    status="duplicate" if duplicate else "applied",
                    operation_type=op.operation_type,
                    entity_type="sale",
                    entity_id=str(sale.id),
                )
            elif op.operation_type == "payment.create":
                payload_dict = dict(op.payload)
                sale_id = payload_dict.pop("sale_id", None)
                if not sale_id:
                    raise ValidationError(
                        "payment.create requires sale_id in payload",
                        code="missing_sale_id",
                    )
                payload = PaymentCreateIn.model_validate(payload_dict)
                payment, duplicate = payment_service.record_payment(
                    db,
                    ctx,
                    uuid.UUID(sale_id),
                    payload,
                    idempotency_key=op.idempotency_key,
                    ip=ip,
                )
                result = SyncOpResultOut(
                    idempotency_key=op.idempotency_key,
                    status="duplicate" if duplicate else "applied",
                    operation_type=op.operation_type,
                    entity_type="payment",
                    entity_id=str(payment.id),
                )
            elif op.operation_type == "customer.create":
                payload = CustomerCreateIn.model_validate(op.payload)
                claimed, existing = idem.claim(
                    db,
                    business_id=ctx.business_id,
                    user_id=ctx.user_id,
                    idempotency_key=op.idempotency_key,
                    operation_type=op.operation_type,
                    entity_type="customer",
                    entity_id=uuid.uuid4(),
                    payload=op.payload,
                )
                if not claimed:
                    result = SyncOpResultOut(
                        idempotency_key=op.idempotency_key,
                        status="duplicate",
                        operation_type=op.operation_type,
                        entity_type="customer",
                        entity_id=str(existing.entity_id) if existing else None,
                    )
                else:
                    customer = create_customer(db, ctx, payload, ip=ip)
                    existing.entity_id = customer.id
                    idem.finish(
                        db,
                        existing,
                        status="applied",
                        payload={"id": str(customer.id),
                                 "full_name": customer.full_name},
                    )
                    db.commit()
                    result = SyncOpResultOut(
                        idempotency_key=op.idempotency_key,
                        status="applied",
                        operation_type=op.operation_type,
                        entity_type="customer",
                        entity_id=str(customer.id),
                    )
            elif op.operation_type == "product.create":
                payload = ProductCreateIn.model_validate(op.payload)
                claimed, existing = idem.claim(
                    db,
                    business_id=ctx.business_id,
                    user_id=ctx.user_id,
                    idempotency_key=op.idempotency_key,
                    operation_type=op.operation_type,
                    entity_type="product",
                    entity_id=uuid.uuid4(),
                    payload=op.payload,
                )
                if not claimed:
                    result = SyncOpResultOut(
                        idempotency_key=op.idempotency_key,
                        status="duplicate",
                        operation_type=op.operation_type,
                        entity_type="product",
                        entity_id=str(existing.entity_id) if existing else None,
                    )
                else:
                    product = product_service.create_product(db, ctx, payload, ip=ip)
                    existing.entity_id = product.id
                    idem.finish(
                        db,
                        existing,
                        status="applied",
                        payload={"id": str(product.id), "name": product.name,
                                 "selling_price": str(product.selling_price)},
                    )
                    db.commit()
                    result = SyncOpResultOut(
                        idempotency_key=op.idempotency_key,
                        status="applied",
                        operation_type=op.operation_type,
                        entity_type="product",
                        entity_id=str(product.id),
                    )
            else:  # pragma: no cover - schema filters this
                raise ValidationError(
                    f"Unsupported operation {op.operation_type}",
                    code="unsupported_operation",
                )
        except AppError as exc:
            db.rollback()
            result = SyncOpResultOut(
                idempotency_key=op.idempotency_key,
                status="error",
                operation_type=op.operation_type,
                error={"code": exc.code, "message": exc.message},
            )
        except Exception:
            db.rollback()
            result = SyncOpResultOut(
                idempotency_key=op.idempotency_key,
                status="error",
                operation_type=op.operation_type,
                error={"code": "internal_error", "message": "Operation failed."},
            )

        if result.status == "applied":
            applied += 1
        elif result.status == "duplicate":
            duplicates += 1
        else:
            errors += 1
        results.append(result)

    return {
        "results": results,
        "applied": applied,
        "duplicates": duplicates,
        "errors": errors,
    }


def _parse_cursor(cursor: str | None) -> datetime | None:
    if not cursor:
        return None
    try:
        ts = datetime.fromisoformat(cursor.replace("Z", "+00:00"))
    except ValueError as err:
        raise ValidationError("Invalid cursor.", code="invalid_cursor") from err
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=UTC)
    return ts


def pull(
    db: Session,
    ctx: BusinessContext,
    cursor: str | None = None,
    limit: int = 100,
) -> dict[str, Any]:
    ctx.require_role("viewer", "staff", "admin", "owner")
    limit = max(1, min(limit, 500))
    since = _parse_cursor(cursor)

    candidates: list[tuple[datetime, str, str, Any]] = []
    for entity_type, model in PULL_TYPES.items():
        ts_col = model.updated_at  # payments are append-only but also carry updated_at
        stmt = select(model).where(model.business_id == ctx.business_id)
        if since is not None:
            stmt = stmt.where(ts_col > since)
        stmt = stmt.order_by(ts_col.asc()).limit(limit)
        for obj in db.execute(stmt).scalars().all():
            candidates.append((getattr(obj, ts_col.key), entity_type, str(obj.id), obj))

    candidates.sort(key=lambda c: c[0])
    has_more = len(candidates) > limit
    chosen = candidates[:limit]
    changes = [
        {
            "entity_type": entity_type,
            "entity_id": entity_id,
            "operation": (
                "created"
                if since is None or obj.created_at > since
                else "updated"
            ),
            "updated_at": ts,
            "data": _serialize_entity(obj),
        }
        for ts, entity_type, entity_id, obj in chosen
    ]
    next_cursor = chosen[-1][0].isoformat() if chosen else (cursor or "")
    return {
        "changes": changes,
        "cursor": next_cursor,
        "has_more": has_more,
        "server_time": datetime.now(UTC),
    }


def status(db: Session, ctx: BusinessContext) -> dict[str, Any]:
    ctx.require_role("viewer", "staff", "admin", "owner")
    counts: dict[str, int] = {}
    latest: datetime | None = None
    for entity_type, model in PULL_TYPES.items():
        count = db.execute(
            select(func.count()).select_from(model).where(
                model.business_id == ctx.business_id
            )
        ).scalar()
        counts[entity_type] = int(count or 0)
        max_ts = db.execute(
            select(func.max(model.updated_at)).where(
                model.business_id == ctx.business_id
            )
        ).scalar()
        if max_ts is not None and (latest is None or max_ts > latest):
            latest = max_ts
    now = datetime.now(UTC)
    return {
        "server_time": now,
        "entity_counts": counts,
        "latest_updated_at": latest,
        "next_cursor": latest.isoformat() if latest else None,
        "supported_operations": SUPPORTED,
    }
