"use client";

import type { ReactNode } from "react";
import { useUserRole } from "@/hooks/use-user-role";
import type { UserRole } from "@/lib/admin-auth";

/**
 * Renders children only if the current user's role is in `allow`.
 * More flexible than <AdminOnly> — useful for "admin OR viewer" cases
 * (e.g. content that should hide while loading but show to both roles).
 *
 * Examples:
 *   <RoleGate allow={["admin"]}>             — same as <AdminOnly>
 *   <RoleGate allow={["admin", "viewer"]}>   — show to any signed-in user
 *   <RoleGate allow={["viewer"]}>            — viewer-only message
 */
export function RoleGate({
  allow,
  children,
  fallback = null,
}: {
  allow: ReadonlyArray<UserRole>;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const role = useUserRole();
  if (!role || !allow.includes(role)) return <>{fallback}</>;
  return <>{children}</>;
}
