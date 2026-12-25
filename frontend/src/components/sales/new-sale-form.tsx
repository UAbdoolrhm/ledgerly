"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useFieldArray, useWatch, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  PackagePlus,
  Truck,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useSync } from "@/hooks/use-sync";
import { productService } from "@/services/products";
import { customerService } from "@/services/customers";
import { saveSale } from "@/offline/save-sale";
import { cacheProducts } from "@/offline/cache";
import { deviceReference, makeScope } from "@/offline/types";
import { businessToday, formatDate } from "@/lib/dates";
import { computeSaleTotals, formatMoney } from "@/lib/money";
import { paymentMethodLabel, unitLabel, isStandardUnit } from "@/lib/units";
import { newSaleSchema, type NewSaleFormValues } from "@/lib/validation";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { CustomerPicker, type CustomerMode } from "./customer-picker";
import { SaleItemRow } from "./sale-item-row";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

type Step = "entry" | "review" | "success";

interface SuccessState {
  mode: "server" | "local";
  reference: string | null;
  saleId: string | null;
  total: string;
  balance: string;
}

function emptyItem(): NewSaleFormValues["items"][number] {
  return {
    source: "custom",
    product_id: undefined,
    product_name: "",
    custom_name: "",
    quantity: "1",
    unit: "piece",
    unit_price: "",
    discount: "",
  };
}

