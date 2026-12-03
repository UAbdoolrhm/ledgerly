"use client";

import * as React from "react";
import { Search, ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/cn";

export interface ComboboxOption {
  id: string;
  label: string;
  sublabel?: string;
}

export interface ComboboxProps {
  options: ComboboxOption[];
  /** Selected option id ("" = none). */
  value: string;
  onSelect: (option: ComboboxOption | null) => void;
  /** Live search text (controlled by parent when it fetches remotely). */
  onSearchChange?: (query: string) => void;
  placeholder?: string;
  emptyText?: string;
  loading?: boolean;
  disabled?: boolean;
  error?: string | null;
  id?: string;
  className?: string;
  "aria-label"?: string;
}

/**
 * Accessible combobox (input + filtered listbox) used for customer and
 * product picking. Supports free text via `allowCustom`.
 */
export function Combobox({
  options,
  value,
  onSelect,
  onSearchChange,
  placeholder = "Search…",
  emptyText = "No matches",
  loading = false,
  disabled,
  error,
  id,
  className,
  ...aria
}: ComboboxProps) {
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const listId = `${inputId}-list`;
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const selected = options.find((o) => o.id === value) ?? null;

  React.useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const handleSearch = (next: string) => {
    setQuery(next);
    setOpen(true);
    setActiveIndex(-1);
    onSearchChange?.(next);
  };

  const choose = (option: ComboboxOption | null) => {
    onSelect(option);
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) => Math.min(i + 1, options.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter" && open && activeIndex >= 0 && options[activeIndex]) {
      event.preventDefault();
      choose(options[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  const errorId = `${inputId}-error`;

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
          aria-hidden
        />
        <input
          ref={inputRef}
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          aria-label={aria["aria-label"]}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={open ? query : (selected?.label ?? query)}
          onChange={(e) => handleSearch(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={cn(
            "h-11 w-full rounded-[var(--radius-control)] border bg-[var(--surface)] pl-9 pr-9 text-[15px] text-[var(--text)]",
            "placeholder:text-[var(--text-muted)]",
            "focus:border-[var(--green)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]",
            error ? "border-[var(--error)]" : "border-[var(--border-strong)]",
            disabled && "cursor-not-allowed bg-[var(--muted)]",
          )}
        />
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
          aria-hidden
        />
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface)] py-1 shadow-[var(--shadow-pop)]"
        >
          {loading && <li className="px-3 py-2.5 text-sm text-[var(--text-secondary)]">Searching…</li>}
          {!loading && options.length === 0 && (
            <li className="px-3 py-2.5 text-sm text-[var(--text-secondary)]">{emptyText}</li>
          )}
          {!loading &&
            options.map((option, index) => (
              <li
                key={option.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option.id === value}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(option);
                }}
                className={cn(
                  "flex cursor-pointer items-center gap-2 px-3 py-2.5 text-[15px]",
                  index === activeIndex && "bg-[var(--muted)]",
                  option.id === value && "font-semibold text-[var(--green)]",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[var(--text)]">{option.label}</span>
                  {option.sublabel && (
                    <span className="block truncate text-[13px] text-[var(--text-secondary)]">
                      {option.sublabel}
                    </span>
                  )}
                </span>
                {option.id === value && <Check className="h-4 w-4 shrink-0" aria-hidden />}
              </li>
            ))}
        </ul>
      )}

      {error && (
        <p id={errorId} className="mt-1.5 text-[13px] font-medium text-[var(--error)]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
