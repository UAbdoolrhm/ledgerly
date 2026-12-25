"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { UserPlus, Users, UserRound, WifiOff } from "lucide-react";
import { customerService } from "@/services/customers";
import { useAuth } from "@/hooks/use-auth";
import { useSync } from "@/hooks/use-sync";
import { makeScope } from "@/offline/types";
import { readCachedCustomers } from "@/offline/cache";
import type { CustomerSummary } from "@/types/api";
import { cn } from "@/lib/cn";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatPhone } from "@/lib/phone";

export type CustomerMode = "existing" | "walk_in" | "new";

export interface CustomerPickerProps {
  mode: CustomerMode;
  onModeChange: (mode: CustomerMode) => void;
  selectedId: string;
  onSelect: (id: string) => void;
  /** Bound to the form for quick-add fields. */
  newName: string;
  newPhone: string;
  onNewNameChange: (value: string) => void;
  onNewPhoneChange: (value: string) => void;
  nameError?: string | null;
  phoneError?: string | null;
  idError?: string | null;
}

const MODES: Array<{ value: CustomerMode; label: string; icon: React.ElementType }> = [
  { value: "existing", label: "Existing", icon: Users },
  { value: "walk_in", label: "Walk-in", icon: UserRound },
  { value: "new", label: "New", icon: UserPlus },
];

/**
 * Customer search-or-create for the New Sale screen (PRD §4.6 Screen 4).
 * Walk-in is always allowed; new customers need a connection (they're
 * created against the API before the sale is saved).
 */
export function CustomerPicker({
  mode,
  onModeChange,
  selectedId,
  onSelect,
  newName,
  newPhone,
  onNewNameChange,
  onNewPhoneChange,
  nameError,
  phoneError,
  idError,
}: CustomerPickerProps) {
  const { user, business } = useAuth();
  const { online } = useSync();
  const [search, setSearch] = React.useState("");

  const scope = makeScope(user?.id, business?.id);

  const remoteQuery = useQuery({
    queryKey: ["customers", "search", search],
    queryFn: async () => {
      const page = await customerService.list({ q: search || undefined, limit: 8 });
      return page.items;
    },
    enabled: mode === "existing" && online,
    staleTime: 15_000,
  });

  // Offline fallback: recently cached customers (PRD §8.2).
  const [cached, setCached] = React.useState<CustomerSummary[]>([]);
  React.useEffect(() => {
    if (mode === "existing" && !online) {
      void readCachedCustomers<CustomerSummary>(scope).then(setCached).catch(() => setCached([]));
    }
  }, [mode, online, scope]);

  const source = online ? (remoteQuery.data ?? []) : cached;
  const options: ComboboxOption[] = source.map((customer) => ({
    id: customer.id,
    label: customer.full_name,
    sublabel: customer.phone_number ? formatPhone(customer.phone_number) : undefined,
  }));

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-center justify-between gap-3">
        <Label>Customer</Label>
        <div className="inline-flex rounded-[var(--radius-control)] bg-[var(--muted)] p-1" role="group" aria-label="Customer type">
          {MODES.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onModeChange(option.value)}
              aria-pressed={mode === option.value}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold transition",
                mode === option.value
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-[0_1px_2px_rgba(16,28,44,0.08)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]",
              )}
            >
              <option.icon className="h-3.5 w-3.5" aria-hidden />
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3">
        {mode === "existing" && (
          <>
            <Combobox
              aria-label="Search customers by name or phone"
              placeholder={online ? "Search name or phone…" : "Search saved customers…"}
              options={options}
              value={selectedId}
              onSelect={(option) => onSelect(option?.id ?? "")}
              onSearchChange={setSearch}
              loading={remoteQuery.isFetching && online}
              emptyText={online ? "No customer found — choose New to add one" : "No saved customers on this device"}
              error={idError}
            />
            {!online && (
              <p className="mt-2 flex items-center gap-1.5 text-[13px] text-[var(--warning)]">
                <WifiOff className="h-3.5 w-3.5" aria-hidden />
                Offline — showing customers saved on this device.
              </p>
            )}
          </>
        )}

        {mode === "walk_in" && (
          <p className="rounded-[var(--radius-control)] bg-[var(--muted)] px-3.5 py-3 text-[13px] text-[var(--text-secondary)]">
            No customer details needed. The sale will be recorded as a walk-in transaction.
          </p>
        )}

        {mode === "new" && (
          <div className="space-y-3">
            <div>
              <Label htmlFor="new-customer-name" required>
                Customer name
              </Label>
              <Input
                id="new-customer-name"
                placeholder="e.g. Chidi Oke"
                autoComplete="off"
                className="mt-1.5"
                value={newName}
                onChange={(e) => onNewNameChange(e.target.value)}
                error={nameError}
              />
            </div>
            <div>
              <Label htmlFor="new-customer-phone">Phone (optional)</Label>
              <Input
                id="new-customer-phone"
                type="tel"
                inputMode="tel"
                placeholder="0803 000 0000"
                autoComplete="off"
                className="mt-1.5"
                value={newPhone}
                onChange={(e) => onNewPhoneChange(e.target.value)}
                error={phoneError}
              />
            </div>
            {!online && (
              <div className="flex items-start gap-2 rounded-[var(--radius-control)] bg-[var(--warning-soft)] px-3.5 py-3 text-[13px] font-medium text-[var(--warning)]">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                New customers need a connection. Record this as a walk-in and add them later, or reconnect.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function CustomerPickerSkeleton() {
  return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-[var(--muted-strong)]" />;
}

/** Helper so the form can block saving when a new customer can't be created. */
export function canCreateCustomerOnline(mode: CustomerMode, online: boolean): boolean {
  return mode !== "new" || online;
}
