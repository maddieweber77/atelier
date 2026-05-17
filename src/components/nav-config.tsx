"use client";

import {
  LayoutDashboard,
  ShoppingBag,
  Users,
  Package,
  Factory,
  Settings,
  FileText,
  CalendarDays,
  RefreshCw,
  Receipt,
  BarChart3,
} from "lucide-react";
import type { ReactNode } from "react";

export type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  /** "admin" → only shown to admins. Others are shown to everyone signed in. */
  visibility?: "admin";
  /** Predicate: is this nav item the "active" one for the given pathname? */
  isActive: (pathname: string) => boolean;
};

/**
 * Single source of truth for the sidebar/drawer nav.
 *
 * Used by:
 *   - <Sidebar> on desktop (md+ widths)
 *   - <MobileNavDrawer> on mobile (below md)
 *
 * Add a nav item once here and both surfaces pick it up.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    icon: <LayoutDashboard size={18} />,
    isActive: (p) => p === "/",
  },
  {
    href: "/orders",
    label: "Deals",
    icon: <ShoppingBag size={18} />,
    isActive: (p) => p.startsWith("/orders"),
  },
  {
    href: "/analytics",
    label: "Analytics",
    icon: <BarChart3 size={18} />,
    isActive: (p) => p.startsWith("/analytics"),
  },
  {
    href: "/reorder-followups",
    label: "Reorder Follow-Ups",
    icon: <RefreshCw size={18} />,
    isActive: (p) => p.startsWith("/reorder-followups"),
  },
  {
    href: "/clients",
    label: "Clients",
    icon: <Users size={18} />,
    isActive: (p) => p.startsWith("/clients"),
  },
  {
    href: "/products",
    label: "Products",
    icon: <Package size={18} />,
    isActive: (p) => p.startsWith("/products"),
  },
  {
    href: "/manufacturers",
    label: "Manufacturers",
    icon: <Factory size={18} />,
    isActive: (p) => p.startsWith("/manufacturers"),
  },
  {
    href: "/invoices/create",
    label: "Create Invoice",
    icon: <FileText size={18} />,
    visibility: "admin",
    isActive: (p) => p.startsWith("/invoices"),
  },
  {
    href: "/content-calendar",
    label: "Calendar",
    icon: <CalendarDays size={18} />,
    isActive: (p) => p.startsWith("/content-calendar"),
  },
  {
    href: "/investor-loans",
    label: "Investor Loans",
    icon: <Receipt size={18} />,
    isActive: (p) => p.startsWith("/investor-loans"),
  },
  {
    href: "/settings",
    label: "Settings",
    icon: <Settings size={18} />,
    visibility: "admin",
    isActive: (p) => p.startsWith("/settings"),
  },
];

/**
 * Filter nav items by user role. Pure function, easy to test.
 *
 *   admin   → sees all items
 *   viewer  → sees everything EXCEPT items marked visibility:"admin"
 *   null    → sees nothing (caller usually won't render at all)
 */
export function filterNavItemsByRole(
  items: NavItem[],
  role: "admin" | "viewer" | null,
): NavItem[] {
  if (role === null) return [];
  if (role === "admin") return items;
  return items.filter((item) => item.visibility !== "admin");
}
