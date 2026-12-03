"""Sale service: atomic creation with idempotency, totals per PRD §4,
draft/void workflows, status history and receipts."""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.dependencies import BusinessContext
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.models import (
    BusinessSetting,
    Customer,
    Delivery,
    DeliveryStatusHistory,
    InventoryMovement,
    Payment,
    Product,
    Sale,
    SaleItem,
    SaleStatusHistory,
    SyncOperation,
)
from app.models.base import utcnow
from app.repositories import businesses as biz_repo
from app.repositories import sales as sales_repo
from app.schemas.sale import SaleCreateIn, SaleItemIn
from app.services import idempotency as idem
from app.services.audit import record_audit
from app.utils.dates import local_today
from app.utils.money import ZERO, line_total, money, sale_totals

PAYABLE_STATUSES = {"completed"}
VOIDABLE_STATUSES = {"draft", "completed"}


# --- Derived values -----------------------------------------------------------

def derive_payment(total: Decimal, paid: Decimal) -> tuple[Decimal, Decimal, str]:
    """(amount_paid, balance, payment_status) per PRD §5.2."""
    balance = total - paid
    if balance < ZERO:
        balance = ZERO
    if total == ZERO:
        status = "paid"  # fully discounted sale: nothing due
    elif paid <= ZERO:
        status = "unpaid"
    elif paid < total:
        status = "partially_paid"
    else:
        status = "paid"
    return paid, balance, status


def payment_totals(db: Session, ctx: BusinessContext, sale: Sale):
    paid = sales_repo.recorded_payments_sum(db, ctx.business_id, sale.id)
    return derive_payment(sale.total_amount, paid)


def serialize_sale(
    db: Session,
    ctx: BusinessContext,
    sale: Sale,
    *,
    include_children: bool = False,
) -> dict[str, Any]:
    customer = None
    if sale.customer_id:
        customer = db.get(Customer, sale.customer_id)
    paid, balance, pay_status = payment_totals(db, ctx, sale)
    delivery = sales_repo.get_delivery_for_sale(db, ctx.business_id, sale.id)
    customer_brief = (
        {
            "id": customer.id,
            "full_name": customer.full_name,
            "phone_number": customer.phone_number,
        }
        if customer
        else None
    )
    out: dict[str, Any] = {
        "id": sale.id,
        "transaction_number": sale.transaction_number,
        "sale_date": sale.sale_date,
        "currency_code": sale.currency_code,
        "subtotal": sale.subtotal,
        "discount_amount": sale.discount_amount,
        "total_amount": sale.total_amount,
        "amount_paid": paid,
        "balance": balance,
        "payment_status": pay_status,
        "delivery_status": delivery.status if delivery else None,
        "status": sale.status,
        "notes": sale.notes,
        "customer": customer_brief,
        "created_by": sale.created_by,
        "created_at": sale.created_at,
        "updated_at": sale.updated_at,
        "voided_at": sale.voided_at,
        "void_reason": sale.void_reason,
    }
    if include_children:
        out["items"] = sales_repo.list_items(db, ctx.business_id, sale.id)
        out["payments"] = sales_repo.list_payments(db, ctx.business_id, sale.id)
        out["delivery"] = delivery
        out["status_history"] = sales_repo.list_sale_status_history(
            db, ctx.business_id, sale.id
        )
    return out


def get_sale_or_404(db: Session, ctx: BusinessContext, sale_id: uuid.UUID) -> Sale:
    sale = sales_repo.get_sale(db, ctx.business_id, sale_id)
    if sale is None:
        raise NotFoundError("Sale not found.")
    return sale


# --- Item resolution ----------------------------------------------------------

