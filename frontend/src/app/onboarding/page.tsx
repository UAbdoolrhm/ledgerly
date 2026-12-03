"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, ArrowRight } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { businessService } from "@/services/businesses";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { brand } from "@/lib/brand";
import { BUSINESS_TYPES, CURRENCY_OPTIONS, TIMEZONE_OPTIONS } from "@/lib/units";
import { onboardingSchema, type OnboardingFormValues } from "@/lib/validation";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Wordmark } from "@/components/logo";

function detectTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) return tz;
  } catch {
    /* fall through */
  }
  return brand.defaultTimezone;
}

export default function OnboardingPage() {
  const { user, loading, business, setBusiness, signOut } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login?next=/onboarding");
    else if (business) router.replace("/dashboard");
  }, [loading, user, business, router]);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingFormValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      name: "",
      business_type: "",
      owner_display_name: user?.full_name ?? "",
      phone_number: user?.phone_number ?? "",
      email: user?.email ?? "",
      address: "",
      currency_code: brand.defaultCurrency,
      timezone: detectTimezone(),
    },
  });

  const onSubmit = async (values: OnboardingFormValues) => {
    setFormError(null);
    try {
      const created = await businessService.create(values);
      setBusiness(created);
      toast({ title: "Business created", description: `${created.name} is ready.`, tone: "success" });
      router.replace("/dashboard");
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      for (const [field, message] of Object.entries(mapped)) {
        if (field in values) setError(field as keyof OnboardingFormValues, { message });
      }
      if (Object.keys(mapped).length === 0) {
        const message = errorMessage(error);
        setFormError(message);
        toast({ title: "Could not create business", description: message, tone: "error" });
      }
    }
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)]">
        <span className="sr-only">Loading…</span>
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--green)]" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)]">
      <header className="px-6 pt-6 sm:px-8">
        <Wordmark size={32} />
      </header>

      <main className="mx-auto w-full max-w-xl px-6 py-8 sm:py-12">
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
          <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[var(--primary-soft)] text-[var(--green)]">
            <Building2 className="h-5 w-5" aria-hidden />
          </span>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-[var(--text)]">
            Set up your business
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Two required details, the rest can wait — you can edit everything later in Settings.
          </p>

          {formError && (
            <div
              role="alert"
              className="mt-4 rounded-[var(--radius-control)] bg-[var(--error-soft)] px-3.5 py-3 text-[13px] font-medium text-[var(--error)]"
            >
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
            <div>
              <Label htmlFor="name" required>
                Business name
              </Label>
              <Input
                id="name"
                placeholder="e.g. Amina Fabrics"
                autoComplete="organization"
                className="mt-1.5"
                error={errors.name?.message}
                {...register("name")}
              />
            </div>

            <div>
              <Label htmlFor="business_type" required>
                Business type
              </Label>
              <Select
                id="business_type"
                placeholder="Choose a type"
                className="mt-1.5"
                error={errors.business_type?.message}
                {...register("business_type")}
              >
                {BUSINESS_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="owner_display_name">Your display name</Label>
                <Input
                  id="owner_display_name"
                  placeholder="How your team sees you"
                  className="mt-1.5"
                  error={errors.owner_display_name?.message}
                  {...register("owner_display_name")}
                />
              </div>
              <div>
                <Label htmlFor="phone_number">Business phone</Label>
                <Input
                  id="phone_number"
                  type="tel"
                  inputMode="tel"
                  placeholder="0803 000 0000"
                  className="mt-1.5"
                  error={errors.phone_number?.message}
                  {...register("phone_number")}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="email">Business email</Label>
              <Input
                id="email"
                type="email"
                inputMode="email"
                placeholder="orders@business.com"
                className="mt-1.5"
                error={errors.email?.message}
                {...register("email")}
              />
            </div>

            <div>
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                placeholder="Shop address, city"
                className="mt-1.5"
                error={errors.address?.message}
                {...register("address")}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="currency_code">Currency</Label>
                <Select
                  id="currency_code"
                  className="mt-1.5"
                  error={errors.currency_code?.message}
                  {...register("currency_code")}
                >
                  {CURRENCY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="timezone">Time zone</Label>
                <Select
                  id="timezone"
                  className="mt-1.5"
                  error={errors.timezone?.message}
                  {...register("timezone")}
                >
                  {Array.from(new Set([...TIMEZONE_OPTIONS, detectTimezone()])).map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <p className="text-[13px] text-[var(--text-secondary)]">
              Only the business name and type are required now.
            </p>

            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={isSubmitting}
              icon={<ArrowRight className="h-4 w-4" />}
            >
              Create business &amp; open my logbook
            </Button>
          </form>

          <p className="mt-5 text-center text-[13px] text-[var(--text-secondary)]">
            Signed in as {user.email ?? user.full_name}.{" "}
            <button
              type="button"
              onClick={() => void signOut()}
              className="font-semibold text-[var(--green)] underline-offset-2 hover:underline"
            >
              Not you?
            </button>
          </p>
        </div>

        <p className="mt-6 text-center text-[13px] text-[var(--text-secondary)]">
          Need help?{" "}
          <Link href={brand.helpRoute} className="font-semibold text-[var(--green)] underline-offset-2 hover:underline">
            Visit help
          </Link>
        </p>
      </main>
    </div>
  );
}
