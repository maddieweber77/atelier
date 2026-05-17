import { describe, it, expect } from "vitest";
import { extractClientEmails } from "@/lib/invoice-parser";

// ─── sendTo Query Parameter Construction ────────────────

describe("QB invoice send path construction", () => {
  function buildSendPath(qbInvoiceId: string, customerEmail: string): string {
    return `/invoice/${qbInvoiceId}/send?sendTo=${encodeURIComponent(customerEmail)}`;
  }

  it("appends sendTo with encoded email", () => {
    const path = buildSendPath("123", "buyer@store.com");
    expect(path).toBe("/invoice/123/send?sendTo=buyer%40store.com");
  });

  it("encodes special characters in email", () => {
    const path = buildSendPath("456", "user+tag@example.com");
    expect(path).toContain("sendTo=user%2Btag%40example.com");
  });

  it("handles email with dots and hyphens", () => {
    const path = buildSendPath("789", "first.last-name@sub.domain.com");
    expect(path).toContain("sendTo=first.last-name%40sub.domain.com");
  });

  it("preserves invoice ID in path", () => {
    const path = buildSendPath("INV-999", "a@b.com");
    expect(path.startsWith("/invoice/INV-999/send")).toBe(true);
  });
});

// ─── Whitespace Handling ────────────────────────────────

describe("Email input trimming", () => {
  function prepareSendPayload(emailTo: string, emailCc: string): {
    customerEmail: string | undefined;
    cc: string | undefined;
  } {
    const trimmedTo = emailTo.trim();
    const trimmedCc = emailCc.trim();
    return {
      customerEmail: trimmedTo || undefined,
      cc: trimmedCc || undefined,
    };
  }

  it("trims leading/trailing whitespace from To", () => {
    const { customerEmail } = prepareSendPayload("  buyer@store.com  ", "");
    expect(customerEmail).toBe("buyer@store.com");
  });

  it("trims leading/trailing whitespace from CC", () => {
    const { cc } = prepareSendPayload("a@b.com", "  cc@store.com  ");
    expect(cc).toBe("cc@store.com");
  });

  it("returns undefined for whitespace-only To", () => {
    const { customerEmail } = prepareSendPayload("   ", "");
    expect(customerEmail).toBeUndefined();
  });

  it("returns undefined for whitespace-only CC", () => {
    const { cc } = prepareSendPayload("a@b.com", "   ");
    expect(cc).toBeUndefined();
  });

  it("returns undefined for empty To", () => {
    const { customerEmail } = prepareSendPayload("", "");
    expect(customerEmail).toBeUndefined();
  });

  it("handles mixed valid To and whitespace-only CC", () => {
    const result = prepareSendPayload("buyer@store.com", "  ");
    expect(result.customerEmail).toBe("buyer@store.com");
    expect(result.cc).toBeUndefined();
  });

  it("preserves comma-separated CC after trim", () => {
    const { cc } = prepareSendPayload("a@b.com", "  one@b.com, two@b.com  ");
    expect(cc).toBe("one@b.com, two@b.com");
  });
});

// ─── Send Request Validation ────────────────────────────
// Both qbInvoiceId and customerEmail are now required.

describe("QB invoice send validation", () => {
  function validateSendRequest(body: { qbInvoiceId?: string; customerEmail?: string }): string | null {
    if (!body.qbInvoiceId) return "qbInvoiceId is required";
    if (!body.customerEmail) return "customerEmail is required — QB needs a recipient to send to";
    return null;
  }

  it("passes with both qbInvoiceId and customerEmail", () => {
    expect(validateSendRequest({ qbInvoiceId: "123", customerEmail: "a@b.com" })).toBeNull();
  });

  it("fails when qbInvoiceId is missing", () => {
    expect(validateSendRequest({ customerEmail: "a@b.com" })).toBe("qbInvoiceId is required");
  });

  it("fails when qbInvoiceId is empty string", () => {
    expect(validateSendRequest({ qbInvoiceId: "", customerEmail: "a@b.com" })).toBe("qbInvoiceId is required");
  });

  it("fails when customerEmail is missing", () => {
    expect(validateSendRequest({ qbInvoiceId: "123" })).toBe("customerEmail is required — QB needs a recipient to send to");
  });

  it("fails when customerEmail is empty string", () => {
    expect(validateSendRequest({ qbInvoiceId: "123", customerEmail: "" })).toBe("customerEmail is required — QB needs a recipient to send to");
  });

  it("fails when both are missing", () => {
    expect(validateSendRequest({})).toBe("qbInvoiceId is required");
  });
});

// ─── QB Fault Detection ─────────────────────────────────
// QB can return HTTP 200 with a fault object in the JSON body.
// The send route must detect this and surface the error.

