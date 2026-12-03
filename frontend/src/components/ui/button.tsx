import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "navy" | "link";
type Size = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** Decorative icon rendered before the label. */
  icon?: React.ReactNode;
  fullWidth?: boolean;
}

const variants: Record<Variant, string> = {
  primary:
    "bg-[var(--green)] text-white hover:brightness-108 active:brightness-95 disabled:bg-[var(--green)] disabled:opacity-50 shadow-[0_1px_2px_rgba(16,28,44,0.08)]",
  secondary:
    "bg-[var(--navy-soft)] text-white hover:opacity-90 disabled:opacity-50 dark:bg-[var(--muted-strong)] dark:text-[var(--text)]",
  outline:
    "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--muted)] disabled:opacity-50",
  ghost: "text-[var(--text-secondary)] hover:bg-[var(--muted)] hover:text-[var(--text)] disabled:opacity-50",
  danger:
    "bg-[var(--error)] text-white hover:brightness-108 disabled:opacity-50",
  navy: "bg-[var(--navy)] text-white hover:opacity-90 disabled:opacity-50",
  link: "text-[var(--green)] underline-offset-4 hover:underline p-0 h-auto min-h-0",
};

const sizes: Record<Size, string> = {
  sm: "h-10 px-3.5 text-sm gap-1.5",
  // 44px minimum touch target (PRD §4.5)
  md: "h-11 px-4 text-sm gap-2",
  lg: "h-12 px-5 text-base gap-2",
  icon: "h-11 w-11 p-0",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant = "primary", size = "md", loading = false, icon, fullWidth, children, disabled, ...props },
    ref,
  ) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center rounded-[var(--radius-control)] font-semibold",
        "disabled:cursor-not-allowed active:scale-[0.985]",
        variants[variant],
        sizes[size],
        fullWidth && "w-full",
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        icon
      )}
      {children}
    </button>
  ),
);
Button.displayName = "Button";
