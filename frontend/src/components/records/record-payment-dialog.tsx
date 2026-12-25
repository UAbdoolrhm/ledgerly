"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { savePayment } from "@/offline/save-payment";
import { makeScope } from "@/offline/types";
import { useAuth } from "@/hooks/use-auth";
import { useSync } from "@/hooks/use-sync";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { formatMoney, toDecimal } from "@/lib/money";
import { PAYMENT_METHODS, paymentMethodLabel } from "@/lib/units";
import { recordPaymentSchema, paymentExceedsBalance, type RecordPaymentFormValues } from "@/lib/validation";
import { useToast } from "@/components/ui/toast";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

/**
 * Record payment against a sale (PRD Journey C / Screen 9).
 * Validates amount > 0 and amount ≤ outstanding balance.
 */
export function RecordPaymentDialog({
  open,
  onClose,
  saleId,
  balance,
  currency,
  defaultMethod,
  onRecorded,
}: {
  open: boolean;
  onClose: () => void;
  saleId: string;
  balance: string;
  currency: string;
  defaultMethod?: string | null;
  onRecorded: () => void;
}) {
  const { toast } = useToast();
  const { user, business } = useAuth();
  const { refreshCounts } = useSync();
  const [formError, setFormError] = React.useState<string | null>(null);
  // One key per payment attempt, reused if the user retries after a timeout,
  // so a payment can never be recorded twice (PRD §8.3).
  const idempotencyKey = React.useRef<string>("");

  const {
    register,
    handleSubmit,
    setError,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RecordPaymentFormValues>({
    resolver: zodResolver(recordPaymentSchema),
    defaultValues: {
      amount: balance,
      payment_method: defaultMethod || "",
      payment_reference: "",
      payment_date: new Date().toISOString().slice(0, 10),
      notes: "",
    },
  });

  React.useEffect(() => {
    if (open) {
      reset({
        amount: balance,
        payment_method: defaultMethod || "",
        payment_reference: "",
        payment_date: new Date().toISOString().slice(0, 10),
        notes: "",
      });
      setFormError(null);
      idempotencyKey.current = crypto.randomUUID();
    }
  }, [open, balance, defaultMethod, reset]);

  const amount = watch("amount");
  const exceeds = amount ? paymentExceedsBalance(amount, balance) : false;

  const onSubmit = async (values: RecordPaymentFormValues) => {
    setFormError(null);
    if (paymentExceedsBalance(values.amount, balance)) {
      setError("amount", { message: `Payment cannot exceed the outstanding balance (${formatMoney(balance, currency)})` });
      return;
    }
    try {
      const result = await savePayment(
        saleId,
        {
          idempotency_key: idempotencyKey.current || crypto.randomUUID(),
          amount: toDecimal(values.amount).toFixed(2),
          payment_method: values.payment_method,
          payment_reference: values.payment_reference || null,
          payment_date: values.payment_date || null,
          notes: values.notes || null,
        },
        { scope: makeScope(user?.id, business?.id) },
      );
      if (result.mode === "server") {
        toast({ title: "Payment recorded", tone: "success" });
      } else {
        void refreshCounts();
        toast({
          title: "Payment saved on this device",
          description: "It will be backed up when you reconnect. The balance updates then.",
          tone: "info",
        });
      }
      reset();
      onRecorded();
      onClose();
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      for (const [field, message] of Object.entries(mapped)) {
        if (field === "amount" || field === "payment_method") {
          setError(field as keyof RecordPaymentFormValues, { message });
        }
      }
      if (Object.keys(mapped).length === 0) {
        const message = errorMessage(error);
        setFormError(message);
        toast({ title: "Could not record payment", description: message, tone: "error" });
      }
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Record payment"
      description={`Outstanding balance: ${formatMoney(balance, currency)}`}
      dismissible={!isSubmitting}
    >
      {formError && (
        <div role="alert" className="mb-4 rounded-[var(--radius-control)] bg-[var(--error-soft)] px-3.5 py-3 text-[13px] font-medium text-[var(--error)]">
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div>
          <Label htmlFor="payment-amount" required>
            Amount
          </Label>
          <Input
            id="payment-amount"
            inputMode="decimal"
            placeholder="0.00"
            className="mt-1.5"
            error={
              errors.amount?.message ??
              (exceeds ? `Cannot exceed ${formatMoney(balance, currency)}` : null)
            }
            {...register("amount")}
          />
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              onClick={() => reset((current) => ({ ...current, amount: balance }))}
              className="text-[13px] font-semibold text-[var(--green)] hover:underline"
            >
              Pay full balance
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="payment-method" required>
              Method
            </Label>
            <Select
              id="payment-method"
              placeholder="Choose"
              className="mt-1.5"
              error={errors.payment_method?.message}
              {...register("payment_method")}
            >
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {paymentMethodLabel(method)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="payment-date">Date</Label>
            <Input
              id="payment-date"
              type="date"
              className="mt-1.5"
              {...register("payment_date")}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="payment-reference">Reference (optional)</Label>
          <Input
            id="payment-reference"
            placeholder="e.g. transfer receipt no."
            className="mt-1.5"
            {...register("payment_reference")}
          />
        </div>

        <div>
          <Label htmlFor="payment-notes">Notes (optional)</Label>
          <Textarea id="payment-notes" className="mt-1.5 min-h-[64px]" {...register("notes")} />
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting} disabled={exceeds}>
            Record payment
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
