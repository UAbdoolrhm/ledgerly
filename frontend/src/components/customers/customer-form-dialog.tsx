"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { customerService } from "@/services/customers";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { customerSchema, type CustomerFormValues } from "@/lib/validation";
import { useToast } from "@/components/ui/toast";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Add / edit customer (PRD §4.6 Screen 7). */
export function CustomerFormDialog({
  open,
  onClose,
  customerId,
  defaultValues,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** When set, the dialog edits this customer instead of creating one. */
  customerId?: string;
  defaultValues?: Partial<CustomerFormValues>;
  onSaved: (customer: { id: string }) => void;
}) {
  const { toast } = useToast();
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      full_name: defaultValues?.full_name ?? "",
      phone_number: defaultValues?.phone_number ?? "",
      email: defaultValues?.email ?? "",
      address: defaultValues?.address ?? "",
      notes: defaultValues?.notes ?? "",
    },
  });

  React.useEffect(() => {
    if (open) {
      setFormError(null);
      reset({
        full_name: defaultValues?.full_name ?? "",
        phone_number: defaultValues?.phone_number ?? "",
        email: defaultValues?.email ?? "",
        address: defaultValues?.address ?? "",
        notes: defaultValues?.notes ?? "",
      });
    }
  }, [open, defaultValues, reset]);

  const onSubmit = async (values: CustomerFormValues) => {
    setFormError(null);
    try {
      const payload = {
        full_name: values.full_name,
        phone_number: values.phone_number || null,
        email: values.email || null,
        address: values.address || null,
        notes: values.notes || null,
      };
      const saved = customerId
        ? await customerService.update(customerId, payload)
        : await customerService.create(payload);
      toast({ title: customerId ? "Customer updated" : "Customer added", tone: "success" });
      onSaved({ id: saved.id });
      onClose();
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      for (const [field, message] of Object.entries(mapped)) {
        if (field in values) setError(field as keyof CustomerFormValues, { message });
      }
      if (Object.keys(mapped).length === 0) {
        const message = errorMessage(error);
        setFormError(message);
        toast({ title: "Could not save customer", description: message, tone: "error" });
      }
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={customerId ? "Edit customer" : "Add customer"}
      description="Only the name is required — you can fill in the rest later."
      dismissible={!isSubmitting}
    >
      {formError && (
        <div role="alert" className="mb-4 rounded-[var(--radius-control)] bg-[var(--error-soft)] px-3.5 py-3 text-[13px] font-medium text-[var(--error)]">
          {formError}
        </div>
      )}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div>
          <Label htmlFor="customer-name" required>
            Full name
          </Label>
          <Input
            id="customer-name"
            placeholder="e.g. Chidi Oke"
            autoComplete="name"
            className="mt-1.5"
            error={errors.full_name?.message}
            {...register("full_name")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="customer-phone">Phone</Label>
            <Input
              id="customer-phone"
              type="tel"
              inputMode="tel"
              placeholder="0803 000 0000"
              className="mt-1.5"
              error={errors.phone_number?.message}
              {...register("phone_number")}
            />
          </div>
          <div>
            <Label htmlFor="customer-email">Email</Label>
            <Input
              id="customer-email"
              type="email"
              inputMode="email"
              placeholder="optional"
              className="mt-1.5"
              error={errors.email?.message}
              {...register("email")}
            />
          </div>
        </div>
        <div>
          <Label htmlFor="customer-address">Address</Label>
          <Input
            id="customer-address"
            placeholder="Delivery address or home address"
            className="mt-1.5"
            error={errors.address?.message}
            {...register("address")}
          />
        </div>
        <div>
          <Label htmlFor="customer-notes">Notes</Label>
          <Textarea
            id="customer-notes"
            placeholder="Preferences, credit terms, anything useful"
            className="mt-1.5 min-h-[72px]"
            {...register("notes")}
          />
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {customerId ? "Save changes" : "Add customer"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
