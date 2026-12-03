"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { salesService } from "@/services/sales";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { voidSaleSchema, type VoidSaleFormValues } from "@/lib/validation";
import { useToast } from "@/components/ui/toast";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/**
 * Void a sale with a reason (PRD §5.4 — never hard-delete financial
 * records; the server records an audit event).
 */
export function VoidSaleDialog({
  open,
  onClose,
  saleId,
  onVoided,
}: {
  open: boolean;
  onClose: () => void;
  saleId: string;
  onVoided: () => void;
}) {
  const { toast } = useToast();
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<VoidSaleFormValues>({
    resolver: zodResolver(voidSaleSchema),
    defaultValues: { reason: "" },
  });

  React.useEffect(() => {
    if (open) {
      reset({ reason: "" });
      setFormError(null);
    }
  }, [open, reset]);

  const onSubmit = async (values: VoidSaleFormValues) => {
    setFormError(null);
    try {
      await salesService.void(saleId, values.reason);
      toast({ title: "Transaction voided", description: "The record was kept with your reason.", tone: "success" });
      onVoided();
      onClose();
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      for (const [field, message] of Object.entries(mapped)) {
        if (field === "reason") setError("reason", { message });
      }
      if (Object.keys(mapped).length === 0) {
        const message = errorMessage(error);
        setFormError(message);
        toast({ title: "Could not void the transaction", description: message, tone: "error" });
      }
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Void this transaction?"
      description="The record is kept for your history — it won't be deleted. A reason is required."
      dismissible={!isSubmitting}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Keep it
          </Button>
          <Button variant="danger" loading={isSubmitting} onClick={handleSubmit(onSubmit)}>
            Void transaction
          </Button>
        </>
      }
    >
      {formError && (
        <div role="alert" className="mb-4 rounded-[var(--radius-control)] bg-[var(--error-soft)] px-3.5 py-3 text-[13px] font-medium text-[var(--error)]">
          {formError}
        </div>
      )}
      <div>
        <Label htmlFor="void-reason" required>
          Why are you voiding this transaction?
        </Label>
        <Textarea
          id="void-reason"
          placeholder="e.g. wrong quantity entered"
          className="mt-1.5 min-h-[80px]"
          error={errors.reason?.message}
          {...register("reason")}
        />
      </div>
    </Dialog>
  );
}
