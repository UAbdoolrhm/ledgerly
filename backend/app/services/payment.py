"""Payment service: append-only ledger with overrun prevention.

Concurrency: the sale row is locked with SELECT ... FOR UPDATE on
PostgreSQL (no-op on SQLite, where BEGIN IMMEDIATE serialises writers).
The uniqueness/overrun check runs *after* the payment insert inside the
same transaction, so a concurrent writer that serialises second observes
the first writer's payment and its own overrun rolls the whole
transaction back.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.dependencies import BusinessContext
from app.core.errors import ConflictError, NotFoundError
from app.models import Payment, Sale
from app.models.base import utcnow
from app.repositories import sales as sales_repo
from app.schemas.payment import PaymentCreateIn
from app.services import idempotency as idem
from app.services.audit import record_audit


def _payment_totals(
    db: Session, business_id: uuid.UUID, sale: Sale
) -> tuple[Decimal, Decimal, str]:
    from app.services.sale import derive_payment

    paid = sales_repo.recorded_payments_sum(db, business_id, sale.id)
    return derive_payment(sale.total_amount, paid)


def record_payment(
    db: Session,
    ctx: BusinessContext,
    sale_id: uuid.UUID,
    data: PaymentCreateIn,
    idempotency_key: str | None = None,
    ip: str | None = None,
) -> tuple[Payment, bool]:
    """Record one payment. Returns (payment, was_duplicate)."""
    ctx.require_role("staff", "admin", "owner")

    key = idempotency_key or data.idempotency_key
    payment_id = uuid.uuid4()
    payload = data.model_dump(mode="json")

    sale = sales_repo.lock_sale(db, ctx.business_id, sale_id)
    if sale is None:
        raise NotFoundError("Sale not found.")
    if sale.status != "completed":
        raise ConflictError(
            "Payments can only be recorded against completed sales.",
            code="sale_not_payable",
        )

    claimed, op = idem.claim(
        db,
        business_id=ctx.business_id,
        user_id=ctx.user_id,
        idempotency_key=key,
        operation_type="payment.create",
        entity_type="payment",
        entity_id=payment_id,
        payload=payload,
    )
    if not claimed:
        assert op is not None
        original = db.get(Payment, op.entity_id)
        if original is None or original.business_id != ctx.business_id:
            raise ConflictError(
                "Idempotency key refers to a missing payment.",
                code="idempotency_conflict",
            )
        return original, True

    payment = Payment(
        id=payment_id,
        business_id=ctx.business_id,
        sale_id=sale.id,
        amount=data.amount,
        currency_code=sale.currency_code,
        payment_method=data.payment_method,
        payment_reference=data.payment_reference,
        payment_date=data.payment_date or utcnow(),
        status="recorded",
        notes=data.notes,
        recorded_by=ctx.user_id,
    )
    db.add(payment)
    try:
        db.flush()
        # Overrun check AFTER the insert: the sum includes this payment, so a
        # concurrent payment serialised behind us is visible here too.
        total_paid = sales_repo.recorded_payments_sum(db, ctx.business_id, sale.id)
        if total_paid > sale.total_amount:
            excess = total_paid - sale.total_amount
            raise ConflictError(
                f"Payment exceeds the remaining balance by {excess}.",
                code="payment_overrun",
            )
        _paid, _balance, pay_status = _payment_totals(db, ctx.business_id, sale)
        record_audit(
            db,
            business_id=ctx.business_id,
            actor_user_id=ctx.user_id,
            action="payment.recorded",
            entity_type="payment",
            entity_id=payment.id,
            after={
                "amount": str(payment.amount),
                "payment_method": payment.payment_method,
                "sale_id": str(sale.id),
                "payment_status": pay_status,
            },
            ip_address=ip,
        )
        idem.finish(
            db,
            op,
            status="applied",
            payload={
                "id": str(payment.id),
                "sale_id": str(sale.id),
                "amount": str(payment.amount),
                "payment_status": pay_status,
            },
        )
        db.commit()
    except ConflictError:
        db.rollback()
        raise
    db.refresh(payment)
    return payment, False


def void_payment(
    db: Session,
    ctx: BusinessContext,
    payment_id: uuid.UUID,
    reason: str,
    ip: str | None = None,
) -> Payment:
    ctx.require_role("admin", "owner")
    payment = sales_repo.get_payment(db, ctx.business_id, payment_id)
    if payment is None:
        raise NotFoundError("Payment not found.")
    if payment.status == "voided":
        raise ConflictError("Payment is already voided.", code="already_voided")
    previous = payment.status
    payment.status = "voided"
    payment.voided_at = utcnow()
    payment.void_reason = reason.strip()
    db.add(payment)
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="payment.voided",
        entity_type="payment",
        entity_id=payment.id,
        before={"status": previous},
        after={"status": "voided"},
        reason=payment.void_reason,
        ip_address=ip,
    )
    db.commit()
    db.refresh(payment)
    return payment


def list_payments_for_sale(
    db: Session, ctx: BusinessContext, sale_id: uuid.UUID
) -> list[Payment]:
    sale = sales_repo.get_sale(db, ctx.business_id, sale_id)
    if sale is None:
        raise NotFoundError("Sale not found.")
    return sales_repo.list_payments(db, ctx.business_id, sale_id)
