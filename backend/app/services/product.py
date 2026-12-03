"""Product and category services."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import BusinessContext
from app.core.errors import ConflictError, NotFoundError
from app.models import Product, ProductCategory
from app.repositories import products as prod_repo
from app.schemas.product import (
    CategoryCreateIn,
    CategoryUpdateIn,
    ProductCreateIn,
    ProductUpdateIn,
)
from app.services.audit import record_audit


def _product_or_404(db: Session, business_id: uuid.UUID, product_id: uuid.UUID) -> Product:
    product = db.get(Product, product_id)
    if product is None or product.business_id != business_id:
        raise NotFoundError("Product not found.")
    return product


def _category_or_404(
    db: Session, business_id: uuid.UUID, category_id: uuid.UUID
) -> ProductCategory:
    category = prod_repo.get_category(db, business_id, category_id)
    if category is None:
        raise NotFoundError("Product category not found.")
    return category


# --- Categories ---------------------------------------------------------------

def create_category(
    db: Session, ctx: BusinessContext, data: CategoryCreateIn, ip: str | None = None
) -> ProductCategory:
    ctx.require_role("staff", "admin", "owner")
    normalized = data.name.strip().lower()
    if prod_repo.find_category_by_normalized(db, ctx.business_id, normalized):
        raise ConflictError(
            "A category with this name already exists.", code="category_exists"
        )
    category = ProductCategory(
        business_id=ctx.business_id, name=data.name.strip(), normalized_name=normalized
    )
    db.add(category)
    db.flush()
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="product_category.created",
        entity_type="product_category",
        entity_id=category.id,
        after={"name": category.name},
        ip_address=ip,
    )
    db.commit()
    db.refresh(category)
    return category


def update_category(
    db: Session,
    ctx: BusinessContext,
    category_id: uuid.UUID,
    data: CategoryUpdateIn,
    ip: str | None = None,
) -> ProductCategory:
    ctx.require_role("staff", "admin", "owner")
    category = _category_or_404(db, ctx.business_id, category_id)
    normalized = data.name.strip().lower()
    existing = prod_repo.find_category_by_normalized(db, ctx.business_id, normalized)
    if existing is not None and existing.id != category.id:
        raise ConflictError(
            "A category with this name already exists.", code="category_exists"
        )
    before = {"name": category.name}
    category.name = data.name.strip()
    category.normalized_name = normalized
    db.add(category)
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="product_category.updated",
        entity_type="product_category",
        entity_id=category.id,
        before=before,
        after={"name": category.name},
        ip_address=ip,
    )
    db.commit()
    db.refresh(category)
    return category


# --- Products -----------------------------------------------------------------

def create_product(
    db: Session, ctx: BusinessContext, data: ProductCreateIn, ip: str | None = None
) -> Product:
    ctx.require_role("staff", "admin", "owner")
    if data.category_id:
        _category_or_404(db, ctx.business_id, data.category_id)
    sku = data.sku.strip() if data.sku else None
    if sku:
        existing = db.execute(
            select(Product).where(
                Product.business_id == ctx.business_id, Product.sku == sku
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise ConflictError(
                "A product with this SKU already exists.", code="sku_exists"
            )
    product = Product(
        business_id=ctx.business_id,
        category_id=data.category_id,
        name=data.name,
        description=data.description,
        sku=sku,
        selling_price=data.selling_price,
        cost_price=data.cost_price,
        unit=data.unit or "piece",
        stock_quantity=data.stock_quantity,
        track_inventory=data.track_inventory,
        image_url=data.image_url,
        created_by=ctx.user_id,
    )
    db.add(product)
    db.flush()
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="product.created",
        entity_type="product",
        entity_id=product.id,
        after={"name": product.name, "sku": product.sku,
               "selling_price": str(product.selling_price)},
        ip_address=ip,
    )
    db.commit()
    db.refresh(product)
    return product


def update_product(
    db: Session,
    ctx: BusinessContext,
    product_id: uuid.UUID,
    data: ProductUpdateIn,
    ip: str | None = None,
) -> Product:
    ctx.require_role("staff", "admin", "owner")
    product = _product_or_404(db, ctx.business_id, product_id)
    changes = data.model_dump(exclude_unset=True)
    if "category_id" in changes and changes["category_id"] is not None:
        _category_or_404(db, ctx.business_id, changes["category_id"])
    if changes.get("sku"):
        sku = changes["sku"].strip()
        other = db.execute(
            select(Product).where(
                Product.business_id == ctx.business_id,
                Product.sku == sku,
                Product.id != product.id,
            )
        ).scalar_one_or_none()
        if other is not None:
            raise ConflictError(
                "A product with this SKU already exists.", code="sku_exists"
            )
        changes["sku"] = sku
    before = {k: getattr(product, k) for k in changes}
    for key, value in changes.items():
        setattr(product, key, value)
    db.add(product)
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="product.updated",
        entity_type="product",
        entity_id=product.id,
        before={k: str(v) for k, v in before.items()},
        after={k: str(v) for k, v in changes.items()},
        ip_address=ip,
    )
    db.commit()
    db.refresh(product)
    return product


def archive_product(
    db: Session, ctx: BusinessContext, product_id: uuid.UUID, ip: str | None = None
) -> Product:
    """Soft-archive; historical sale items keep their snapshots."""
    ctx.require_role("staff", "admin", "owner")
    product = _product_or_404(db, ctx.business_id, product_id)
    if product.archived_at is None:
        from app.models.base import utcnow

        product.archived_at = utcnow()
        product.is_active = False
        db.add(product)
        record_audit(
            db,
            business_id=ctx.business_id,
            actor_user_id=ctx.user_id,
            action="product.archived",
            entity_type="product",
            entity_id=product.id,
            ip_address=ip,
        )
        db.commit()
        db.refresh(product)
    return product
