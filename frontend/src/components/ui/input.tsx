import * as React from "react";
import { cn } from "@/lib/cn";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Renders an inline error and sets aria-invalid. */
  error?: string | null;
  /** Leading adornment (icon). */
  leading?: React.ReactNode;
  /** Trailing adornment (icon or unit). */
  trailing?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, leading, trailing, id, ...props }, ref) => {
    const autoId = React.useId();
    const inputId = id ?? autoId;
    const errorId = `${inputId}-error`;
    return (
      <div className="relative">
        {leading && (
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[var(--text-muted)]" aria-hidden>
            {leading}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : props["aria-describedby"]}
          className={cn(
            "h-11 w-full rounded-[var(--radius-control)] border bg-[var(--surface)] px-3.5 text-[15px] text-[var(--text)]",
            "placeholder:text-[var(--text-muted)]",
            "disabled:cursor-not-allowed disabled:bg-[var(--muted)] disabled:text-[var(--text-muted)]",
            "focus:border-[var(--green)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]",
            leading && "pl-10",
            trailing && "pr-11",
            error ? "border-[var(--error)]" : "border-[var(--border-strong)]",
            className,
          )}
          {...props}
        />
        {trailing && (
          <span className="absolute inset-y-0 right-0 flex items-center pr-3 text-[var(--text-muted)]" aria-hidden>
            {trailing}
          </span>
        )}
        {error && (
          <p id={errorId} className="mt-1.5 text-[13px] font-medium text-[var(--error)]" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);
Input.displayName = "Input";
