"use client";

import * as React from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { productService, categoryService } from "@/services/products";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { productSchema, type ProductFormValues } from "@/lib/validation";
import { STANDARD_UNITS, unitLabel } from "@/lib/units";
import { useToast } from "@/components/ui/toast";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { Product, ProductCategory } from "@/types/api";

/**
 * Add / edit a product (PRD §4.6 Screen 8).
 * Category is entered by name and resolved to a category_id —
 * creating the category first when it doesn't exist yet.
 * Inventory tracking is optional (PRD: never force stock configuration).
 */
export function ProductFormDialog({
  open,
  onClose,
  product,
  categories,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** When set, edits this product instead of creating one. */
  product?: Product | null;
  categories: ProductCategory[];
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      category_id: product?.category_id ?? "",
      description: product?.description ?? "",
      sku: product?.sku ?? "",
      selling_price: product?.selling_price ?? "",
      cost_price: product?.cost_price ?? "",
      unit: product?.unit ?? "piece",
      stock_quantity: product?.stock_quantity ?? "",
      track_inventory: product?.track_inventory ?? false,
      is_active: product?.is_active ?? true,
      name: product?.name ?? "",
    },
  });

  // Category is typed by name, resolved to an id on submit.
  const [categoryName, setCategoryName] = React.useState(product?.category_name ?? "");

  React.useEffect(() => {
    if (open) {
      setFormError(null);
      setCategoryName(product?.category_name ?? "");
      reset({
        name: product?.name ?? "",
        category_id: product?.category_id ?? "",
        description: product?.description ?? "",
        sku: product?.sku ?? "",
        selling_price: product?.selling_price ?? "",
        cost_price: product?.cost_price ?? "",
        unit: product?.unit ?? "piece",
        stock_quantity: product?.stock_quantity ?? "",
        track_inventory: product?.track_inventory ?? false,
        is_active: product?.is_active ?? true,
      });
    }
  }, [open, product, reset]);

  const trackInventory = useWatch({ control, name: "track_inventory" });
  const isActive = useWatch({ control, name: "is_active" });

  const resolveCategoryId = async (name: string): Promise<string | null> => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const existing = categories.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing.id;
    try {
      const created = await categoryService.create(trimmed);
      return created.id;
    } catch {
      // Don't block saving the product if the category couldn't be created.
      toast({
        title: "Category not saved",
        description: `"${trimmed}" couldn't be created — the product was saved without a category.`,
        tone: "warning",
      });
      return null;
    }
  };

  const onSubmit = async (values: ProductFormValues) => {
    setFormError(null);
    try {
      const category_id = await resolveCategoryId(categoryName);
      const payload = {
        name: values.name,
        category_id,
        description: values.description || null,
        sku: values.sku || null,
        selling_price: values.selling_price,
        cost_price: values.cost_price || null,
        unit: values.unit,
        stock_quantity: values.track_inventory ? values.stock_quantity || "0" : null,
        track_inventory: values.track_inventory,
        is_active: values.is_active,
      };
      if (product) {
        await productService.update(product.id, payload);
        toast({ title: "Product updated", tone: "success" });
      } else {
        await productService.create(payload);
        toast({ title: "Product added", tone: "success" });
      }
      onSaved();
      onClose();
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      for (const [field, message] of Object.entries(mapped)) {
        if (field in values) setError(field as keyof ProductFormValues, { message });
      }
      if (Object.keys(mapped).length === 0) {
        const message = errorMessage(error);
        setFormError(message);
        toast({ title: "Could not save product", description: message, tone: "error" });
      }
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={product ? "Edit product" : "Add product"}
      description="Products are optional — you can always record a custom item on a sale."
      dismissible={!isSubmitting}
    >
      {formError && (
        <div role="alert" className="mb-4 rounded-[var(--radius-control)] bg-[var(--error-soft)] px-3.5 py-3 text-[13px] font-medium text-[var(--error)]">
          {formError}
        </div>
      )}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div>
          <Label htmlFor="product-name" required>
            Product name
          </Label>
          <Input
            id="product-name"
            placeholder="e.g. Ankara fabric"
            autoComplete="off"
            className="mt-1.5"
            error={errors.name?.message}
            {...register("name")}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="product-category">Category</Label>
            <Input
              id="product-category"
              list="product-categories"
              placeholder="e.g. Fabrics"
              autoComplete="off"
              className="mt-1.5"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
            />
            <datalist id="product-categories">
              {categories.map((category) => (
                <option key={category.id} value={category.name} />
              ))}
            </datalist>
          </div>
          <div>
            <Label htmlFor="product-sku">SKU / code</Label>
            <Input
              id="product-sku"
              placeholder="optional"
              autoComplete="off"
              className="mt-1.5"
              error={errors.sku?.message}
              {...register("sku")}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="product-description">Description</Label>
          <Textarea
            id="product-description"
            placeholder="optional"
            className="mt-1.5 min-h-[64px]"
            {...register("description")}
          />
        </div>

        <div>
          <Label htmlFor="product-unit">Unit</Label>
          <Select id="product-unit" className="mt-1.5" error={errors.unit?.message} {...register("unit")}>
            {STANDARD_UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {unitLabel(unit)}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="product-cost">Cost price</Label>
            <Input
              id="product-cost"
              inputMode="decimal"
              placeholder="0.00"
              className="mt-1.5"
              error={errors.cost_price?.message}
              {...register("cost_price")}
            />
          </div>
          <div>
            <Label htmlFor="product-price" required>
              Selling price
            </Label>
            <Input
              id="product-price"
              inputMode="decimal"
              placeholder="0.00"
              className="mt-1.5"
              error={errors.selling_price?.message}
              {...register("selling_price")}
            />
          </div>
        </div>

        {/* Inventory is optional — never forced (PRD Screen 8). */}
        <div className="rounded-[var(--radius-control)] bg-[var(--muted)] p-3.5">
          <div className="flex items-center justify-between gap-3">
            <span>
              <span className="block text-sm font-semibold text-[var(--text)]">Track inventory</span>
              <span className="block text-[13px] text-[var(--text-secondary)]">
                Optional — leave off if you don&apos;t manage stock.
              </span>
            </span>
            <Switch
              aria-label="Track inventory"
              checked={trackInventory}
              onChange={(checked) =>
                setValue("track_inventory", checked, { shouldValidate: true, shouldDirty: true })
              }
            />
          </div>

          {trackInventory && (
            <div className="mt-3">
              <Label htmlFor="product-stock">Stock quantity</Label>
              <Input
                id="product-stock"
                inputMode="decimal"
                placeholder="0"
                className="mt-1.5"
                error={errors.stock_quantity?.message}
                {...register("stock_quantity")}
              />
            </div>
          )}
        </div>

        {/* Active / inactive status (PRD Screen 8). */}
        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-[var(--muted)] p-3.5">
          <span>
            <span className="block text-sm font-semibold text-[var(--text)]">Active product</span>
            <span className="block text-[13px] text-[var(--text-secondary)]">
              Inactive products stay in history but are hidden from pickers.
            </span>
          </span>
          <Switch
            aria-label="Active product"
            checked={isActive}
            onChange={(checked) => setValue("is_active", checked, { shouldValidate: true, shouldDirty: true })}
          />
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {product ? "Save changes" : "Add product"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