describe("QB fault response detection", () => {
  function checkQBResponse(result: Record<string, unknown>): { ok: boolean; error?: string } {
    if (result.fault || result.Fault) {
      const fault = (result.fault || result.Fault) as { error?: Array<{ message?: string }>; type?: string };
      const message = fault.error?.[0]?.message || fault.type || "QB returned an error";
      return { ok: false, error: `QuickBooks error: ${message}` };
    }
    return { ok: true };
  }

  it("detects lowercase fault with error message", () => {
    const result = checkQBResponse({
      fault: { type: "ValidationFault", error: [{ message: "Invoice has no email address" }] },
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Invoice has no email address");
  });

  it("detects uppercase Fault", () => {
    const result = checkQBResponse({
      Fault: { type: "AuthenticationFault", error: [{ message: "Token expired" }] },
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Token expired");
  });

  it("falls back to fault type when no error message", () => {
    const result = checkQBResponse({
      fault: { type: "SystemFault" },
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("SystemFault");
  });

  it("falls back to generic message when no type or error", () => {
    const result = checkQBResponse({ fault: {} });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("QB returned an error");
  });

  it("passes for valid Invoice response", () => {
    const result = checkQBResponse({
      Invoice: { Id: "123", DocNumber: "1042", TotalAmt: 3500 },
    });
    expect(result.ok).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("passes for empty but non-fault response", () => {
    const result = checkQBResponse({});
    expect(result.ok).toBe(true);
  });
});

// ─── Client Email Extraction ────────────────────────────
// Tests the extractClientEmails function from invoice-parser.ts.
// Filters out @atelier.example emails, first → To, second → CC.

describe("extractClientEmails", () => {
  it("extracts single client email as primary", () => {
    const result = extractClientEmails(["buyer@store.com"]);
    expect(result.primary).toBe("buyer@store.com");
    expect(result.cc).toBeNull();
  });

  it("extracts first as primary, second as cc", () => {
    const result = extractClientEmails(["buyer@store.com", "manager@store.com"]);
    expect(result.primary).toBe("buyer@store.com");
    expect(result.cc).toBe("manager@store.com");
  });

  it("filters out @atelier.example emails", () => {
    const result = extractClientEmails(["alice@atelier.example", "buyer@store.com"]);
    expect(result.primary).toBe("buyer@store.com");
    expect(result.cc).toBeNull();
  });

  it("filters out multiple SS emails, keeps client emails", () => {
    const result = extractClientEmails([
      "admin@atelier.example",
      "buyer@hotel.com",
      "alice@atelier.example",
      "manager@hotel.com",
    ]);
    expect(result.primary).toBe("buyer@hotel.com");
    expect(result.cc).toBe("manager@hotel.com");
  });

  it("returns nulls when all emails are SS", () => {
    const result = extractClientEmails(["admin@atelier.example", "alice@atelier.example"]);
    expect(result.primary).toBeNull();
    expect(result.cc).toBeNull();
  });

  it("returns nulls for null input", () => {
    const result = extractClientEmails(null);
    expect(result.primary).toBeNull();
    expect(result.cc).toBeNull();
  });

  it("returns nulls for empty array", () => {
    const result = extractClientEmails([]);
    expect(result.primary).toBeNull();
    expect(result.cc).toBeNull();
  });

  it("handles legacy single string format", () => {
    const result = extractClientEmails("buyer@store.com");
    expect(result.primary).toBe("buyer@store.com");
    expect(result.cc).toBeNull();
  });

  it("handles legacy single SS string — returns null", () => {
    const result = extractClientEmails("alice@atelier.example");
    expect(result.primary).toBeNull();
    expect(result.cc).toBeNull();
  });

  it("trims whitespace from emails", () => {
    const result = extractClientEmails(["  buyer@store.com  ", "  manager@store.com  "]);
    expect(result.primary).toBe("buyer@store.com");
    expect(result.cc).toBe("manager@store.com");
  });

  it("is case-insensitive for SS domain check", () => {
    const result = extractClientEmails(["Jordan@atelier.example", "buyer@store.com"]);
    expect(result.primary).toBe("buyer@store.com");
    expect(result.cc).toBeNull();
  });

  it("skips empty string emails", () => {
    const result = extractClientEmails(["", "buyer@store.com", ""]);
    expect(result.primary).toBe("buyer@store.com");
    expect(result.cc).toBeNull();
  });

  it("only returns first two client emails (ignores third+)", () => {
    const result = extractClientEmails(["a@one.com", "b@two.com", "c@three.com"]);
    expect(result.primary).toBe("a@one.com");
    expect(result.cc).toBe("b@two.com");
  });
});
