"use client";

import type { ReactNode } from "react";
import { useUserRole } from "@/hooks/use-user-role";

/**
 * Renders children only if the current user is an admin.
 * Renders nothing for viewers, unauthenticated users, and the loading state.
 *
 * Use this around any mutating UI control (buttons, forms, dropdowns that
 * save on change) that should not appear for view-only users.
 *
 * Remember: this is UI-only. The middleware enforces server-side blocking
 * on catastrophic paths. For non-catastrophic mutations, hiding the button
 * is the only barrier — Option A by design.
 */
export function AdminOnly({
  children,
  fallback = null,
}: {
  children: ReactNode;
  /** Optional content shown to non-admins (e.g. a disabled placeholder). */
  fallback?: ReactNode;
}) {
  const role = useUserRole();
  if (role !== "admin") return <>{fallback}</>;
  return <>{children}</>;
}
