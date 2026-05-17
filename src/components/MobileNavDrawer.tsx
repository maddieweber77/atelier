"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { NAV_ITEMS, filterNavItemsByRole } from "@/components/nav-config";
import { useUserRole } from "@/hooks/use-user-role";

/**
 * Mobile-only top bar + slide-in nav drawer.
 *
 *   - Hidden on md+ (the desktop sidebar handles those widths)
 *   - Top bar shows: logo + hamburger
 *   - Tapping hamburger opens a left-side drawer with the same nav items
 *     as the sidebar (role-filtered)
 *   - Tapping a nav item or the backdrop closes the drawer
 *   - Navigating away (route change) also closes the drawer
 *
 * Not rendered on the manufacturer portal — it has its own layout.
 */
export function MobileNavDrawer() {
  const pathname = usePathname();
  const role = useUserRole();
  const [open, setOpen] = useState(false);

  // Don't render on the manufacturer portal — they have their own header.
  const onMfgPortal = pathname.startsWith("/manufacturer-portal");

  // Close the drawer whenever the user navigates to a new page.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Prevent body scroll while drawer is open (otherwise long page scrolls
  // through behind the drawer, which feels broken on iOS).
  useEffect(() => {
    if (open) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [open]);

  if (onMfgPortal) return null;

  const items = filterNavItemsByRole(NAV_ITEMS, role);

  return (
    <>
      {/* Top bar — mobile only */}
      <div className="md:hidden flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 sticky top-0 z-30">
        <p className="text-xl font-serif text-navy">Atelier</p>
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setOpen(true)}
          className="p-2 -m-2 text-navy"
        >
          <Menu size={24} />
        </button>
      </div>

      {/* Backdrop + drawer — only mounted when open */}
      {open && (
        <div className="md:hidden fixed inset-0 z-40">
          {/* Backdrop: clicking closes the drawer */}
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/40"
          />

          {/* Drawer panel */}
          <nav
            className="absolute top-0 left-0 bottom-0 w-72 max-w-[85vw] bg-white shadow-xl flex flex-col"
            role="dialog"
            aria-label="Navigation"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200">
              <p className="text-2xl font-serif text-navy">Atelier</p>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="p-2 -m-2 text-navy"
              >
                <X size={22} />
              </button>
            </div>
            <div className="flex-1 py-2 overflow-y-auto">
              {items.map((item) => {
                const active = item.isActive(pathname);
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 px-6 py-3.5 text-sm font-medium transition-colors no-underline ${
                      active
                        ? "text-navy bg-lavender-50"
                        : "text-neutral-600 hover:bg-lavender-50/60"
                    }`}
                  >
                    <span className={active ? "text-navy" : "text-neutral-400"}>
                      {item.icon}
                    </span>
                    {item.label}
                  </a>
                );
              })}
            </div>
            <div className="p-4 border-t border-neutral-200 text-xs text-neutral-400 tracking-wide">
              Atelier
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
