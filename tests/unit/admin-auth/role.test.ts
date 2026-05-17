import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  getViewerEmails,
  isViewerEmail,
  getUserRole,
  isMutationMethod,
  isViewerBlockedRequest,
} from "@/lib/admin-auth";

const ORIGINAL_ALLOWED = process.env.ALLOWED_EMAILS;
const ORIGINAL_VIEWERS = process.env.VIEWER_EMAILS;

beforeEach(() => {
  delete process.env.ALLOWED_EMAILS;
  delete process.env.VIEWER_EMAILS;
});

afterEach(() => {
  if (ORIGINAL_ALLOWED === undefined) delete process.env.ALLOWED_EMAILS;
  else process.env.ALLOWED_EMAILS = ORIGINAL_ALLOWED;
  if (ORIGINAL_VIEWERS === undefined) delete process.env.VIEWER_EMAILS;
  else process.env.VIEWER_EMAILS = ORIGINAL_VIEWERS;
});

describe("getViewerEmails", () => {
  it("returns an empty set when VIEWER_EMAILS is unset", () => {
    expect(getViewerEmails().size).toBe(0);
  });

  it("returns an empty set when VIEWER_EMAILS is empty string", () => {
    process.env.VIEWER_EMAILS = "";
    expect(getViewerEmails().size).toBe(0);
  });

  it("parses a single viewer email", () => {
    process.env.VIEWER_EMAILS = "bob@x.com";
    expect(getViewerEmails()).toEqual(new Set(["bob@x.com"]));
  });

  it("parses multiple comma-separated viewer emails", () => {
    process.env.VIEWER_EMAILS = "a@x.com,b@x.com,c@x.com";
    expect(getViewerEmails()).toEqual(
      new Set(["a@x.com", "b@x.com", "c@x.com"]),
    );
  });

  it("trims whitespace and lowercases", () => {
    process.env.VIEWER_EMAILS = "  Bob@X.com  ,  Eric@x.com  ";
    expect(getViewerEmails()).toEqual(new Set(["bob@x.com", "eric@x.com"]));
  });

  it("ignores empty entries from doubled or trailing commas", () => {
    process.env.VIEWER_EMAILS = ",a@x.com,,b@x.com,";
    expect(getViewerEmails()).toEqual(new Set(["a@x.com", "b@x.com"]));
  });
});

describe("isViewerEmail", () => {
  beforeEach(() => {
    process.env.VIEWER_EMAILS = "bob@x.com,eric@x.com";
  });

  it("returns true for an exact match", () => {
    expect(isViewerEmail("bob@x.com")).toBe(true);
  });

  it("returns true for a case-different match", () => {
    expect(isViewerEmail("BOB@X.COM")).toBe(true);
  });

  it("returns false for an email not on the viewer list", () => {
    expect(isViewerEmail("alice@x.com")).toBe(false);
  });

  it("returns false for null", () => {
    expect(isViewerEmail(null)).toBe(false);
  });

  it("returns false for undefined", () => {
    expect(isViewerEmail(undefined)).toBe(false);
  });

  it("returns false for empty string", () => {
    expect(isViewerEmail("")).toBe(false);
  });

  it("returns false when VIEWER_EMAILS is unset", () => {
    delete process.env.VIEWER_EMAILS;
    expect(isViewerEmail("bob@x.com")).toBe(false);
  });
});

