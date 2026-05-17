"use client";

import { useSession } from "next-auth/react";
import type { UserRole } from "@/lib/admin-auth";

/**
 * Returns the current user's role from the NextAuth session.
 *
 *   - "admin"  → full access
 *   - "viewer" → view-only access
 *   - null     → unauthenticated, session loading, or no role attached
 *
 * Why null for the loading state: components that gate by role should
 * default to the most restrictive behavior while the session is in flight.
 * Showing admin UI for half a second before it disappears is worse than
 * showing viewer UI for half a second before it expands.
 */
export function useUserRole(): UserRole | null {
  const { data: session, status } = useSession();
  if (status !== "authenticated") return null;
  return session?.user?.role ?? null;
}

/**
 * Convenience boolean: is the current user an admin?
 * Equivalent to useUserRole() === "admin".
 */
export function useIsAdmin(): boolean {
  return useUserRole() === "admin";
}

/**
 * Convenience boolean: is the current user a viewer?
 */
export function useIsViewer(): boolean {
  return useUserRole() === "viewer";
}
