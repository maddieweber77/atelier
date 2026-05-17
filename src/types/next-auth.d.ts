/**
 * NextAuth type augmentation.
 *
 * Adds our custom `role` field to the session's user object so TypeScript
 * knows it exists. The actual value is set in the session callback in
 * src/lib/auth.ts via getUserRole().
 */
import type { UserRole } from "@/lib/admin-auth";

declare module "next-auth" {
  interface Session {
    user?: {
      name?: string | null;
      email?: string | null;
      image?: string | null;
      role?: UserRole | null;
    };
  }
}
