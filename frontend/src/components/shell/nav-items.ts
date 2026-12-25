import {
  Home,
  ReceiptText,
  Users,
  Package,
  Truck,
  BarChart3,
  Settings,
  CircleHelp,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** Bottom-navigation destinations (PRD §3.1). */
export const PRIMARY_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/records", label: "Records", icon: ReceiptText },
  { href: "/customers", label: "Customers", icon: Users },
];

/** Prominent primary action in the bottom bar (PRD §3.1). */
export const ADD_SALE_HREF = "/sales/new";

/** "More" sheet + desktop sidebar destinations (PRD §3.1). */
export const SECONDARY_NAV: NavItem[] = [
  { href: "/payments", label: "Payments", icon: Wallet },
  { href: "/products", label: "Products", icon: Package },
  { href: "/deliveries", label: "Deliveries", icon: Truck },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help & support", icon: CircleHelp },
];

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Full desktop sidebar structure. */
export const SIDEBAR_GROUPS: NavGroup[] = [
  { label: "Overview", items: [PRIMARY_NAV[0], PRIMARY_NAV[1]] },
  { label: "People & stock", items: [PRIMARY_NAV[2], SECONDARY_NAV[1]] },
  { label: "Operations", items: [SECONDARY_NAV[2], SECONDARY_NAV[0]] },
  { label: "Insights", items: [SECONDARY_NAV[3]] },
  { label: "Business", items: [SECONDARY_NAV[4], SECONDARY_NAV[5]] },
];

/** Route → page title for the top bar. */
export function pageTitleFor(pathname: string): string {
  const map: Array<[string, string]> = [
    ["/dashboard", "Home"],
    ["/records", "Records"],
    ["/sales/new", "New sale"],
    ["/customers", "Customers"],
    ["/products", "Products"],
    ["/deliveries", "Deliveries"],
    ["/payments", "Payments & balances"],
    ["/reports", "Reports"],
    ["/settings", "Settings"],
    ["/install", "Install app"],
    ["/help", "Help & support"],
  ];
  for (const [prefix, title] of map) {
    if (pathname.startsWith(prefix)) return title;
  }
  if (pathname.startsWith("/records/")) return "Transaction";
  if (pathname.startsWith("/customers/")) return "Customer";
  if (pathname.startsWith("/products/")) return "Product";
  return "";
}
