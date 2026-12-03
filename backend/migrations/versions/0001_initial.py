"""initial schema — all 17 Ledgerly tables

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-03

Hand-written initial migration matching app/models/*.

FK policy: tenant-owned and financial rows use ON DELETE RESTRICT so history
is never cascade-deleted; nullable actor references use SET NULL; only
membership/notification rows that are meaningless without their parent user
use CASCADE.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

JSON_TYPE = sa.JSON().with_variant(
    __import__("sqlalchemy.dialects.postgresql", fromlist=["JSONB"]).JSONB(),
    "postgresql",
)


def upgrade() -> None:
    # --- users ------------------------------------------------------------
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("full_name", sa.String(length=160), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("phone_number", sa.String(length=32), nullable=True),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("phone_verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_users"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_phone_number", "users", ["phone_number"], unique=False)

    # --- businesses -------------------------------------------------------
    op.create_table(
        "businesses",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=180), nullable=False),
        sa.Column("slug", sa.String(length=200), nullable=True),
        sa.Column("business_type", sa.String(length=100), nullable=False),
        sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("phone_number", sa.String(length=32), nullable=True),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("logo_url", sa.Text(), nullable=True),
        sa.Column(
            "currency_code",
            sa.String(length=3),
            nullable=False,
            server_default="NGN",
        ),
        sa.Column(
            "timezone",
            sa.String(length=64),
            nullable=False,
            server_default="Africa/Lagos",
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["owner_user_id"], ["users.id"], name="fk_businesses_owner_user_id_users",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_businesses"),
        sa.UniqueConstraint("slug", name="uq_businesses_slug"),
    )
    op.create_index("ix_businesses_owner_user_id", "businesses", ["owner_user_id"], unique=False)

    # --- business_memberships ---------------------------------------------
    op.create_table(
        "business_memberships",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column(
            "status", sa.String(length=20), nullable=False, server_default="active"
        ),
        sa.Column("invited_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_business_memberships_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"],
            name="fk_business_memberships_user_id_users", ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["invited_by"], ["users.id"],
            name="fk_business_memberships_invited_by_users", ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_business_memberships"),
        sa.UniqueConstraint(
            "business_id", "user_id", name="uq_business_memberships_business_user"
        ),
    )
    op.create_index(
        "ix_business_memberships_business_id",
        "business_memberships", ["business_id"], unique=False,
    )
    op.create_index(
        "ix_business_memberships_user_id",
        "business_memberships", ["user_id"], unique=False,
    )

    # --- business_settings -------------------------------------------------
    op.create_table(
        "business_settings",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("receipt_footer", sa.Text(), nullable=True),
        sa.Column(
            "receipt_show_logo", sa.Boolean(), nullable=False, server_default=sa.true()
        ),
        sa.Column("default_payment_method", sa.String(length=40), nullable=True),
        sa.Column(
            "low_stock_alert_enabled", sa.Boolean(), nullable=False,
            server_default=sa.false(),
        ),
        sa.Column(
            "notification_preferences", JSON_TYPE, nullable=False,
            server_default="{}",
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_business_settings_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_business_settings"),
        sa.UniqueConstraint("business_id", name="uq_business_settings_business_id"),
    )

    # --- customers ---------------------------------------------------------
    op.create_table(
        "customers",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("full_name", sa.String(length=180), nullable=False),
        sa.Column("phone_number", sa.String(length=32), nullable=True),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_customers_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"],
            name="fk_customers_created_by_users", ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_customers"),
    )
    op.create_index("ix_customers_business_id", "customers", ["business_id"], unique=False)
    op.create_index(
        "ix_customers_business_full_name", "customers",
        ["business_id", "full_name"], unique=False,
    )
    op.create_index(
        "ix_customers_business_phone_number", "customers",
        ["business_id", "phone_number"], unique=False,
    )

    # --- product_categories ------------------------------------------------
    op.create_table(
        "product_categories",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("normalized_name", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_product_categories_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_product_categories"),
    )
    op.create_index(
        "ix_product_categories_business_id",
        "product_categories", ["business_id"], unique=False,
    )
    op.create_index(
        "ix_product_categories_business_normalized_name",
        "product_categories", ["business_id", "normalized_name"], unique=True,
    )

    # --- products ----------------------------------------------------------
    op.create_table(
        "products",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("category_id", sa.Uuid(), nullable=True),
        sa.Column("name", sa.String(length=180), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("sku", sa.String(length=100), nullable=True),
        sa.Column("selling_price", sa.Numeric(14, 2), nullable=False),
        sa.Column("cost_price", sa.Numeric(14, 2), nullable=True),
        sa.Column(
            "unit", sa.String(length=40), nullable=False, server_default="piece"
        ),
        sa.Column("stock_quantity", sa.Numeric(14, 3), nullable=True),
        sa.Column(
            "track_inventory", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
        sa.Column("image_url", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_products_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["category_id"], ["product_categories.id"],
            name="fk_products_category_id_product_categories", ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"],
            name="fk_products_created_by_users", ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_products"),
    )
    op.create_index("ix_products_business_id", "products", ["business_id"], unique=False)
    op.create_index("ix_products_category_id", "products", ["category_id"], unique=False)
    op.create_index("ix_products_business_name", "products", ["business_id", "name"], unique=False)
    # Unique SKU per business when supplied (partial index).
    op.create_index(
        "uq_products_business_sku", "products", ["business_id", "sku"],
        unique=True,
        postgresql_where=sa.text("sku IS NOT NULL"),
        sqlite_where=sa.text("sku IS NOT NULL"),
    )

    # --- sales -------------------------------------------------------------
    op.create_table(
        "sales",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("customer_id", sa.Uuid(), nullable=True),
        sa.Column("transaction_number", sa.String(length=50), nullable=False),
        sa.Column("sale_date", sa.Date(), nullable=False),
        sa.Column("currency_code", sa.String(length=3), nullable=False),
        sa.Column("subtotal", sa.Numeric(14, 2), nullable=False),
        sa.Column("discount_amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("total_amount", sa.Numeric(14, 2), nullable=False),
        sa.Column(
            "status", sa.String(length=20), nullable=False, server_default="completed"
        ),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("voided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("void_reason", sa.Text(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_sales_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["customer_id"], ["customers.id"],
            name="fk_sales_customer_id_customers", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"],
            name="fk_sales_created_by_users", ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_sales"),
        sa.UniqueConstraint(
            "business_id", "transaction_number",
            name="uq_sales_business_transaction_number",
        ),
    )
    op.create_index("ix_sales_business_id", "sales", ["business_id"], unique=False)
    op.create_index(
        "ix_sales_business_sale_date", "sales", ["business_id", "sale_date"], unique=False
    )
    op.create_index(
        "ix_sales_business_customer_id", "sales",
        ["business_id", "customer_id"], unique=False,
    )
    op.create_index(
        "ix_sales_business_status", "sales", ["business_id", "status"], unique=False
    )

    # --- sale_items --------------------------------------------------------
    op.create_table(
        "sale_items",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("sale_id", sa.Uuid(), nullable=False),
        sa.Column("product_id", sa.Uuid(), nullable=True),
        sa.Column("product_name_snapshot", sa.String(length=180), nullable=False),
        sa.Column("sku_snapshot", sa.String(length=100), nullable=True),
        sa.Column("quantity", sa.Numeric(14, 3), nullable=False),
        sa.Column("unit", sa.String(length=40), nullable=False),
        sa.Column("unit_price", sa.Numeric(14, 2), nullable=False),
        sa.Column("discount_amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("line_total", sa.Numeric(14, 2), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_sale_items_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["sale_id"], ["sales.id"],
            name="fk_sale_items_sale_id_sales", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"],
            name="fk_sale_items_product_id_products", ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_sale_items"),
    )
    op.create_index("ix_sale_items_business_id", "sale_items", ["business_id"], unique=False)
    op.create_index("ix_sale_items_sale_id", "sale_items", ["sale_id"], unique=False)
    op.create_index(
        "ix_sale_items_business_sale_id", "sale_items",
        ["business_id", "sale_id"], unique=False,
    )
    op.create_index(
        "ix_sale_items_business_product_id", "sale_items",
        ["business_id", "product_id"], unique=False,
    )

    # --- payments ----------------------------------------------------------
    op.create_table(
        "payments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("sale_id", sa.Uuid(), nullable=False),
        sa.Column("amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("currency_code", sa.String(length=3), nullable=False),
        sa.Column("payment_method", sa.String(length=40), nullable=False),
        sa.Column("payment_reference", sa.String(length=150), nullable=True),
        sa.Column("payment_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "status", sa.String(length=20), nullable=False, server_default="recorded"
        ),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("recorded_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("voided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("void_reason", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_payments_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["sale_id"], ["sales.id"],
            name="fk_payments_sale_id_sales", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["recorded_by"], ["users.id"],
            name="fk_payments_recorded_by_users", ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_payments"),
    )
    op.create_index("ix_payments_business_id", "payments", ["business_id"], unique=False)
    op.create_index("ix_payments_sale_id", "payments", ["sale_id"], unique=False)
    op.create_index(
        "ix_payments_business_sale_id", "payments", ["business_id", "sale_id"], unique=False
    )
    op.create_index(
        "ix_payments_business_payment_date", "payments",
        ["business_id", "payment_date"], unique=False,
    )
    op.create_index(
        "ix_payments_business_status", "payments", ["business_id", "status"], unique=False
    )

    # --- deliveries --------------------------------------------------------
    op.create_table(
        "deliveries",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("sale_id", sa.Uuid(), nullable=False),
        sa.Column(
            "status", sa.String(length=30), nullable=False, server_default="pending"
        ),
        sa.Column("recipient_name", sa.String(length=180), nullable=True),
        sa.Column("recipient_phone", sa.String(length=32), nullable=True),
        sa.Column("address_snapshot", sa.Text(), nullable=True),
        sa.Column("expected_delivery_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_deliveries_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["sale_id"], ["sales.id"],
            name="fk_deliveries_sale_id_sales", ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_deliveries"),
        sa.UniqueConstraint("sale_id", name="uq_deliveries_sale_id"),
    )
    op.create_index("ix_deliveries_business_id", "deliveries", ["business_id"], unique=False)
    op.create_index("ix_deliveries_sale_id", "deliveries", ["sale_id"], unique=False)
    op.create_index(
        "ix_deliveries_business_status", "deliveries",
        ["business_id", "status"], unique=False,
    )

    # --- sale_status_history -----------------------------------------------
    op.create_table(
        "sale_status_history",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("sale_id", sa.Uuid(), nullable=False),
        sa.Column("previous_status", sa.String(length=30), nullable=True),
        sa.Column("new_status", sa.String(length=30), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("changed_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_sale_status_history_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["sale_id"], ["sales.id"],
            name="fk_sale_status_history_sale_id_sales", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["changed_by"], ["users.id"],
            name="fk_sale_status_history_changed_by_users", ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_sale_status_history"),
    )
    op.create_index(
        "ix_sale_status_history_business_id",
        "sale_status_history", ["business_id"], unique=False,
    )
    op.create_index(
        "ix_sale_status_history_sale_id",
        "sale_status_history", ["sale_id"], unique=False,
    )
    op.create_index(
        "ix_sale_status_history_business_sale_id",
        "sale_status_history", ["business_id", "sale_id"], unique=False,
    )

    # --- delivery_status_history -------------------------------------------
    op.create_table(
        "delivery_status_history",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("delivery_id", sa.Uuid(), nullable=False),
        sa.Column("previous_status", sa.String(length=30), nullable=True),
        sa.Column("new_status", sa.String(length=30), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("changed_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_delivery_status_history_business_id_businesses",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["delivery_id"], ["deliveries.id"],
            name="fk_delivery_status_history_delivery_id_deliveries",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["changed_by"], ["users.id"],
            name="fk_delivery_status_history_changed_by_users", ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_delivery_status_history"),
    )
    op.create_index(
        "ix_delivery_status_history_business_id",
        "delivery_status_history", ["business_id"], unique=False,
    )
    op.create_index(
        "ix_delivery_status_history_delivery_id",
        "delivery_status_history", ["delivery_id"], unique=False,
    )
    op.create_index(
        "ix_delivery_status_history_business_delivery_id",
        "delivery_status_history", ["business_id", "delivery_id"], unique=False,
    )

    # --- inventory_movements -----------------------------------------------
    op.create_table(
        "inventory_movements",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("product_id", sa.Uuid(), nullable=False),
        sa.Column("movement_type", sa.String(length=30), nullable=False),
        sa.Column("quantity_delta", sa.Numeric(14, 3), nullable=False),
        sa.Column("reference_type", sa.String(length=40), nullable=True),
        sa.Column("reference_id", sa.Uuid(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_inventory_movements_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"],
            name="fk_inventory_movements_product_id_products", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"],
            name="fk_inventory_movements_created_by_users", ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_inventory_movements"),
    )
    op.create_index(
        "ix_inventory_movements_business_id",
        "inventory_movements", ["business_id"], unique=False,
    )
    op.create_index(
        "ix_inventory_movements_product_id",
        "inventory_movements", ["product_id"], unique=False,
    )
    op.create_index(
        "ix_inventory_movements_business_product_id",
        "inventory_movements", ["business_id", "product_id"], unique=False,
    )

    # --- notifications ------------------------------------------------------
    op.create_table(
        "notifications",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("notification_type", sa.String(length=60), nullable=False),
        sa.Column("title", sa.String(length=180), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("payload", JSON_TYPE, nullable=True),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_notifications_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"],
            name="fk_notifications_user_id_users", ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_notifications"),
    )
    op.create_index("ix_notifications_business_id", "notifications", ["business_id"], unique=False)
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"], unique=False)
    op.create_index(
        "ix_notifications_business_user_id", "notifications",
        ["business_id", "user_id"], unique=False,
    )

    # --- audit_logs ---------------------------------------------------------
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("actor_user_id", sa.Uuid(), nullable=True),
        sa.Column("action", sa.String(length=100), nullable=False),
        sa.Column("entity_type", sa.String(length=80), nullable=False),
        sa.Column("entity_id", sa.Uuid(), nullable=False),
        sa.Column("before_data", JSON_TYPE, nullable=True),
        sa.Column("after_data", JSON_TYPE, nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        # String(45) instead of INET for dialect portability (see docs/DATABASE.md)
        sa.Column("ip_address", sa.String(length=45), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_audit_logs_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["actor_user_id"], ["users.id"],
            name="fk_audit_logs_actor_user_id_users", ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_audit_logs"),
    )
    op.create_index("ix_audit_logs_business_id", "audit_logs", ["business_id"], unique=False)
    op.create_index(
        "ix_audit_logs_business_entity", "audit_logs",
        ["business_id", "entity_type", "entity_id"], unique=False,
    )
    op.create_index(
        "ix_audit_logs_business_created_at", "audit_logs",
        ["business_id", "created_at"], unique=False,
    )

    # --- sync_operations ----------------------------------------------------
    op.create_table(
        "sync_operations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("business_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("idempotency_key", sa.String(length=100), nullable=False),
        sa.Column("operation_type", sa.String(length=50), nullable=False),
        sa.Column("entity_type", sa.String(length=50), nullable=False),
        sa.Column("entity_id", sa.Uuid(), nullable=False),
        sa.Column("request_hash", sa.String(length=128), nullable=False),
        sa.Column("result_status", sa.String(length=30), nullable=False),
        sa.Column("result_payload", JSON_TYPE, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["business_id"], ["businesses.id"],
            name="fk_sync_operations_business_id_businesses", ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"],
            name="fk_sync_operations_user_id_users", ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_sync_operations"),
        sa.UniqueConstraint(
            "business_id", "idempotency_key",
            name="uq_sync_operations_business_idempotency_key",
        ),
    )
    op.create_index(
        "ix_sync_operations_business_id", "sync_operations", ["business_id"], unique=False
    )
    op.create_index(
        "ix_sync_operations_business_created_at", "sync_operations",
        ["business_id", "created_at"], unique=False,
    )


def downgrade() -> None:
    op.drop_table("sync_operations")
    op.drop_table("audit_logs")
    op.drop_table("notifications")
    op.drop_table("inventory_movements")
    op.drop_table("delivery_status_history")
    op.drop_table("sale_status_history")
    op.drop_table("deliveries")
    op.drop_table("payments")
    op.drop_table("sale_items")
    op.drop_table("sales")
    op.drop_table("products")
    op.drop_table("product_categories")
    op.drop_table("customers")
    op.drop_table("business_settings")
    op.drop_table("business_memberships")
    op.drop_table("businesses")
    op.drop_table("users")
