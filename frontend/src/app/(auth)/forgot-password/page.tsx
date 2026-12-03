"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck, ArrowLeft } from "lucide-react";
import { authService } from "@/services/auth";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { forgotPasswordSchema, type ForgotPasswordFormValues } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPasswordPage() {
  const [sent, setSent] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setFormError(null);
    try {
      await authService.forgotPassword(values.email);
      setSent(true);
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      if (mapped.email) setError("email", { message: mapped.email });
      else setFormError(errorMessage(error));
    }
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-7">
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to sign in
      </Link>

      {sent ? (
        <div className="mt-5 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--success)]">
            <MailCheck className="h-6 w-6" aria-hidden />
          </span>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-[var(--text)]">
            Check your email
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            If an account exists for that address, we&apos;ve sent a link to reset your password.
          </p>
          <Button variant="outline" fullWidth className="mt-6" onClick={() => setSent(false)}>
            Send again
          </Button>
        </div>
      ) : (
        <>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-[var(--text)]">
            Reset your password
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Enter your email and we&apos;ll send you a reset link.
          </p>

          {formError && (
            <div
              role="alert"
              className="mt-4 rounded-[var(--radius-control)] bg-[var(--error-soft)] px-3.5 py-3 text-[13px] font-medium text-[var(--error)]"
            >
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-5 space-y-4">
            <div>
              <Label htmlFor="email" required>
                Email address
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@business.com"
                className="mt-1.5"
                error={errors.email?.message}
                {...register("email")}
              />
            </div>
            <Button type="submit" size="lg" fullWidth loading={isSubmitting}>
              Send reset link
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
