import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  side?: "bottom" | "right";
  className?: string;
  /** Hide the built-in close button (custom headers). */
  hideClose?: boolean;
}

/** Bottom sheet (mobile) / side sheet (desktop) used for "More", filters, pickers. */
export function Sheet({ open, onClose, title, children, side = "bottom", className, hideClose }: SheetProps) {
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-[var(--navy)]/50 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          "absolute outline-none",
          side === "bottom" &&
            "inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[20px] border-t border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-pop)] safe-bottom",
          side === "right" &&
            "inset-y-0 right-0 w-full max-w-sm overflow-y-auto border-l border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-pop)]",
          className,
        )}
      >
        {side === "bottom" && (
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-5 py-4">
            <div className="mx-auto h-1 w-10 rounded-full bg-[var(--border-strong)] absolute left-1/2 top-1.5 -translate-x-1/2" aria-hidden />
            <h2 className="mt-1 text-base font-semibold text-[var(--text)]">{title}</h2>
            {!hideClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="mt-1 flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--muted)]"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            )}
          </div>
        )}
        {side === "right" && !hideClose && (
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
            <h2 className="text-base font-semibold text-[var(--text)]">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--muted)]"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
        )}
        <div className={cn(side === "bottom" && "px-5 pt-4 pb-6", side === "right" && "p-5")}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
