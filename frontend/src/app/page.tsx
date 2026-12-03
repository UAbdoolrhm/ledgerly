import Link from "next/link";
import { ArrowRight, BookOpen, WifiOff, ShieldCheck } from "lucide-react";
import { brand } from "@/lib/brand";
import { Logo } from "@/components/logo";
import { CopyrightYear } from "@/components/copyright-year";

export const metadata = { title: brand.name };

const FEATURES = [
  {
    icon: BookOpen,
    title: "Record sales in seconds",
    body: "Items, payments and balances — no accounting jargon.",
  },
  {
    icon: ShieldCheck,
    title: "Every record stays safe",
    body: "Void with reasons, full history, nothing silently deleted.",
  },
  {
    icon: WifiOff,
    title: "Works offline",
    body: "Keep recording when the network drops; we sync it later.",
  },
];

export default async function WelcomePage() {
  // The auth layout already bounces signed-in users; server-side we can only
  // detect the session cookie absence cheaply — the client guard handles the rest.
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      {/* Brand panel */}
      <section className="relative flex flex-1 flex-col justify-between overflow-hidden bg-[#101C2C] px-6 py-8 text-white sm:px-10 lg:py-12">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-30"
          style={{ background: "radial-gradient(circle, #168568 0%, transparent 70%)" }}
          aria-hidden
        />
        <div className="relative flex items-center gap-2.5">
          <Logo size={36} />
          <span className="text-lg font-semibold tracking-tight">{brand.name}</span>
        </div>

        <div className="relative max-w-xl py-10 lg:py-0">
          <p className="text-[13px] font-semibold uppercase tracking-[0.18em] text-[#5FCBAA]">
            Digital business logbook
          </p>
          <h1 className="mt-4 text-[34px] font-semibold leading-[1.12] tracking-tight sm:text-[44px]">
            {brand.tagline}
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#AEBACB]">
            Replace the paper notebook. Record sales, track who owes you, manage deliveries
            and see how your business is doing — from any phone.
          </p>

          <ul className="mt-8 grid gap-4 sm:grid-cols-1">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-white/10 text-[#5FCBAA]">
                  <feature.icon className="h-4.5 w-4.5" aria-hidden />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-white">{feature.title}</span>
                  <span className="block text-[13px] text-[#AEBACB]">{feature.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[12px] text-[#7C8BA1]">
          <CopyrightYear />
        </p>
      </section>

      {/* Action panel */}
      <section className="flex flex-1 items-center justify-center bg-[var(--bg)] px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Get started</h2>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Create your account and set up your business in under a minute.
          </p>

          <div className="mt-7 flex flex-col gap-3">
            <Link
              href="/signup"
              className="inline-flex h-12 w-full items-center justify-between rounded-[var(--radius-control)] bg-[var(--green)] px-5 text-base font-semibold text-white shadow-[0_1px_2px_rgba(16,28,44,0.08)] transition hover:brightness-108 active:scale-[0.985]"
            >
              Create an account
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href="/login"
              className="inline-flex h-12 w-full items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--surface)] px-5 text-base font-semibold text-[var(--text)] transition hover:bg-[var(--muted)] active:scale-[0.985]"
            >
              Sign in
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          <p className="mt-8 text-center text-[13px] leading-relaxed text-[var(--text-secondary)]">
            By continuing you agree to our{" "}
            <Link href={brand.termsRoute} className="font-semibold text-[var(--green)] underline-offset-2 hover:underline">
              Terms
            </Link>{" "}
            and{" "}
            <Link href={brand.privacyRoute} className="font-semibold text-[var(--green)] underline-offset-2 hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
