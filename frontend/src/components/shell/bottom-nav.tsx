"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, Menu } from "lucide-react";
import { cn } from "@/lib/cn";
import { ADD_SALE_HREF, PRIMARY_NAV } from "./nav-items";

/**
 * Mobile bottom navigation (PRD §3.1):
 * Home · Records · [Add Sale FAB] · Customers · More
 */
export function BottomNav({ onOpenMore, pendingBadge }: { onOpenMore: () => void; pendingBadge?: number }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const [home, records, customers] = PRIMARY_NAV;

  return (
    <nav
      aria-label="Primary"
      className="no-print safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur lg:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-stretch px-1">
        <NavItem href={home.href} label={home.label} icon={<home.icon className="h-5 w-5" />} active={isActive(home.href)} />

        <NavItem
          href={records.href}
          label={records.label}
          icon={<records.icon className="h-5 w-5" />}
          active={isActive(records.href)}
        />

        {/* Prominent center Add Sale action */}
        <div className="relative flex items-start justify-center">
          <Link
            href={ADD_SALE_HREF}
            aria-label="Add sale"
            className={cn(
              "-translate-y-4 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--green)] text-white shadow-[var(--shadow-fab)] transition active:scale-95",
              isActive(ADD_SALE_HREF) && "ring-4 ring-[var(--primary-soft)]",
            )}
          >
            <Plus className="h-7 w-7" aria-hidden strokeWidth={2.5} />
          </Link>
        </div>

        <NavItem
          href={customers.href}
          label={customers.label}
          icon={<customers.icon className="h-5 w-5" />}
          active={isActive(customers.href)}
        />

        <button
          type="button"
          onClick={onOpenMore}
          aria-label="More destinations"
          aria-haspopup="dialog"
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[var(--text-secondary)] active:text-[var(--text)]"
        >
          <span className="relative">
            <Menu className="h-5 w-5" aria-hidden />
            {(pendingBadge ?? 0) > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--warning)] px-1 text-[10px] font-bold text-white">
                {(pendingBadge ?? 0) > 99 ? "99+" : pendingBadge}
              </span>
            )}
          </span>
          More
        </button>
      </div>
    </nav>
  );
}

function NavItem({
  href,
  label,
  icon,
  active,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
        active ? "text-[var(--green)]" : "text-[var(--text-secondary)] hover:text-[var(--text)]",
      )}
    >
      <span aria-hidden>{icon}</span>
      {label}
    </Link>
  );
}
