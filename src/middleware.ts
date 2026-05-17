import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { auth } from "@/lib/auth";
import {
  isEmailAllowed,
  isPublicAdminPath,
  isViewerEmail,
  isViewerBlockedRequest,
} from "@/lib/admin-auth";

const MFG_COOKIE = "mfg-token";

/**
 * Quick JWT check for Edge Runtime (middleware runs at the edge).
 * Returns true if the mfg-token cookie contains a valid, non-expired JWT.
 */
async function isValidManufacturerToken(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(MFG_COOKIE)?.value;
  if (!token) return false;

  try {
    const secret = process.env.AUTH_SECRET;
    if (!secret) return false;
    await jwtVerify(token, new TextEncoder().encode(secret));
    return true;
  } catch {
    return false;
  }
}

/**
 * Middleware runs on every request matched by `config.matcher` below.
 *
 * Three independent zones:
 *   1. /manufacturer-portal/*       → mfg JWT cookie
 *   2. /api/manufacturer-portal/*   → mfg JWT cookie
 *   3. Everything else (admin)      → NextAuth session + email allowlist
 *
 * The admin gate is intentionally "deny by default": anything not explicitly
 * marked public via isPublicAdminPath() requires a signed-in, allowlisted user.
 */
export default auth(async (request) => {
  const { pathname } = request.nextUrl;

  // ─── Manufacturer Portal Protection ────────────────────
  if (pathname.startsWith("/manufacturer-portal")) {
    const isPublicPage =
      pathname === "/manufacturer-portal/login" ||
      pathname.startsWith("/manufacturer-portal/setup");

    if (!isPublicPage) {
      const valid = await isValidManufacturerToken(request);
      if (!valid) {
        const loginUrl = new URL("/manufacturer-portal/login", request.url);
        return NextResponse.redirect(loginUrl);
      }
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/manufacturer-portal")) {
    const isAuthRoute = pathname.startsWith("/api/manufacturer-portal/auth");

    if (!isAuthRoute) {
      const valid = await isValidManufacturerToken(request);
      if (!valid) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }
    return NextResponse.next();
  }

  // ─── Admin / Dashboard Protection ──────────────────────
  // Public paths (login page + NextAuth callbacks) pass through. Everything
  // else requires: (a) a valid NextAuth session and (b) an allowlisted email.
  if (isPublicAdminPath(pathname)) {
    return NextResponse.next();
  }

  const email = request.auth?.user?.email;
  const authorized = isEmailAllowed(email);

  if (!authorized) {
    // API routes should not redirect — they need a real status code so the
    // calling code can react (vs. silently following a redirect to HTML).
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  // ─── Viewer Write Protection ───────────────────────────
  // Authorized but view-only? Block writes to catastrophic paths even if the
  // UI somehow let them through. Reads pass; only mutations are filtered.
  // See isViewerBlockedRequest() in admin-auth.ts for the gated path list.
  if (isViewerEmail(email) && isViewerBlockedRequest(pathname, request.method)) {
    return NextResponse.json(
      { error: "Forbidden — view-only access" },
      { status: 403 },
    );
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
