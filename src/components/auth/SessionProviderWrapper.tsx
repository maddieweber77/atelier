"use client";

import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";

/**
 * Wraps the app tree so client components can call useSession().
 *
 * NextAuth requires a SessionProvider at the root for useSession() to work
 * in client components. The root layout is a server component, so we put
 * this thin client-component wrapper between layout and children.
 */
export function SessionProviderWrapper({ children }: { children: ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}
