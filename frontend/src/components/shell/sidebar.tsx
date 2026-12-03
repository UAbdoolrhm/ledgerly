"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { brand } from "@/lib/brand";
import { Logo } from "@/components/logo";
import { SIDEBAR_GROUPS, ADD_SALE_HREF } from "./nav-items";

/**
 * Desktop navigation — collapsible left sidebar with the same
 * destinations as mobile (PRD §3.1).
 */
export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside
      className={cn(
        "no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] transition-[width] duration-200 lg:flex",
        collapsed ? "w-[76px]" : "w-[248px]",
      )}
    >
      <div className={cn("flex h-16 items-center gap-2.5 border-b border-[var(--border)]", collapsed ? "justify-center px-3" : "px-5")}>
        <Link href="/dashboard" aria-label={`${brand.name} home`} className="flex items-center gap-2.5">
          <Logo size={30} />
          {!collapsed && (
            <span className="text-[15px] font-semibold tracking-tight text-[var(--text)]">
              {brand.name}
            </span>
          )}
        </Link>
      </div>

      <div className={cn("py-4", collapsed ? "px-3" : "px-4")}>
        <Link
          href={ADD_SALE_HREF}
          aria-label="New sale"
          className={cn(
            "flex h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-[var(--green)] text-sm font-semibold text-white shadow-[0_1px_2px_rgba(16,28,44,0.08)] transition hover:brightness-108 active:scale-[0.985]",
            collapsed ? "px-0" : "w-full px-4",
          )}
        >
          <Plus className="h-4.5 w-4.5" aria-hidden strokeWidth={2.5} />
          {!collapsed && "New sale"}
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main">
        {SIDEBAR_GROUPS.map((group) => (
          <div key={group.label} className="mb-4">
            {!collapsed && (
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "flex h-11 items-center gap-3 rounded-[var(--radius-control)] text-sm font-medium transition-colors",
                        collapsed ? "justify-center px-0" : "px-3",
                        active
                          ? "bg-[var(--primary-soft)] text-[var(--green)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--muted)] hover:text-[var(--text)]",
                      )}
                    >
                      <item.icon className="h-4.5 w-4.5 shrink-0" aria-hidden />
                      {!collapsed && item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-[var(--border)] p-3">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--muted)] hover:text-[var(--text)]"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4.5 w-4.5" aria-hidden />
          ) : (
            <>
              <PanelLeftClose className="h-4.5 w-4.5" aria-hidden />
              Collapse
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
