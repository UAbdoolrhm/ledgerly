import * as React from "react";
import { cn } from "@/lib/cn";

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
}

export function Label({ className, children, required, ...props }: LabelProps) {
  return (
    <label
      className={cn("block text-[13px] font-semibold text-[var(--text)]", className)}
      {...props}
    >
      {children}
      {required && (
        <span className="ml-0.5 text-[var(--error)]" aria-hidden>
          *
        </span>
      )}
    </label>
  );
}

export function FieldHint({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("mt-1.5 text-[13px] text-[var(--text-secondary)]", className)}>{children}</p>;
}