describe("getUserRole", () => {
  it("returns null when neither env var is set", () => {
    expect(getUserRole("anyone@x.com")).toBeNull();
  });

  it("returns null when email is not on allowlist", () => {
    process.env.ALLOWED_EMAILS = "alice@x.com";
    process.env.VIEWER_EMAILS = "bob@x.com";
    expect(getUserRole("stranger@x.com")).toBeNull();
  });

  it("returns 'admin' for email on allowlist only", () => {
    process.env.ALLOWED_EMAILS = "alice@x.com,bob@x.com";
    process.env.VIEWER_EMAILS = "bob@x.com";
    expect(getUserRole("alice@x.com")).toBe("admin");
  });

  it("returns 'viewer' for email on both allowlist AND viewer list", () => {
    process.env.ALLOWED_EMAILS = "alice@x.com,bob@x.com";
    process.env.VIEWER_EMAILS = "bob@x.com";
    expect(getUserRole("bob@x.com")).toBe("viewer");
  });

  it("returns null for email on viewer list but NOT on allowlist (defense in depth)", () => {
    process.env.ALLOWED_EMAILS = "alice@x.com";
    process.env.VIEWER_EMAILS = "bob@x.com"; // not in ALLOWED_EMAILS
    expect(getUserRole("bob@x.com")).toBeNull();
  });

  it("returns null for null/undefined/empty email", () => {
    process.env.ALLOWED_EMAILS = "alice@x.com";
    expect(getUserRole(null)).toBeNull();
    expect(getUserRole(undefined)).toBeNull();
    expect(getUserRole("")).toBeNull();
  });

  it("is case-insensitive end to end", () => {
    process.env.ALLOWED_EMAILS = "Bob@X.com,Admin@X.com";
    process.env.VIEWER_EMAILS = "BOB@x.com";
    expect(getUserRole("bob@x.com")).toBe("viewer");
    expect(getUserRole("admin@x.com")).toBe("admin");
  });

  it("treats viewer as the more restrictive role when both apply", () => {
    // Defensive: if the admin accidentally lists herself as a viewer too,
    // she should get the SAFER (more restrictive) outcome, not admin.
    process.env.ALLOWED_EMAILS = "alice@x.com";
    process.env.VIEWER_EMAILS = "alice@x.com";
    expect(getUserRole("alice@x.com")).toBe("viewer");
  });
});

describe("isMutationMethod", () => {
  it("returns false for GET", () => {
    expect(isMutationMethod("GET")).toBe(false);
  });

  it("returns false for HEAD and OPTIONS", () => {
    expect(isMutationMethod("HEAD")).toBe(false);
    expect(isMutationMethod("OPTIONS")).toBe(false);
  });

  it("returns true for POST, PATCH, PUT, DELETE", () => {
    expect(isMutationMethod("POST")).toBe(true);
    expect(isMutationMethod("PATCH")).toBe(true);
    expect(isMutationMethod("PUT")).toBe(true);
    expect(isMutationMethod("DELETE")).toBe(true);
  });

  it("is case-insensitive", () => {
    expect(isMutationMethod("post")).toBe(true);
    expect(isMutationMethod("get")).toBe(false);
  });
});

