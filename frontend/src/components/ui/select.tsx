import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: string | null;
  /** Rendered as a placeholder option when empty string value is used. */
  placeholder?: string;
}

/**
 * Accessible native select styled to match the design system.
 * Native semantics are kept (keyboard + screen-reader behaviour for free).
 */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, error, id, placeholder, children, ...props }, ref) => {
    const autoId = React.useId();
    const selectId = id ?? autoId;
    const errorId = `${selectId}-error`;
    return (
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "h-11 w-full appearance-none rounded-[var(--radius-control)] border bg-[var(--surface)] pl-3.5 pr-10 text-[15px] text-[var(--text)]",
            "focus:border-[var(--green)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]",
            "disabled:cursor-not-allowed disabled:bg-[var(--muted)]",
            error ? "border-[var(--error)]" : "border-[var(--border-strong)]",
            className,
          )}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
          aria-hidden
        />
        {error && (
          <p id={errorId} className="mt-1.5 text-[13px] font-medium text-[var(--error)]" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);
Select.displayName = "Select";
