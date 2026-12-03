import * as React from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "success" | "warning" | "error" | "info" | "navy" | "primary";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-[var(--muted)] text-[var(--text-secondary)] border-[var(--border)]",
  success: "bg-[var(--success-soft)] text-[var(--success)] border-transparent",
  warning: "bg-[var(--warning-soft)] text-[var(--warning)] border-transparent",
  error: "bg-[var(--error-soft)] text-[var(--error)] border-transparent",
  info: "bg-[var(--info-soft)] text-[var(--info)] border-transparent",
  navy: "bg-[var(--navy-soft)] text-white border-transparent dark:bg-[var(--muted-strong)] dark:text-[var(--text)]",
  primary: "bg-[var(--primary-soft)] text-[var(--green)] border-transparent",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  /** Small dot before the label (status badges). */
  dot?: boolean;
}

export function Badge({ className, tone = "neutral", dot, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px] font-semibold leading-5",
        tones[tone],
        className,
      )}
      {...props}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden />}
      {children}
    </span>
  );
}

/** Map payment/delivery statuses to badge tones (PRD §4.6). */
export function paymentTone(status: string | null | undefined): BadgeTone {
  switch (status) {
    case "paid":
      return "success";
    case "partial":
    case "partially_paid":
      return "warning";
    case "refunded":
      return "info";
    case "voided":
      return "error";
    default:
      return "neutral";
  }
}

export function deliveryTone(status: string | null | undefined): BadgeTone {
  switch (status) {
    case "delivered":
      return "success";
    case "pending":
    case "preparing":
      return "warning";
    case "dispatched":
      return "info";
    case "failed":
    case "cancelled":
      return "error";
    default:
      return "neutral";
  }
}
