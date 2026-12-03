"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound } from "lucide-react";
import { authService } from "@/services/auth";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { resetPasswordSchema, type ResetPasswordFormValues } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ResetPasswordPage() {
  return (
    <React.Suspense fallback={null}>
      <ResetPasswordForm />
    </React.Suspense>
  );
}

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token") ?? "";
  const [formError, setFormError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirm: "" },
  });

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setFormError(null);
    try {
      await authService.resetPassword({ token, password: values.password });
      setDone(true);
      setTimeout(() => router.replace("/login"), 1800);
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      for (const [field, message] of Object.entries(mapped)) {
        if (field === "password" || field === "confirm") {
          setError(field as keyof ResetPasswordFormValues, { message });
        }
      }
      if (Object.keys(mapped).length === 0) setFormError(errorMessage(error));
    }
  };

  if (!token) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-[var(--shadow-card)]">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text)]">Invalid reset link</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          This link is incomplete or has expired. Request a new one.
        </p>
        <Link
          href="/forgot-password"
          className="mt-5 inline-flex h-11 items-center rounded-[var(--radius-control)] bg-[var(--green)] px-5 text-sm font-semibold text-white"
        >
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-7">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--text)]">Choose a new password</h1>
      <p className="mt-1 text-sm text-[var(--text-secondary)]">
        Your new password replaces the old one immediately.
      </p>

      {done ? (
        <div
          role="status"
          className="mt-5 rounded-[var(--radius-control)] bg-[var(--success-soft)] px-3.5 py-3 text-sm font-medium text-[var(--success)]"
        >
          Password updated. Redirecting you to sign in…
        </div>
      ) : (
        <>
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
              <Label htmlFor="password" required>
                New password
              </Label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                className="mt-1.5"
                error={errors.password?.message}
                {...register("password")}
              />
            </div>
            <div>
              <Label htmlFor="confirm" required>
                Confirm new password
              </Label>
              <Input
                id="confirm"
                type="password"
                autoComplete="new-password"
                placeholder="Repeat the password"
                className="mt-1.5"
                error={errors.confirm?.message}
                {...register("confirm")}
              />
            </div>
            <Button type="submit" size="lg" fullWidth loading={isSubmitting} icon={<KeyRound className="h-4 w-4" />}>
              Update password
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
