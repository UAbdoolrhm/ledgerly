"""Customer service: CRUD, search, archive, summary and purchase history."""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.core.dependencies import BusinessContext
from app.core.errors import NotFoundError, ValidationError
from app.models import Customer, Sale
from app.repositories import customers as cust_repo
from app.repositories import sales as sales_repo
from app.schemas.customer import CustomerCreateIn, CustomerUpdateIn
from app.services.audit import record_audit
from app.utils.pagination import paginate


def _customer_or_404(
    db: Session, business_id: uuid.UUID, customer_id: uuid.UUID
) -> Customer:
    customer = db.get(Customer, customer_id)
    if customer is None or customer.business_id != business_id:
        raise NotFoundError("Customer not found.")
    return customer


def create_customer(
    db: Session, ctx: BusinessContext, data: CustomerCreateIn, ip: str | None = None
) -> Customer:
    ctx.require_role("staff", "admin", "owner")
    customer = Customer(
        business_id=ctx.business_id,
        full_name=data.full_name,
        phone_number=data.phone_number,
        email=str(data.email).lower() if data.email else None,
        address=data.address,
        notes=data.notes,
        created_by=ctx.user_id,
    )
    db.add(customer)
    db.flush()
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="customer.created",
        entity_type="customer",
        entity_id=customer.id,
        after={"full_name": customer.full_name, "phone_number": customer.phone_number},
        ip_address=ip,
    )
    db.commit()
    db.refresh(customer)
    return customer


def update_customer(
    db: Session,
    ctx: BusinessContext,
    customer_id: uuid.UUID,
    data: CustomerUpdateIn,
    ip: str | None = None,
) -> Customer:
    ctx.require_role("staff", "admin", "owner")
    customer = _customer_or_404(db, ctx.business_id, customer_id)
    changes = data.model_dump(exclude_unset=True)
    if "email" in changes and changes["email"] is not None:
        changes["email"] = str(changes["email"]).lower()
    if "full_name" in changes:
        changes["full_name"] = changes["full_name"].strip()
        if not changes["full_name"]:
            raise ValidationError("full_name must not be blank")
    before = {k: getattr(customer, k) for k in changes}
    for key, value in changes.items():
        setattr(customer, key, value)
    db.add(customer)
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="customer.updated",
        entity_type="customer",
        entity_id=customer.id,
        before=before,
        after=changes,
        ip_address=ip,
    )
    db.commit()
    db.refresh(customer)
    return customer


def archive_customer(
    db: Session, ctx: BusinessContext, customer_id: uuid.UUID, ip: str | None = None
) -> Customer:
    """Soft-archive: referenced sales keep working; never a hard delete."""
    ctx.require_role("staff", "admin", "owner")
    customer = _customer_or_404(db, ctx.business_id, customer_id)
    if customer.archived_at is None:
        from app.models.base import utcnow

        customer.archived_at = utcnow()
        db.add(customer)
        record_audit(
            db,
            business_id=ctx.business_id,
            actor_user_id=ctx.user_id,
            action="customer.archived",
            entity_type="customer",
            entity_id=customer.id,
            ip_address=ip,
        )
        db.commit()
        db.refresh(customer)
    return customer


def restore_customer(
    db: Session, ctx: BusinessContext, customer_id: uuid.UUID, ip: str | None = None
) -> Customer:
    """Undo an archive — soft-deleted records stay recoverable (PRD §4.5)."""
    ctx.require_role("staff", "admin", "owner")
    customer = _customer_or_404(db, ctx.business_id, customer_id)
    if customer.archived_at is not None:
        customer.archived_at = None
        db.add(customer)
        record_audit(
            db,
            business_id=ctx.business_id,
            actor_user_id=ctx.user_id,
            action="customer.restored",
            entity_type="customer",
            entity_id=customer.id,
            ip_address=ip,
        )
        db.commit()
        db.refresh(customer)
    return customer


def customer_summary(db: Session, ctx: BusinessContext, customer_id: uuid.UUID) -> dict:
    customer = _customer_or_404(db, ctx.business_id, customer_id)
    summary = cust_repo.sale_summary(db, ctx.business_id, customer_id)
    summary["customer"] = customer
    from app.services.statement import last_reminder_at

    summary["last_reminder_at"] = last_reminder_at(db, ctx, customer_id)
    return summary


def customer_sales(
    db: Session, ctx: BusinessContext, customer_id: uuid.UUID, limit: int, offset: int
):
    customer = _customer_or_404(db, ctx.business_id, customer_id)
    stmt = sales_repo.sales_stmt(db, ctx.business_id, customer_id=customer.id)
    stmt = stmt.order_by(Sale.sale_date.desc(), Sale.created_at.desc())
    rows, total = paginate(db, stmt, limit, offset)
    return rows, total
