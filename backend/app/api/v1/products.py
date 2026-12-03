"""Product and category endpoints (PRD §7.6)."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api.v1.helpers import client_ip
from app.core.database import get_db
from app.core.dependencies import BusinessContext, get_business_context, require_roles
from app.models import Product, ProductCategory
from app.repositories import products as prod_repo
from app.schemas.product import (
    CategoryCreateIn,
    CategoryOut,
    CategoryUpdateIn,
    ProductCreateIn,
    ProductOut,
    ProductUpdateIn,
)
from app.services import product as product_service
from app.utils.pagination import clamp_limit, paginate

router = APIRouter(tags=["products"])
RequireStaff = require_roles("staff", "admin", "owner")


@router.get("/products")
def list_products(
    q: str | None = Query(default=None, max_length=200),
    include_archived: bool = Query(default=False),
    include_inactive: bool = Query(default=False),
    category_id: UUID | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    stmt = prod_repo.product_search(
        db,
        ctx.business_id,
        q=q,
        include_archived=include_archived,
        include_inactive=include_inactive,
    )
    if category_id:
        stmt = stmt.where(Product.category_id == category_id)
    stmt = stmt.order_by(Product.name.asc())
    rows, total = paginate(db, stmt, clamp_limit(limit), offset)
    return {
        "items": [ProductOut.model_validate(p) for p in rows],
        "limit": clamp_limit(limit),
        "offset": offset,
        "total": total,
    }


@router.post("/products", response_model=ProductOut, status_code=201)
def create_product(
    data: ProductCreateIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    return product_service.create_product(db, ctx, data, ip=client_ip(request))


@router.get("/products/{product_id}", response_model=ProductOut)
def get_product(
    product_id: UUID,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return product_service._product_or_404(db, ctx.business_id, product_id)


@router.patch("/products/{product_id}", response_model=ProductOut)
def update_product(
    product_id: UUID,
    data: ProductUpdateIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    return product_service.update_product(
        db, ctx, product_id, data, ip=client_ip(request)
    )


@router.delete("/products/{product_id}", response_model=ProductOut)
def archive_product(
    product_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    return product_service.archive_product(
        db, ctx, product_id, ip=client_ip(request)
    )


# --- Categories ---------------------------------------------------------------


@router.get("/product-categories")
def list_categories(
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    from sqlalchemy import select

    rows = db.execute(
        select(ProductCategory)
        .where(ProductCategory.business_id == ctx.business_id)
        .order_by(ProductCategory.name.asc())
    ).scalars().all()
    return {"items": [CategoryOut.model_validate(c) for c in rows]}


@router.post("/product-categories", response_model=CategoryOut, status_code=201)
def create_category(
    data: CategoryCreateIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    return product_service.create_category(db, ctx, data, ip=client_ip(request))


@router.patch("/product-categories/{category_id}", response_model=CategoryOut)
def update_category(
    category_id: UUID,
    data: CategoryUpdateIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    return product_service.update_category(
        db, ctx, category_id, data, ip=client_ip(request)
    )
