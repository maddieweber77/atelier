"use client";

import { usePathname } from "next/navigation";
import { AdminOnly } from "@/components/auth/AdminOnly";
import { NAV_ITEMS, type NavItem } from "@/components/nav-config";

export function Sidebar() {
  const pathname = usePathname();

  // Hide sidebar on manufacturer portal pages — they have their own layout
  if (pathname.startsWith("/manufacturer-portal")) return null;

  return (
    // hidden on mobile, flex on md+ — the MobileNavDrawer covers mobile
    <nav className="hidden md:flex w-60 border-r border-neutral-200 bg-white flex-col shrink-0">
      <div className="px-6 py-8 border-b border-neutral-200">
        <p className="text-3xl font-serif text-navy">Atelier</p>
        <p className="text-[10px] uppercase tracking-widest text-neutral-400 mt-1">Custom-Goods Operations</p>
      </div>
      <div className="flex-1 py-4">
        {NAV_ITEMS.map((item) => {
          const node = (
            <NavLink key={item.href} item={item} pathname={pathname} />
          );
          return item.visibility === "admin" ? (
            <AdminOnly key={item.href}>{node}</AdminOnly>
          ) : (
            node
          );
        })}
      </div>
      <div className="p-4 border-t border-neutral-200 text-xs text-neutral-400 tracking-wide">
        Atelier
      </div>
    </nav>
  );
}

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = item.isActive(pathname);
  return (
    <a
      href={item.href}
      className={`flex items-center gap-3 px-6 py-2.5 text-sm font-medium transition-colors no-underline ${
        active
          ? "text-navy bg-lavender-50"
          : "text-neutral-500 hover:text-navy hover:bg-lavender-50"
      }`}
    >
      <span className={active ? "text-navy" : "text-neutral-400"}>
        {item.icon}
      </span>
      {item.label}
    </a>
  );
}
