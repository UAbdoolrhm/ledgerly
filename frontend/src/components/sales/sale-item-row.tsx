"use client";

import * as React from "react";
import { Trash2, Package, PenLine } from "lucide-react";
import type { Product } from "@/types/api";
import type { NewSaleFormValues } from "@/lib/validation";
import { computeSaleTotals, formatMoney, formatNumber } from "@/lib/money";
import { isStandardUnit, STANDARD_UNITS, unitLabel } from "@/lib/units";
import { cn } from "@/lib/cn";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

export interface SaleItemRowProps {
  index: number;
  item: NewSaleFormValues["items"][number];
  errors?: {
    product_name?: { message?: string };
    custom_name?: { message?: string };
    quantity?: { message?: string };
    unit?: { message?: string };
    unit_price?: { message?: string };
    discount?: { message?: string };
  };
  products: Product[];
  currency: string;
  onPatch: (patch: Partial<NewSaleFormValues["items"][number]>) => void;
  onRemove: () => void;
  canRemove: boolean;
}

/**
 * One dynamic sale line: product picker OR custom item name,
 * quantity, unit (incl. custom), unit price, line discount, live total.
 * All money math goes through decimal-safe helpers.
 */
export function SaleItemRow({
  index,
  item,
  errors = {},
  products,
  currency,
  onPatch,
  onRemove,
  canRemove,
}: SaleItemRowProps) {
  const [customUnit, setCustomUnit] = React.useState(!isStandardUnit(item.unit));

  const productOptions: ComboboxOption[] = React.useMemo(
    () =>
      products.map((product) => ({
        id: product.id,
        label: product.name,
        sublabel: `${formatMoney(product.selling_price, currency)} · ${unitLabel(product.unit)}`,
      })),
    [products, currency],
  );

  const totals = computeSaleTotals({
    items: [{ quantity: item.quantity, unitPrice: item.unit_price, discount: item.discount }],
  });

  const selectProduct = (option: ComboboxOption | null) => {
    if (!option) {
      onPatch({ product_id: undefined });
      return;
    }
    const product = products.find((p) => p.id === option.id);
    if (!product) return;
    onPatch({
      product_id: product.id,
      product_name: product.name,
      unit: product.unit,
      unit_price: product.selling_price,
    });
    setCustomUnit(!isStandardUnit(product.unit));
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex rounded-[var(--radius-control)] bg-[var(--muted)] p-1" role="group" aria-label={`Item ${index + 1} source`}>
          <button
            type="button"
            aria-pressed={item.source === "product"}
            onClick={() => onPatch({ source: "product" })}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold transition",
              item.source === "product"
                ? "bg-[var(--surface)] text-[var(--text)] shadow-[0_1px_2px_rgba(16,28,44,0.08)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text)]",
            )}
          >
            <Package className="h-3.5 w-3.5" aria-hidden />
            Product
          </button>
          <button
            type="button"
            aria-pressed={item.source === "custom"}
            onClick={() => onPatch({ source: "custom" })}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold transition",
              item.source === "custom"
                ? "bg-[var(--surface)] text-[var(--text)] shadow-[0_1px_2px_rgba(16,28,44,0.08)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text)]",
            )}
          >
            <PenLine className="h-3.5 w-3.5" aria-hidden />
            Custom item
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="amount text-[15px] text-[var(--text)]">{formatMoney(totals.lines[0]?.net ?? "0", currency)}</span>
          {canRemove && (
            <button
              type="button"
              onClick={onRemove}
              aria-label={`Remove item ${index + 1}`}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--error)] hover:bg-[var(--error-soft)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 space-y-3">
        {item.source === "product" ? (
          <div>
            <Label htmlFor={`item-${index}-product`}>Product</Label>
            <Combobox
              id={`item-${index}-product`}
              aria-label={`Item ${index + 1} product`}
              className="mt-1.5"
              placeholder="Search products…"
              options={productOptions}
              value={item.product_id ?? ""}
              onSelect={selectProduct}
              emptyText="No products yet — use Custom item instead"
              error={errors.product_name?.message}
            />
          </div>
        ) : (
          <div>
            <Label htmlFor={`item-${index}-name`}>Item name</Label>
            <Input
              id={`item-${index}-name`}
              placeholder="e.g. Ankara fabric"
              autoComplete="off"
              className="mt-1.5"
              value={item.custom_name ?? ""}
              onChange={(e) => onPatch({ custom_name: e.target.value })}
              error={errors.custom_name?.message}
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <Label htmlFor={`item-${index}-qty`}>Qty</Label>
            <Input
              id={`item-${index}-qty`}
              inputMode="decimal"
              placeholder="1"
              className="mt-1.5"
              value={item.quantity}
              onChange={(e) => onPatch({ quantity: e.target.value })}
              error={errors.quantity?.message}
            />
          </div>

          <div>
            <Label htmlFor={`item-${index}-unit`}>Unit</Label>
            {customUnit ? (
              <Input
                id={`item-${index}-unit`}
                placeholder="e.g. roll"
                autoComplete="off"
                className="mt-1.5"
                value={isStandardUnit(item.unit) ? "" : item.unit}
                onChange={(e) => onPatch({ unit: e.target.value })}
                error={errors.unit?.message}
              />
            ) : (
              <Select
                id={`item-${index}-unit`}
                className="mt-1.5"
                value={item.unit}
                error={errors.unit?.message}
                onChange={(e) => {
                  if (e.target.value === "custom") {
                    setCustomUnit(true);
                    onPatch({ unit: "" });
                  } else {
                    onPatch({ unit: e.target.value });
                  }
                }}
              >
                {STANDARD_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unitLabel(unit)}
                  </option>
                ))}
                <option value="custom">Custom…</option>
              </Select>
            )}
          </div>

          <div>
            <Label htmlFor={`item-${index}-price`}>Unit price</Label>
            <Input
              id={`item-${index}-price`}
              inputMode="decimal"
              placeholder="0.00"
              className="mt-1.5"
              value={item.unit_price}
              onChange={(e) => onPatch({ unit_price: e.target.value })}
              error={errors.unit_price?.message}
            />
          </div>

          <div>
            <Label htmlFor={`item-${index}-discount`}>Discount</Label>
            <Input
              id={`item-${index}-discount`}
              inputMode="decimal"
              placeholder="0.00"
              className="mt-1.5"
              value={item.discount ?? ""}
              onChange={(e) => onPatch({ discount: e.target.value })}
              error={errors.discount?.message}
            />
          </div>
        </div>

        <p className="text-[13px] text-[var(--text-secondary)]">
          Line total:{" "}
          <span className="amount font-semibold text-[var(--text)]">
            {formatMoney(totals.lines[0]?.net ?? "0", currency)}
          </span>
          {Number(item.quantity) > 0 && (
            <span className="text-[var(--text-muted)]">
              {" "}
              ({formatNumber(item.quantity)} {isStandardUnit(item.unit) ? unitLabel(item.unit) : item.unit || "unit"} × {formatMoney(item.unit_price, currency)})
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
