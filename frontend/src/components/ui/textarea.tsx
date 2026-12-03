import * as React from "react";
import { cn } from "@/lib/cn";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string | null;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, error, id, ...props }, ref) => {
    const autoId = React.useId();
    const inputId = id ?? autoId;
    const errorId = `${inputId}-error`;
    return (
      <textarea
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "min-h-[96px] w-full rounded-[var(--radius-control)] border bg-[var(--surface)] px-3.5 py-2.5 text-[15px] text-[var(--text)]",
          "placeholder:text-[var(--text-muted)]",
          "focus:border-[var(--green)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]",
          error ? "border-[var(--error)]" : "border-[var(--border-strong)]",
          className,
        )}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";