describe("isViewerBlockedRequest", () => {
  // ─── Reads always pass ─────────────────────────────────
  it("allows GET on /api/invoices (read)", () => {
    expect(isViewerBlockedRequest("/api/invoices", "GET")).toBe(false);
  });

  it("allows GET on /api/settings (read)", () => {
    expect(isViewerBlockedRequest("/api/settings/general", "GET")).toBe(false);
  });

  it("allows GET on /api/orders (read)", () => {
    expect(isViewerBlockedRequest("/api/orders/abc-123", "GET")).toBe(false);
  });

  // ─── Catastrophic-path writes are blocked ──────────────
  it("blocks POST to /api/invoices", () => {
    expect(isViewerBlockedRequest("/api/invoices", "POST")).toBe(true);
  });

  it("blocks PATCH to /api/invoices/123", () => {
    expect(isViewerBlockedRequest("/api/invoices/123", "PATCH")).toBe(true);
  });

  it("blocks POST to /api/invoices/123/void", () => {
    expect(isViewerBlockedRequest("/api/invoices/123/void", "POST")).toBe(true);
  });

  it("blocks POST to /api/credit-notes", () => {
    expect(isViewerBlockedRequest("/api/credit-notes", "POST")).toBe(true);
  });

  it("blocks PATCH to /api/manufacturers/cost", () => {
    expect(
      isViewerBlockedRequest("/api/manufacturers/abc/cost", "PATCH"),
    ).toBe(true);
  });

  it("blocks PATCH to /api/products/abc", () => {
    expect(isViewerBlockedRequest("/api/products/abc", "PATCH")).toBe(true);
  });

  it("blocks any write to /api/settings/*", () => {
    expect(isViewerBlockedRequest("/api/settings/general", "POST")).toBe(true);
    expect(isViewerBlockedRequest("/api/settings/general", "PATCH")).toBe(true);
    expect(isViewerBlockedRequest("/api/settings/general", "PUT")).toBe(true);
  });

  it("blocks POST/PATCH/DELETE on /api/investor-loans (viewers read-only)", () => {
    expect(isViewerBlockedRequest("/api/investor-loans", "POST")).toBe(true);
    expect(isViewerBlockedRequest("/api/investor-loans/abc-123", "DELETE")).toBe(true);
    expect(isViewerBlockedRequest("/api/investor-loans/abc-123", "PATCH")).toBe(true);
  });

  it("allows GET on /api/investor-loans (viewers can see it)", () => {
    expect(isViewerBlockedRequest("/api/investor-loans", "GET")).toBe(false);
  });

  // ─── DELETE is always blocked on admin APIs ────────────
  it("blocks DELETE on /api/orders/abc", () => {
    expect(isViewerBlockedRequest("/api/orders/abc", "DELETE")).toBe(true);
  });

  it("blocks DELETE on /api/clients/abc", () => {
    expect(isViewerBlockedRequest("/api/clients/abc", "DELETE")).toBe(true);
  });

  it("blocks DELETE on /api/products/abc", () => {
    expect(isViewerBlockedRequest("/api/products/abc", "DELETE")).toBe(true);
  });

  it("blocks DELETE on /api/purchase-orders/abc", () => {
    expect(
      isViewerBlockedRequest("/api/purchase-orders/abc", "DELETE"),
    ).toBe(true);
  });

  // ─── Long-tail writes are NOT blocked server-side ──────
  it("allows PATCH on /api/orders/abc (UI-gated only)", () => {
    expect(isViewerBlockedRequest("/api/orders/abc", "PATCH")).toBe(false);
  });

  it("allows PATCH on /api/clients/abc (UI-gated only)", () => {
    expect(isViewerBlockedRequest("/api/clients/abc", "PATCH")).toBe(false);
  });

  it("allows POST on /api/orders (UI-gated only)", () => {
    expect(isViewerBlockedRequest("/api/orders", "POST")).toBe(false);
  });

  // ─── Auth and mfg portal are bypassed ──────────────────
  it("allows POST to /api/auth/callback/google (OAuth)", () => {
    expect(
      isViewerBlockedRequest("/api/auth/callback/google", "POST"),
    ).toBe(false);
  });

  it("allows DELETE on /api/manufacturer-portal/* (separate auth zone)", () => {
    expect(
      isViewerBlockedRequest("/api/manufacturer-portal/orders/123", "DELETE"),
    ).toBe(false);
  });

  it("allows POST on /api/manufacturer-portal/auth/login", () => {
    expect(
      isViewerBlockedRequest(
        "/api/manufacturer-portal/auth/login",
        "POST",
      ),
    ).toBe(false);
  });

  // ─── Edge cases ────────────────────────────────────────
  it("handles case-insensitive HTTP method", () => {
    expect(isViewerBlockedRequest("/api/invoices", "post")).toBe(true);
    expect(isViewerBlockedRequest("/api/invoices", "Delete")).toBe(true);
  });

  it("does NOT block writes outside /api/ (non-existent in this app, but be safe)", () => {
    expect(isViewerBlockedRequest("/orders", "POST")).toBe(false);
  });

  it("blocks deeply nested DELETEs", () => {
    expect(
      isViewerBlockedRequest(
        "/api/orders/abc/items/xyz/something",
        "DELETE",
      ),
    ).toBe(true);
  });

  it("blocks deeply nested invoice writes", () => {
    expect(
      isViewerBlockedRequest(
        "/api/invoices/abc/line-items/xyz",
        "PATCH",
      ),
    ).toBe(true);
  });
});