export function NewSaleForm() {
  const { business, user } = useAuth();
  const { online, syncing, refreshCounts, syncNow } = useSync();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const currency = business?.currency_code ?? "NGN";
  const timezone = business?.timezone;

  const [step, setStep] = React.useState<Step>("entry");
  const [saving, setSaving] = React.useState(false);
  const [success, setSuccess] = React.useState<SuccessState | null>(null);
  const idempotencyKey = React.useRef<string>(crypto.randomUUID());

  const productsQuery = useQuery({
    queryKey: ["products", "all"],
    queryFn: async () => {
      const page = await productService.list({ limit: 200 });
      // Cache for offline sale entry (PRD §8.2).
      const scope = makeScope(user?.id, business?.id);
      void cacheProducts(scope, page.items).catch(() => undefined);
      return page.items;
    },
    staleTime: 60_000,
  });

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors },
  } = useForm<NewSaleFormValues>({
    resolver: zodResolver(newSaleSchema),
    defaultValues: {
      sale_date: businessToday(timezone),
      customer_mode: "walk_in",
      customer_id: "",
      new_customer_name: "",
      new_customer_phone: "",
      items: [emptyItem()],
      order_discount: "",
      amount_paid: "",
      payment_method: "",
      payment_reference: "",
      delivery_required: false,
      delivery_address: "",
      delivery_expected_date: "",
      notes: "",
    },
    mode: "onSubmit",
  });

  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  // useWatch returns a partial shape; the resolver guarantees the full shape.
  const watched = useWatch({ control });
  const values = (watched ?? {}) as NewSaleFormValues;
  const items = values.items ?? [];

  const totals = computeSaleTotals({
    items: items.map((item) => ({
      quantity: item.quantity,
      unitPrice: item.unit_price,
      discount: item.discount,
    })),
    orderDiscount: values.order_discount,
    amountPaid: values.amount_paid,
  });

  const paidPositive = totals.amountPaid !== "0.00";

  const patchItem = (index: number, patch: Partial<NewSaleFormValues["items"][number]>) => {
    for (const [key, value] of Object.entries(patch)) {
      setValue(`items.${index}.${key}` as `items.${number}.${keyof NewSaleFormValues["items"][number]}`, value as never, {
        shouldValidate: true,
        shouldDirty: true,
      });
    }
  };

  const onEntrySubmit: SubmitHandler<NewSaleFormValues> = () => {
    setStep("review");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const performSave = async () => {
    setSaving(true);
    try {
      let customerId: string | null = null;
      const mode = values.customer_mode as CustomerMode;

      if (mode === "existing") customerId = values.customer_id || null;

      if (mode === "new") {
        if (!online) throw new Error("New customers need a connection. Record this as a walk-in and add them later.");
        const created = await customerService.create({
          full_name: values.new_customer_name!.trim(),
          phone_number: values.new_customer_phone || null,
        });
        customerId = created.id;
      }

      const result = await saveSale(
        {
          idempotency_key: idempotencyKey.current,
          sale_date: values.sale_date,
          customer_id: customerId,
          items: items.map((item) => ({
            product_id: item.source === "product" ? item.product_id ?? null : null,
            product_name:
              (item.source === "product" ? item.product_name : item.custom_name)?.trim() || "Item",
            quantity: item.quantity,
            unit: item.unit || "piece",
            unit_price: item.unit_price,
            discount_amount: item.discount || "0",
          })),
          order_discount: values.order_discount || "0",
          amount_paid: values.amount_paid || "0",
          payment_method: paidPositive ? values.payment_method : null,
          payment_reference: values.payment_reference || null,
          delivery_required: values.delivery_required,
          delivery_address: values.delivery_required ? values.delivery_address || null : null,
          delivery_expected_date: values.delivery_required ? values.delivery_expected_date || null : null,
          notes: values.notes || null,
        },
        { scope: makeScope(user?.id, business?.id) },
      );

      if (result.mode === "server" && result.sale) {
        setSuccess({
          mode: "server",
          reference: result.sale.transaction_number,
          saleId: result.sale.id,
          total: result.sale.total_amount ?? totals.total,
          balance: result.sale.balance ?? totals.balance,
        });
      } else {
        setSuccess({
          mode: "local",
          reference: result.local ? deviceReference(result.local.local_id) : null,
          saleId: null,
          total: totals.total,
          balance: totals.balance,
        });
        void refreshCounts();
      }
      setStep("success");

      void queryClient.invalidateQueries({ queryKey: ["sales"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["deliveries"] });
      window.scrollTo({ top: 0 });
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      for (const [field, message] of Object.entries(mapped)) {
        if (field === "items") {
          toast({ title: "Check the sale items", description: message, tone: "error" });
        } else if (field in values) {
          setError(field as keyof NewSaleFormValues, { message });
        }
      }
      if (Object.keys(mapped).length === 0) {
        toast({ title: "Could not save the sale", description: errorMessage(error), tone: "error" });
      }
      setStep("entry");
    } finally {
      setSaving(false);
    }
  };

  const resetForNewSale = () => {
    idempotencyKey.current = crypto.randomUUID();
    reset({
      sale_date: businessToday(timezone),
      customer_mode: "walk_in",
      customer_id: "",
      new_customer_name: "",
      new_customer_phone: "",
      items: [emptyItem()],
      order_discount: "",
      amount_paid: "",
      payment_method: "",
      payment_reference: "",
      delivery_required: false,
      delivery_address: "",
      delivery_expected_date: "",
      notes: "",
    });
    setSuccess(null);
    setStep("entry");
    window.scrollTo({ top: 0 });
  };

  if (step === "success" && success) {
    return (
      <SaleSuccess
        success={success}
        onNewSale={resetForNewSale}
        onSyncNow={() => void syncNow()}
        syncing={syncing}
      />
    );
  }

  if (step === "review") {
    return (
      <ReviewStep
        values={values}
        totals={totals}
        currency={currency}
        timezone={timezone}
        saving={saving}
        onBack={() => setStep("entry")}
        onSave={() => void performSave()}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit(onEntrySubmit)} noValidate className="space-y-4">
      {/* Date + customer */}
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="sale_date" required>
              Transaction date
            </Label>
            <Input
              id="sale_date"
              type="date"
              className="mt-1.5"
              error={errors.sale_date?.message}
              {...register("sale_date")}
            />
          </div>
          <div className="hidden items-end sm:flex">
            <p className="pb-3 text-[13px] text-[var(--text-secondary)]">
              Defaults to today in your business time zone{timezone ? ` (${timezone})` : ""}.
            </p>
          </div>
        </div>
      </div>

      <CustomerPicker
        mode={(values.customer_mode ?? "walk_in") as CustomerMode}
        onModeChange={(mode) => setValue("customer_mode", mode, { shouldValidate: true })}
        selectedId={values.customer_id ?? ""}
        onSelect={(id) => setValue("customer_id", id, { shouldValidate: true })}
        newName={values.new_customer_name ?? ""}
        newPhone={values.new_customer_phone ?? ""}
        onNewNameChange={(value) => setValue("new_customer_name", value, { shouldValidate: true })}
        onNewPhoneChange={(value) => setValue("new_customer_phone", value, { shouldValidate: true })}
        nameError={errors.new_customer_name?.message}
        phoneError={errors.new_customer_phone?.message}
        idError={errors.customer_id?.message}
      />

      {/* Items */}
      <section aria-label="Sale items">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-[var(--text)]">Items</h2>
          <span className="text-[13px] text-[var(--text-secondary)]">{fields.length} line{fields.length > 1 ? "s" : ""}</span>
        </div>

        {errors.items?.root?.message && (
          <p role="alert" className="mb-2 rounded-[var(--radius-control)] bg-[var(--error-soft)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--error)]">
            {errors.items.root.message}
          </p>
        )}

        <div className="space-y-3">
          {fields.map((field, index) => (
            <SaleItemRow
              key={field.id}
              index={index}
              item={items[index] ?? emptyItem()}
              errors={errors.items?.[index]}
              products={productsQuery.data ?? []}
              currency={currency}
              onPatch={(patch) => patchItem(index, patch)}
              onRemove={() => remove(index)}
              canRemove={fields.length > 1}
            />
          ))}
        </div>

        {productsQuery.isLoading ? (
          <Skeleton className="mt-3 h-11 w-40" />
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            icon={<PackagePlus className="h-4 w-4" aria-hidden />}
            onClick={() => append(emptyItem())}
          >
            Add another item
          </Button>
        )}
      </section>

      {/* Order discount + totals */}
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="order_discount">Overall discount</Label>
            <Input
              id="order_discount"
              inputMode="decimal"
              placeholder="0.00"
              className="mt-1.5"
              error={errors.order_discount?.message}
              {...register("order_discount")}
            />
          </div>
        </div>

        <dl className="mt-4 space-y-2 border-t border-[var(--border)] pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">Subtotal</dt>
            <dd className="amount text-[var(--text)]">{formatMoney(totals.subtotal, currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">Order discount</dt>
            <dd className="amount text-[var(--text)]">− {formatMoney(totals.orderDiscount, currency)}</dd>
          </div>
          <div className="flex justify-between border-t border-[var(--border)] pt-2.5">
            <dt className="text-base font-semibold text-[var(--text)]">Total</dt>
            <dd className="amount text-base text-[var(--text)]">{formatMoney(totals.total, currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">Balance due</dt>
            <dd className="amount text-[var(--warning)]">{formatMoney(totals.balance, currency)}</dd>
          </div>
        </dl>
      </div>

      {/* Payment */}
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="text-[15px] font-semibold text-[var(--text)]">Payment</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="amount_paid">Amount paid now</Label>
            <Input
              id="amount_paid"
              inputMode="decimal"
              placeholder="0.00"
              className="mt-1.5"
              error={errors.amount_paid?.message}
              {...register("amount_paid")}
            />
            <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
              Leave 0 for a later payment.
            </p>
          </div>

          {paidPositive && (
            <div>
              <Label htmlFor="payment_method" required>
                Payment method
              </Label>
              <Select
                id="payment_method"
                placeholder="Choose method"
                className="mt-1.5"
                error={errors.payment_method?.message}
                {...register("payment_method")}
              >
                {["cash", "transfer", "card", "pos", "mobile_money", "cheque", "other"].map((method) => (
                  <option key={method} value={method}>
                    {paymentMethodLabel(method)}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>

        {paidPositive && (
          <div className="mt-4">
            <Label htmlFor="payment_reference">Payment reference (optional)</Label>
            <Input
              id="payment_reference"
              placeholder="e.g. transfer receipt number"
              autoComplete="off"
              className="mt-1.5"
              {...register("payment_reference")}
            />
          </div>
        )}
      </div>

      {/* Delivery */}
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--info-soft)] text-[var(--info)]">
              <Truck className="h-4 w-4" aria-hidden />
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-[var(--text)]">Delivery required</span>
              <span className="block text-[13px] text-[var(--text-secondary)]">
                Independent of payment status
              </span>
            </span>
          </div>
          <Switch
            aria-label="Delivery required"
            checked={values.delivery_required ?? false}
            onChange={(checked) => setValue("delivery_required", checked, { shouldValidate: true })}
          />
        </div>

        {values.delivery_required && (
          <div className="mt-4 space-y-4">
            <div>
              <Label htmlFor="delivery_address" required>
                Delivery address
              </Label>
              <Textarea
                id="delivery_address"
                placeholder="Where should this order be delivered?"
                className="min-h-[72px]"
                error={errors.delivery_address?.message}
                {...register("delivery_address")}
              />
            </div>
            <div>
              <Label htmlFor="delivery_expected_date">Expected delivery date</Label>
              <Input
                id="delivery_expected_date"
                type="date"
                className="mt-1.5"
                {...register("delivery_expected_date")}
              />
            </div>
          </div>
        )}
      </div>

      {/* Notes */}
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <Label htmlFor="notes">Notes (optional)</Label>
        <Textarea
          id="notes"
          placeholder="Anything worth remembering about this order"
          className="mt-1.5 min-h-[72px]"
          {...register("notes")}
        />
      </div>

      {!online && (
        <div className="flex items-start gap-2.5 rounded-[var(--radius-control)] bg-[var(--warning-soft)] px-4 py-3 text-[13px] font-medium text-[var(--warning)]">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          You&apos;re offline. This sale will be saved on this device and backed up automatically when you reconnect.
        </div>
      )}

      {/* Sticky action bar */}
      <div className="sticky bottom-20 z-20 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]/95 p-3.5 shadow-[var(--shadow-pop)] backdrop-blur lg:bottom-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[13px] text-[var(--text-secondary)]">Total</p>
            <p className="amount text-lg text-[var(--text)]">{formatMoney(totals.total, currency)}</p>
          </div>
          <Button type="submit" size="lg" icon={<ArrowRight className="h-4 w-4" aria-hidden />}>
            Review sale
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Small helper removed — sync state comes from the provider at the top. */

// ---------------------------------------------------------------------------
// Review step
// ---------------------------------------------------------------------------

function ReviewStep({
  values,
  totals,
  currency,
  timezone,
  saving,
  onBack,
  onSave,
}: {
  values: NewSaleFormValues;
  totals: ReturnType<typeof computeSaleTotals>;
  currency: string;
  timezone?: string;
  saving: boolean;
  onBack: () => void;
  onSave: () => void;
}) {
  const items = values.items ?? [];
  const customerLabel =
    values.customer_mode === "walk_in"
      ? "Walk-in customer"
      : values.customer_mode === "new"
        ? `${values.new_customer_name ?? "New customer"}${values.new_customer_phone ? ` · ${values.new_customer_phone}` : ""}`
        : "Selected customer";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--green)]">
            <CheckCircle2 className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[var(--text)]">Review your sale</h1>
            <p className="text-[13px] text-[var(--text-secondary)]">
              {formatDate(values.sale_date, timezone)} · {customerLabel}
            </p>
          </div>
        </div>

        <ul className="mt-5 divide-y divide-[var(--border)]">
          {items.map((item, index) => {
            const name =
              item.source === "product" ? item.product_name || "Product" : item.custom_name || "Item";
            const unit = isStandardUnit(item.unit) ? unitLabel(item.unit) : item.unit || "unit";
            const line = computeSaleTotals({
              items: [{ quantity: item.quantity, unitPrice: item.unit_price, discount: item.discount }],
            }).lines[0];
            return (
              <li key={index} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--text)]">{name}</p>
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    {item.quantity} {unit} × {formatMoney(item.unit_price, currency)}
                    {item.discount ? ` · discount ${formatMoney(item.discount, currency)}` : ""}
                  </p>
                </div>
                <span className="amount shrink-0 text-sm text-[var(--text)]">{formatMoney(line?.net ?? "0", currency)}</span>
              </li>
            );
          })}
        </ul>

        <dl className="mt-2 space-y-2 border-t border-[var(--border)] pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">Subtotal</dt>
            <dd className="amount">{formatMoney(totals.subtotal, currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">Overall discount</dt>
            <dd className="amount">− {formatMoney(totals.orderDiscount, currency)}</dd>
          </div>
          <div className="flex justify-between border-t border-[var(--border)] pt-2.5">
            <dt className="text-base font-semibold">Total</dt>
            <dd className="amount text-base">{formatMoney(totals.total, currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">Amount paid</dt>
            <dd className="amount">{formatMoney(totals.amountPaid, currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">
              Balance due {totals.amountPaid !== "0.00" && values.payment_method ? `(${paymentMethodLabel(values.payment_method)})` : ""}
            </dt>
            <dd className="amount text-[var(--warning)]">{formatMoney(totals.balance, currency)}</dd>
          </div>
        </dl>

        {(values.delivery_required || values.notes) && (
          <div className="mt-4 space-y-2 border-t border-[var(--border)] pt-4 text-[13px] text-[var(--text-secondary)]">
            {values.delivery_required && (
              <p>
                <span className="font-semibold text-[var(--text)]">Delivery:</span>{" "}
                {values.delivery_address}
                {values.delivery_expected_date ? ` · expected ${formatDate(values.delivery_expected_date, timezone)}` : ""}
              </p>
            )}
            {values.notes && (
              <p>
                <span className="font-semibold text-[var(--text)]">Notes:</span> {values.notes}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <Button variant="outline" size="lg" onClick={onBack} disabled={saving}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to edit
        </Button>
        <Button size="lg" onClick={onSave} loading={saving}>
          Save sale
        </Button>
      </div>
      <p className="text-center text-[13px] text-[var(--text-secondary)]">
        Saving creates one transaction — pressing again won&apos;t duplicate it.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Success state
// ---------------------------------------------------------------------------

function SaleSuccess({
  success,
  onNewSale,
  onSyncNow,
  syncing,
}: {
  success: SuccessState;
  onNewSale: () => void;
  onSyncNow: () => void;
  syncing: boolean;
}) {
  const router = useRouter();

  return (
    <div className="mx-auto max-w-md py-6 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--success)]">
        <CheckCircle2 className="h-7 w-7" aria-hidden />
      </span>

      <h1 className="mt-4 text-xl font-semibold tracking-tight text-[var(--text)]">
        {success.mode === "server" ? "Sale recorded" : "Sale saved on this device"}
      </h1>

      {success.mode === "server" ? (
        <>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Transaction reference
          </p>
          <p className="mt-1 inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-[var(--muted)] px-3 py-1.5 font-mono text-sm font-semibold text-[var(--text)]">
            {success.reference}
          </p>
          <p className="mt-3 text-sm text-[var(--text-secondary)]">
            Total <span className="amount font-semibold text-[var(--text)]">{success.total}</span>
          </p>
        </>
      ) : (
        <>
          {success.reference && (
            <>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">Device reference</p>
              <p className="mt-1 inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-[var(--muted)] px-3 py-1.5 font-mono text-sm font-semibold text-[var(--text)]">
                {success.reference}
              </p>
            </>
          )}
          <div className="mt-3 flex justify-center">
            <Badge tone="warning" dot>
              Saved on this device
            </Badge>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            You&apos;re offline — the sale is safely stored on this device and will be
            <span className="font-semibold text-[var(--text)]"> backed up to the server </span>
            automatically once you reconnect. It gets its transaction number then.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="outline" size="sm" onClick={onSyncNow} loading={syncing} icon={<RefreshCw className="h-4 w-4" aria-hidden />}>
              Try now
            </Button>
          </div>
        </>
      )}

      <div className="mt-6 flex flex-col gap-2.5">
        {success.mode === "server" && success.saleId && (
          <Button size="lg" fullWidth onClick={() => router.push(`/records/${success.saleId}`)}>
            View receipt
          </Button>
        )}
        <Button variant="outline" size="lg" fullWidth onClick={onNewSale}>
          Record another sale
        </Button>
        <Button variant="ghost" size="lg" fullWidth onClick={() => router.push("/dashboard")}>
          Back to dashboard
        </Button>
      </div>
    </div>
  );
}