def _resolve_item(
    db: Session, ctx: BusinessContext, item: SaleItemIn
) -> tuple[uuid.UUID | None, str, str | None, str, Decimal, Decimal, Decimal]:
    """Return (product_id, name, sku, unit, unit_price, discount, line_total)."""
    product: Product | None = None
    if item.product_id is not None:
        product = db.get(Product, item.product_id)
        if product is None or product.business_id != ctx.business_id:
            raise NotFoundError(
                "One or more products in this sale were not found.",
                code="product_not_found",
            )
        name = product.name
        sku = product.sku
        unit = (item.unit or product.unit).strip()
        unit_price = product.selling_price if item.unit_price is None else money(item.unit_price)
    else:
        name = (item.product_name or "").strip()
        if not name:
            raise ValidationError("Each custom item needs a product_name.")
        sku = None
        unit = (item.unit or "piece").strip()
        if item.unit_price is None:
            raise ValidationError(
                f"unit_price is required for custom item '{name}'."
            )
        unit_price = money(item.unit_price)

    discount = money(item.discount_amount)
    gross = money(item.quantity * unit_price)
    if discount > gross:
        raise ValidationError(
            f"Line discount for '{name}' exceeds the line amount.",
            code="discount_too_large",
        )
    total = line_total(item.quantity, unit_price, discount)
    return (
        product.id if product else None,
        name,
        sku,
        unit,
        unit_price,
        discount,
        total,
    )


# --- Creation -----------------------------------------------------------------

def create_sale(
    db: Session,
    ctx: BusinessContext,
    data: SaleCreateIn,
    idempotency_key: str | None = None,
    ip: str | None = None,
) -> tuple[Sale, bool]:
    """Atomically create sale + items + optional initial payment.

    Returns (sale, was_duplicate). Retries on transaction-number conflicts.
    """
    ctx.require_role("staff", "admin", "owner")
    key = idempotency_key or data.idempotency_key

    # Resolve money math first (read-only).
    resolved = [_resolve_item(db, ctx, item) for item in data.items]
    line_totals = [r[6] for r in resolved]
    order_discount = money(data.discount_amount)
    subtotal, total = sale_totals(line_totals, order_discount)
    amount_paid = money(data.amount_paid)
    if amount_paid > total:
        raise ValidationError(
            "Amount paid cannot exceed the sale total.",
            code="payment_exceeds_total",
        )

    sale_id = uuid.uuid4()
    payload = data.model_dump(mode="json")

    last_error: Exception | None = None
    for attempt in range(3):
        try:
            claimed, existing_op = idem.claim(
                db,
                business_id=ctx.business_id,
                user_id=ctx.user_id,
                idempotency_key=key,
                operation_type="sale.create",
                entity_type="sale",
                entity_id=sale_id,
                payload=payload,
            )
            if not claimed:
                assert existing_op is not None
                original = sales_repo.get_sale(db, ctx.business_id, existing_op.entity_id)
                if original is None:  # pragma: no cover - defensive
                    raise ConflictError(
                        "Idempotency key refers to a missing sale.",
                        code="idempotency_conflict",
                    )
                return original, True
            sale = _insert_sale(
                db,
                ctx,
                data,
                sale_id=sale_id,
                resolved=resolved,
                subtotal=subtotal,
                total=total,
                amount_paid=amount_paid,
                order_discount=order_discount,
                idempotency_op=existing_op,
                ip=ip,
            )
            return sale, False
        except IntegrityError as exc:
            db.rollback()
            last_error = exc
            if attempt < 2 and "transaction_number" in str(exc).lower():
                continue  # concurrent creation won the counter; retry
            raise
    raise ConflictError(  # pragma: no cover - unreachable
        "Could not allocate a transaction number. Please retry.",
        code="transaction_number_conflict",
    ) from last_error


