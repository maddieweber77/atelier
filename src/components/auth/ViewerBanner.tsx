"use client";

import { useUserRole } from "@/hooks/use-user-role";

/**
 * A subtle banner shown at the top of the dashboard for viewers, so they
 * always know their access is read-only. Renders nothing for admins or
 * during loading.
 *
 * Visual: soft navy background, white text, sits above main content but
 * below the sidebar. Not alarming — just informative.
 */
export function ViewerBanner() {
  const role = useUserRole();
  if (role !== "viewer") return null;

  return (
    <div
      className="bg-navy text-white text-xs font-medium px-4 py-1.5 text-center"
      role="status"
      aria-live="polite"
    >
      You have view-only access. Editing and destructive actions are disabled.
    </div>
  );
}
