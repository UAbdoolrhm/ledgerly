"""Product / category repository (tenant-scoped)."""

from __future__ import annotations

import uuid

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.models import Product, ProductCategory


def product_search(
    db: Session,
    business_id: uuid.UUID,
    *,
    q: str | None = None,
    include_archived: bool = False,
    include_inactive: bool = False,
) -> Select:
    stmt = select(Product).where(Product.business_id == business_id)
    if not include_archived:
        stmt = stmt.where(Product.archived_at.is_(None))
    if not include_inactive:
        if include_archived:
            # Archiving also deactivates; include_archived must still show them.
            stmt = stmt.where(
                or_(Product.is_active.is_(True), Product.archived_at.is_not(None))
            )
        else:
            stmt = stmt.where(Product.is_active.is_(True))
    if q:
        needle = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Product.name).like(needle),
                func.lower(func.coalesce(Product.sku, "")).like(needle),
            )
        )
    return stmt


def get_category(
    db: Session, business_id: uuid.UUID, category_id: uuid.UUID
) -> ProductCategory | None:
    stmt = select(ProductCategory).where(
        ProductCategory.id == category_id,
        ProductCategory.business_id == business_id,
    )
    return db.execute(stmt).scalar_one_or_none()


def find_category_by_normalized(
    db: Session, business_id: uuid.UUID, normalized_name: str
) -> ProductCategory | None:
    stmt = select(ProductCategory).where(
        ProductCategory.business_id == business_id,
        ProductCategory.normalized_name == normalized_name,
    )
    return db.execute(stmt).scalar_one_or_none()
