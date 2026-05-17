"use client";

import type { ReactNode } from "react";
import { useUserRole } from "@/hooks/use-user-role";

/**
 * Wrap an entire page body for routes that only admins should see.
 *
 *   - admin   → renders children
 *   - viewer  → renders an access-denied view
 *   - loading → renders nothing (avoid flashing the form to viewers)
 *
 * Use this on /new, /create, and /edit routes where viewers shouldn't even
 * land. The middleware already blocks the underlying API writes; this is
 * the UI half of that guard.
 */
export function AdminOnlyPage({ children }: { children: ReactNode }) {
  const role = useUserRole();

  if (role === null) return null;

  if (role === "viewer") {
    return (
      <div className="max-w-2xl mx-auto py-20 text-center">
        <h1 className="text-2xl font-serif text-navy mb-3">View-only access</h1>
        <p className="text-sm text-neutral-500">
          This page is restricted to admins. You can still browse the rest of
          the platform.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
