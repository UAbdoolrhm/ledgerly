import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";

/**
 * Money display — tabular numerals, never tiny, never fabricated:
 * a null/undefined value renders an em dash, not a zero.
 */
export function Money({
  value,
  currency = "NGN",
  className,
  valueClassName,
  hideSymbol = false,
  fallback = "—",
}: {
  value: string | number | null | undefined;
  currency?: string;
  className?: string;
  valueClassName?: string;
  hideSymbol?: boolean;
  fallback?: string;
}) {
  if (value === null || value === undefined || value === "") {
    return <span className={cn("text-[var(--text-secondary)]", className)}>{fallback}</span>;
  }
  return (
    <span className={cn("amount", valueClassName, className)}>
      {formatMoney(value, currency, { hideSymbol })}
    </span>
  );
}