def _insert_sale(
    db: Session,
    ctx: BusinessContext,
    data: SaleCreateIn,
    *,
    sale_id: uuid.UUID,
    resolved: list[tuple],
    subtotal: Decimal,
    total: Decimal,
    amount_paid: Decimal,
    order_discount: Decimal,
    idempotency_op: SyncOperation | None,
    ip: str | None,
) -> Sale:
    # Lock the business row so per-day counters serialise on PostgreSQL.
    biz_repo.lock_business(db, ctx.business_id)

    timezone_name = ctx.business.timezone
    sale_date = data.sale_date or local_today(timezone_name)
    count = sales_repo.count_sales_on_date(db, ctx.business_id, sale_date)
    txn_number = sales_repo.build_transaction_number(ctx.business_id, sale_date, count)

    customer_id = data.customer_id
    if customer_id is not None:
        customer = db.get(Customer, customer_id)
        if customer is None or customer.business_id != ctx.business_id:
            raise NotFoundError("Customer not found.", code="customer_not_found")

    now = utcnow()
    status = data.status
    sale = Sale(
        id=sale_id,
        business_id=ctx.business_id,
        customer_id=customer_id,
        transaction_number=txn_number,
        sale_date=sale_date,
        currency_code=ctx.business.currency_code,
        subtotal=subtotal,
        discount_amount=order_discount,
        total_amount=total,
        status=status,
        notes=data.notes,
        created_by=ctx.user_id,
        completed_at=now if status == "completed" else None,
        version=1,
    )
    db.add(sale)
    db.flush()

    # Items with immutable snapshots.
    for (product_id, name, sku, unit, unit_price, discount, line_total_val), raw in zip(
        resolved, data.items, strict=True
    ):
        db.add(
            SaleItem(
                business_id=ctx.business_id,
                sale_id=sale.id,
                product_id=product_id,
                product_name_snapshot=name,
                sku_snapshot=sku,
                quantity=raw.quantity,
                unit=unit,
                unit_price=unit_price,
                discount_amount=discount,
                line_total=line_total_val,
            )
        )

    # Initial payment (same transaction).
    if amount_paid > ZERO:
        initial_payment = Payment(
            business_id=ctx.business_id,
            sale_id=sale.id,
            amount=amount_paid,
            currency_code=sale.currency_code,
            payment_method=data.payment_method or "cash",
            payment_reference=data.payment_reference,
            payment_date=data.payment_date or now,
            status="recorded",
            recorded_by=ctx.user_id,
        )
        db.add(initial_payment)
        db.flush()
        record_audit(
            db,
            business_id=ctx.business_id,
            actor_user_id=ctx.user_id,
            action="payment.recorded",
            entity_type="payment",
            entity_id=initial_payment.id,
            after={
                "amount": str(initial_payment.amount),
                "payment_method": initial_payment.payment_method,
                "sale_id": str(sale.id),
                "payment_status": "initial",
            },
            ip_address=ip,
        )

    # Delivery record: one per sale (MVP), independent of payment status.
    delivery_required = bool(data.delivery_required)
    delivery = Delivery(
        business_id=ctx.business_id,
        sale_id=sale.id,
        status="pending" if delivery_required else "not_required",
        recipient_name=data.delivery_recipient_name,
        recipient_phone=data.delivery_recipient_phone,
        address_snapshot=data.delivery_address,
        expected_delivery_at=data.expected_delivery_at,
    )
    db.add(delivery)
    db.flush()
    db.add(
        DeliveryStatusHistory(
            business_id=ctx.business_id,
            delivery_id=delivery.id,
            previous_status=None,
            new_status=delivery.status,
            changed_by=ctx.user_id,
            notes="Delivery created with sale",
        )
    )

    # Status history.
    db.add(
        SaleStatusHistory(
            business_id=ctx.business_id,
            sale_id=sale.id,
            previous_status=None,
            new_status=status,
            changed_by=ctx.user_id,
        )
    )

    # Optional inventory decrement (only when the product opts in).
    for (product_id, _name, _sku, _unit, _price, _disc, _line_total), raw in zip(
        resolved, data.items, strict=True
    ):
        if product_id is None:
            continue
        product = db.get(Product, product_id)
        if product is not None and product.track_inventory:
            delta = raw.quantity
            if product.stock_quantity is not None:
                product.stock_quantity = product.stock_quantity - delta
                db.add(product)
            db.add(
                InventoryMovement(
                    business_id=ctx.business_id,
                    product_id=product.id,
                    movement_type="sale",
                    quantity_delta=-delta,
                    reference_type="sale",
                    reference_id=sale.id,
                    created_by=ctx.user_id,
                )
            )

    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="sale.created",
        entity_type="sale",
        entity_id=sale.id,
        after={
            "transaction_number": sale.transaction_number,
            "total_amount": str(sale.total_amount),
            "amount_paid": str(amount_paid),
            "status": sale.status,
        },
        ip_address=ip,
    )
    idem.finish(
        db,
        idempotency_op,
        status="applied",
        payload={
            "id": str(sale.id),
            "transaction_number": sale.transaction_number,
            "total_amount": str(sale.total_amount),
            "status": sale.status,
        },
    )
    db.commit()
    db.refresh(sale)
    return sale


