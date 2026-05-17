/**
 * Authorization helpers for the admin/dashboard side of the platform.
 *
 * Three-layer model:
 *   1. NextAuth session proves WHO you are.
 *   2. ALLOWED_EMAILS proves you're permitted on the platform at all.
 *   3. VIEWER_EMAILS marks a subset of allowed users as view-only.
 *
 * Roles:
 *   - "admin"  → full access (the default for any allowed email)
 *   - "viewer" → can sign in and read, but middleware blocks writes on
 *                catastrophic paths and the UI hides mutating controls
 *   - null     → not allowed on the platform; middleware denies login
 *
 * If an email appears in both ALLOWED_EMAILS and VIEWER_EMAILS, it's a viewer.
 * (Viewer is the more restrictive role; we apply the stricter setting.)
 */

export type UserRole = "admin" | "viewer";

/**
 * Paths that must remain reachable without a session, or the user can never
 * log in. Anything not listed here is gated.
 *
 *   /login                  — the sign-in page itself
 *   /api/auth/*             — NextAuth's OAuth callbacks & session endpoints
 *
 * Static assets and the manufacturer portal are handled elsewhere (matcher
 * + dedicated middleware branch), not here.
 */
export function isPublicAdminPath(pathname: string): boolean {
  if (pathname === "/login") return true;
  if (pathname.startsWith("/api/auth/")) return true;
  if (pathname === "/api/auth") return true;
  return false;
}

function parseEmailListEnv(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.length > 0),
  );
}

/**
 * Parses ALLOWED_EMAILS into a Set of lowercase emails.
 * Trims whitespace and drops empty entries so a trailing comma doesn't break it.
 */
export function getAllowedEmails(): Set<string> {
  return parseEmailListEnv(process.env.ALLOWED_EMAILS);
}

/**
 * Parses VIEWER_EMAILS into a Set of lowercase emails.
 * Same parsing rules as getAllowedEmails — case-insensitive, whitespace-tolerant.
 */
export function getViewerEmails(): Set<string> {
  return parseEmailListEnv(process.env.VIEWER_EMAILS);
}

/**
 * Returns true if the email is on the allowlist.
 * Case-insensitive. Null/undefined/empty always returns false (fail closed).
 */
export function isEmailAllowed(email: string | null | undefined): boolean {
  if (!email) return false;
  return getAllowedEmails().has(email.toLowerCase());
}

/**
 * Returns true if the email is on the viewer list (view-only access).
 * Case-insensitive. Null/undefined/empty always returns false.
 *
 * NOTE: This does NOT check if the user is also allowed. Use getUserRole()
 * to get the canonical role with all rules applied.
 */
export function isViewerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return getViewerEmails().has(email.toLowerCase());
}

/**
 * Returns the canonical role for a signed-in user:
 *   - "admin"  → on allowlist, not a viewer
 *   - "viewer" → on allowlist AND on viewer list
 *   - null     → not on allowlist (must be denied)
 *
 * Viewer takes precedence: if an email is in both lists, the user is a viewer.
 * This is intentional — the stricter role wins so we never accidentally
 * promote someone by adding them to the wrong list.
 */
export function getUserRole(email: string | null | undefined): UserRole | null {
  if (!isEmailAllowed(email)) return null;
  if (isViewerEmail(email)) return "viewer";
  return "admin";
}

/**
 * Path patterns that viewers are forbidden from mutating server-side.
 * Pure function — exported for testing.
 *
 * Rationale: these are the high-stakes endpoints (money, deletion, settings,
 * cost data). A viewer hitting any of these with POST/PATCH/PUT/DELETE
 * gets a 403, regardless of UI state.
 *
 * Long-tail mutations (e.g. editing a client's phone number) are NOT in
 * this list — they're UI-gated only (Option A). This is the "hybrid" model.
 */
const VIEWER_BLOCKED_WRITE_PREFIXES = [
  "/api/settings",        // any method — settings are admin-only end to end
  "/api/invoices",        // money mutations: void, send, mark-paid, create, edit
  "/api/credit-notes",    // refunds & money
  "/api/manufacturers",   // costs/pricing live here
  "/api/products",        // costs/pricing live here
  "/api/investor-loans",   // viewers can READ the ledger but only admin writes
] as const;

/**
 * HTTP methods that mutate data. GET/HEAD/OPTIONS are read-only and allowed
 * for viewers everywhere.
 */
const WRITE_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export function isMutationMethod(method: string): boolean {
  return WRITE_METHODS.has(method.toUpperCase());
}

/**
 * Returns true if a viewer should be blocked from this request.
 *
 *   - Any DELETE on /api/* (except /api/auth and /api/manufacturer-portal):
 *     deletes are always catastrophic; viewers can't perform any.
 *   - Any write method on the prefixed paths above.
 *
 * Read methods (GET/HEAD/OPTIONS) always pass — viewers can view anything.
 */
export function isViewerBlockedRequest(
  pathname: string,
  method: string,
): boolean {
  if (!isMutationMethod(method)) return false;

  // Don't gate auth callbacks (NextAuth signs the user in via POST) or the
  // manufacturer portal (separate auth zone, separate users).
  if (pathname.startsWith("/api/auth/")) return false;
  if (pathname.startsWith("/api/manufacturer-portal")) return false;

  // All admin-API DELETEs are catastrophic — block universally.
  if (method.toUpperCase() === "DELETE" && pathname.startsWith("/api/")) {
    return true;
  }

  // Other writes are only blocked on the protected prefixes.
  return VIEWER_BLOCKED_WRITE_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix),
  );
}
