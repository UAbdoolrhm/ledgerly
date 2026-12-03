"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { UserPlus } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { registerSchema, type RegisterFormValues } from "@/lib/validation";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SignupPage() {
  return (
    <React.Suspense fallback={null}>
      <SignupForm />
    </React.Suspense>
  );
}

function SignupForm() {
  const { signUp } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: "", email: "", password: "", phone_number: "" },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setFormError(null);
    try {
      await signUp({
        full_name: values.full_name,
        email: values.email,
        password: values.password,
        phone_number: values.phone_number || undefined,
      });
      router.replace("/onboarding");
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      for (const [field, message] of Object.entries(mapped)) {
        if (field in values) {
          setError(field as keyof RegisterFormValues, { message });
        }
      }
      if (Object.keys(mapped).length === 0) {
        const message = errorMessage(error);
        setFormError(message);
        toast({ title: "Could not create account", description: message, tone: "error" });
      }
    }
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-7">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--text)]">Create your account</h1>
      <p className="mt-1 text-sm text-[var(--text-secondary)]">
        Only the basics — you&apos;ll set up your business next.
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
          <Label htmlFor="full_name" required>
            Your name
          </Label>
          <Input
            id="full_name"
            autoComplete="name"
            placeholder="e.g. Amina Bello"
            className="mt-1.5"
            error={errors.full_name?.message}
            {...register("full_name")}
          />
        </div>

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
          <Label htmlFor="phone_number">Phone number (optional)</Label>
          <Input
            id="phone_number"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="0803 000 0000"
            className="mt-1.5"
            error={errors.phone_number?.message}
            {...register("phone_number")}
          />
        </div>

        <div>
          <Label htmlFor="password" required>
            Password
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
          <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
            Use at least 8 characters with a letter and a number.
          </p>
        </div>

        <Button type="submit" size="lg" fullWidth loading={isSubmitting} icon={<UserPlus className="h-4 w-4" />}>
          Create account
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-[var(--text-secondary)]">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-[var(--green)] underline-offset-2 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