# --- Mutations ----------------------------------------------------------------

def update_sale(
    db: Session,
    ctx: BusinessContext,
    sale_id: uuid.UUID,
    changes: dict[str, Any],
    ip: str | None = None,
) -> Sale:
    """Limited edits: notes always; customer/discount only before any payment."""
    ctx.require_role("staff", "admin", "owner")
    sale = get_sale_or_404(db, ctx, sale_id)
    if sale.status == "voided":
        raise ConflictError("A voided sale cannot be edited.", code="sale_voided")

    allowed = {"notes", "customer_id", "discount_amount"}
    unknown = set(changes) - allowed
    if unknown:
        raise ValidationError(
            f"Fields not editable: {sorted(unknown)}",
            code="field_not_editable",
        )
    before = {k: str(getattr(sale, k)) for k in changes}
    paid = sales_repo.recorded_payments_sum(db, ctx.business_id, sale.id)
    protected = {"customer_id", "discount_amount"} & set(changes)
    if protected and paid > ZERO:
        raise ConflictError(
            "Payments have been recorded; financial fields are locked.",
            code="sale_locked",
        )
    if "discount_amount" in changes:
        new_discount = money(changes["discount_amount"])
        if new_discount > sale.subtotal:
            raise ValidationError(
                "Discount cannot exceed the subtotal.", code="discount_too_large"
            )
        changes["discount_amount"] = new_discount
        sale.discount_amount = new_discount
        sale.total_amount = max(ZERO, sale.subtotal - new_discount).quantize(
            money(ZERO)
        )
    if "customer_id" in changes and changes["customer_id"] is not None:
        customer = db.get(Customer, changes["customer_id"])
        if customer is None or customer.business_id != ctx.business_id:
            raise NotFoundError("Customer not found.", code="customer_not_found")
    if "notes" in changes:
        sale.notes = changes["notes"]

    sale.version += 1
    db.add(sale)
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="sale.updated",
        entity_type="sale",
        entity_id=sale.id,
        before=before,
        after={k: str(v) for k, v in changes.items()},
        ip_address=ip,
    )
    db.commit()
    db.refresh(sale)
    return sale


def complete_sale(
    db: Session, ctx: BusinessContext, sale_id: uuid.UUID, ip: str | None = None
) -> Sale:
    ctx.require_role("staff", "admin", "owner")
    sale = get_sale_or_404(db, ctx, sale_id)
    if sale.status == "completed":
        raise ConflictError("Sale is already completed.", code="already_completed")
    if sale.status == "voided":
        raise ConflictError("A voided sale cannot be completed.", code="sale_voided")
    previous = sale.status
    sale.status = "completed"
    sale.completed_at = utcnow()
    sale.version += 1
    db.add(sale)
    db.add(
        SaleStatusHistory(
            business_id=ctx.business_id,
            sale_id=sale.id,
            previous_status=previous,
            new_status="completed",
            changed_by=ctx.user_id,
        )
    )
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="sale.completed",
        entity_type="sale",
        entity_id=sale.id,
        before={"status": previous},
        after={"status": "completed"},
        ip_address=ip,
    )
    db.commit()
    db.refresh(sale)
    return sale


