"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { loginSchema, type LoginFormValues } from "@/lib/validation";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  return (
    <React.Suspense fallback={null}>
      <LoginForm />
    </React.Suspense>
  );
}

function LoginForm() {
  const { signIn, business } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const expired = searchParams.get("expired") === "1";
  const next = searchParams.get("next");

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setFormError(null);
    try {
      await signIn(values);
      const destination = next ?? (business ? "/dashboard" : "/onboarding");
      router.replace(destination);
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      for (const [field, message] of Object.entries(mapped)) {
        if (field === "email" || field === "password") {
          setError(field as keyof LoginFormValues, { message });
        }
      }
      const message = errorMessage(error);
      if (Object.keys(mapped).length === 0) {
        setFormError(message);
        toast({ title: "Sign in failed", description: message, tone: "error" });
      }
    }
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-7">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--text)]">Welcome back</h1>
      <p className="mt-1 text-sm text-[var(--text-secondary)]">
        Sign in to continue to your logbook.
      </p>

      {expired && (
        <div
          role="status"
          className="mt-4 rounded-[var(--radius-control)] border border-transparent bg-[var(--warning-soft)] px-3.5 py-3 text-[13px] font-medium text-[var(--warning)]"
        >
          Your session expired. Please sign in again.
        </div>
      )}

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

        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="password" required>
              Password
            </Label>
            <Link
              href="/forgot-password"
              className="text-[13px] font-semibold text-[var(--green)] underline-offset-2 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="••••••••"
            className="mt-1.5"
            error={errors.password?.message}
            trailing={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--muted)]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            {...register("password")}
          />
        </div>

        <Button type="submit" size="lg" fullWidth loading={isSubmitting} icon={<LogIn className="h-4 w-4" />}>
          Sign in
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-[var(--text-secondary)]">
        New to Ledgerly?{" "}
        <Link href="/signup" className="font-semibold text-[var(--green)] underline-offset-2 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