def void_sale(
    db: Session,
    ctx: BusinessContext,
    sale_id: uuid.UUID,
    reason: str,
    ip: str | None = None,
) -> Sale:
    """Void (never delete) with reason + audit; reverses tracked stock."""
    ctx.require_role("admin", "owner")
    sale = get_sale_or_404(db, ctx, sale_id)
    if sale.status == "voided":
        raise ConflictError("Sale is already voided.", code="already_voided")
    previous = sale.status
    sale.status = "voided"
    sale.voided_at = utcnow()
    sale.void_reason = reason.strip()
    sale.version += 1
    db.add(sale)
    db.add(
        SaleStatusHistory(
            business_id=ctx.business_id,
            sale_id=sale.id,
            previous_status=previous,
            new_status="voided",
            reason=sale.void_reason,
            changed_by=ctx.user_id,
        )
    )
    # Reverse inventory for tracked products (movement, never silent stock edit).
    items = sales_repo.list_items(db, ctx.business_id, sale.id)
    for item in items:
        if item.product_id is None:
            continue
        product = db.get(Product, item.product_id)
        if product is not None and product.track_inventory:
            if product.stock_quantity is not None:
                product.stock_quantity = product.stock_quantity + item.quantity
                db.add(product)
            db.add(
                InventoryMovement(
                    business_id=ctx.business_id,
                    product_id=product.id,
                    movement_type="return",
                    quantity_delta=item.quantity,
                    reference_type="sale_void",
                    reference_id=sale.id,
                    created_by=ctx.user_id,
                )
            )
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="sale.voided",
        entity_type="sale",
        entity_id=sale.id,
        before={"status": previous},
        after={"status": "voided"},
        reason=sale.void_reason,
        ip_address=ip,
    )
    db.commit()
    db.refresh(sale)
    return sale


# --- Receipt ------------------------------------------------------------------

def build_receipt(db: Session, ctx: BusinessContext, sale_id: uuid.UUID) -> dict[str, Any]:
    sale = get_sale_or_404(db, ctx, sale_id)
    items = sales_repo.list_items(db, ctx.business_id, sale.id)
    payments = sales_repo.list_payments(db, ctx.business_id, sale.id)
    delivery = sales_repo.get_delivery_for_sale(db, ctx.business_id, sale.id)
    paid, balance, pay_status = payment_totals(db, ctx, sale)
    customer = db.get(Customer, sale.customer_id) if sale.customer_id else None
    settings_row = db.execute(
        select(BusinessSetting).where(BusinessSetting.business_id == ctx.business_id)
    ).scalar_one_or_none()
    business = ctx.business
    return {
        "business": {
            "name": business.name,
            "phone_number": business.phone_number,
            "email": business.email,
            "address": business.address,
            "logo_url": business.logo_url,
            "currency_code": business.currency_code,
        },
        "transaction_number": sale.transaction_number,
        "sale_date": sale.sale_date,
        "created_at": sale.created_at,
        "currency_code": sale.currency_code,
        "customer": (
            {
                "id": customer.id,
                "full_name": customer.full_name,
                "phone_number": customer.phone_number,
                "address": customer.address,
            }
            if customer
            else None
        ),
        "items": [
            {
                "name": i.product_name_snapshot,
                "sku": i.sku_snapshot,
                "quantity": i.quantity,
                "unit": i.unit,
                "unit_price": i.unit_price,
                "discount_amount": i.discount_amount,
                "line_total": i.line_total,
            }
            for i in items
        ],
        "subtotal": sale.subtotal,
        "discount_amount": sale.discount_amount,
        "total_amount": sale.total_amount,
        "amount_paid": paid,
        "balance": balance,
        "payment_status": pay_status,
        "payments": [
            {
                "amount": p.amount,
                "payment_method": p.payment_method,
                "payment_reference": p.payment_reference,
                "payment_date": p.payment_date,
                "status": p.status,
            }
            for p in payments
            if p.status == "recorded"
        ],
        "delivery_status": delivery.status if delivery else None,
        "delivery_address": delivery.address_snapshot if delivery else None,
        "notes": sale.notes,
        "receipt_footer": settings_row.receipt_footer if settings_row else None,
        "receipt_show_logo": settings_row.receipt_show_logo if settings_row else True,
        "status": sale.status,
    }
