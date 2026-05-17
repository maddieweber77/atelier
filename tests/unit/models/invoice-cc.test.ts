import { describe, it, expect } from "vitest";
import { extractClientEmails } from "@/lib/invoice-parser";

// ─── Comma-Separated Email Construction ────────────────
// QB's BillEmailCc is unreliable via API, so we combine all
// recipient emails into a single comma-separated BillEmail field.
// QB's ?sendTo= also supports comma-separated emails.

describe("Combining emails into comma-separated BillEmail", () => {
  function buildBillEmail(
    customerEmail: string | null,
    customerEmailCc: string | null
  ): string | null {
    const combined = [customerEmail, customerEmailCc].filter(Boolean).join(",");
    return combined || null;
  }

  it("combines primary and CC into comma-separated string", () => {
    expect(buildBillEmail("buyer@store.com", "manager@store.com"))
      .toBe("buyer@store.com,manager@store.com");
  });

  it("returns just primary when no CC", () => {
    expect(buildBillEmail("buyer@store.com", null)).toBe("buyer@store.com");
  });

  it("returns just CC when no primary (edge case)", () => {
    expect(buildBillEmail(null, "manager@store.com")).toBe("manager@store.com");
  });

  it("returns null when both are null", () => {
    expect(buildBillEmail(null, null)).toBeNull();
  });

  it("returns null when both are empty string", () => {
    expect(buildBillEmail("", "")).toBeNull();
  });

  it("does not add spaces around comma", () => {
    const result = buildBillEmail("a@b.com", "c@d.com");
    expect(result).not.toContain(", ");
    expect(result).not.toContain(" ,");
  });
});

// ─── QB Invoice Payload with Combined Email ────────────

describe("QB invoice creation payload with combined emails", () => {
  function buildEmailFields(params: {
    customerEmail: string | null;
    customerEmailCc: string | null;
  }) {
    const combined = [params.customerEmail, params.customerEmailCc].filter(Boolean).join(",");
    if (!combined) return {};
    return {
      BillEmail: { Address: combined },
      BillEmailBcc: { Address: "admin@atelier.example" },
    };
  }

  it("sets BillEmail to comma-separated when both provided", () => {
    const fields = buildEmailFields({
      customerEmail: "buyer@store.com",
      customerEmailCc: "manager@store.com",
    });
    expect(fields.BillEmail).toEqual({ Address: "buyer@store.com,manager@store.com" });
  });

  it("sets BillEmail to single email when no CC", () => {
    const fields = buildEmailFields({
      customerEmail: "buyer@store.com",
      customerEmailCc: null,
    });
    expect(fields.BillEmail).toEqual({ Address: "buyer@store.com" });
  });

  it("always includes BillEmailBcc when email is present", () => {
    const fields = buildEmailFields({
      customerEmail: "buyer@store.com",
      customerEmailCc: null,
    });
    expect(fields.BillEmailBcc).toEqual({ Address: "admin@atelier.example" });
  });

  it("returns empty object when no emails", () => {
    const fields = buildEmailFields({
      customerEmail: null,
      customerEmailCc: null,
    });
    expect(fields).toEqual({});
  });

  it("does NOT include BillEmailCc (unreliable in QB API)", () => {
    const fields = buildEmailFields({
      customerEmail: "buyer@store.com",
      customerEmailCc: "manager@store.com",
    });
    expect(fields).not.toHaveProperty("BillEmailCc");
  });
});

// ─── UI Email Field Construction ───────────────────────
// The frontend combines primary + CC into one comma-separated To field.

describe("UI email field auto-population", () => {
  function combineEmails(primary: string | null, cc: string | null): string {
    return [primary, cc].filter(Boolean).join(",");
  }

  it("combines primary and CC", () => {
    expect(combineEmails("buyer@store.com", "manager@store.com"))
      .toBe("buyer@store.com,manager@store.com");
  });

  it("returns just primary when no CC", () => {
    expect(combineEmails("buyer@store.com", null)).toBe("buyer@store.com");
  });

  it("returns empty string when neither exists", () => {
    expect(combineEmails(null, null)).toBe("");
  });
});

// ─── Email Cleaning for QB ?sendTo= ───────────────────
// Users might type spaces around commas. QB requires no spaces.

describe("Email cleaning for QB sendTo parameter", () => {
  function cleanEmails(input: string): string {
    return input.split(",").map((e) => e.trim()).filter(Boolean).join(",");
  }

  it("removes spaces around commas", () => {
    expect(cleanEmails("buyer@store.com , manager@store.com"))
      .toBe("buyer@store.com,manager@store.com");
  });

  it("removes leading/trailing spaces", () => {
    expect(cleanEmails("  buyer@store.com  ")).toBe("buyer@store.com");
  });

  it("handles multiple commas and spaces", () => {
    expect(cleanEmails("a@b.com ,  c@d.com  , e@f.com"))
      .toBe("a@b.com,c@d.com,e@f.com");
  });

  it("removes empty entries from double commas", () => {
    expect(cleanEmails("a@b.com,,c@d.com")).toBe("a@b.com,c@d.com");
  });

  it("returns empty string for empty input", () => {
    expect(cleanEmails("")).toBe("");
  });

  it("returns empty string for only commas and spaces", () => {
    expect(cleanEmails(" , , ")).toBe("");
  });

  it("handles single email with no commas", () => {
    expect(cleanEmails("buyer@store.com")).toBe("buyer@store.com");
  });
});

// ─── sendTo Path Construction ──────────────────────────

describe("QB send path with comma-separated emails", () => {
  function buildSendPath(qbInvoiceId: string, emails: string): string {
    return `/invoice/${qbInvoiceId}/send?sendTo=${encodeURIComponent(emails)}`;
  }

  it("encodes comma-separated emails", () => {
    const path = buildSendPath("123", "buyer@store.com,manager@store.com");
    expect(path).toBe("/invoice/123/send?sendTo=buyer%40store.com%2Cmanager%40store.com");
  });

  it("encodes single email", () => {
    const path = buildSendPath("123", "buyer@store.com");
    expect(path).toBe("/invoice/123/send?sendTo=buyer%40store.com");
  });

  it("preserves invoice ID", () => {
    const path = buildSendPath("INV-999", "a@b.com");
    expect(path.startsWith("/invoice/INV-999/send")).toBe(true);
  });
});

// ─── Full Parse → Create → Send Flow with Multiple Recipients ──

describe("Full flow: parse emails → combine → create → send", () => {
  it("two client emails both end up in sendTo", () => {
    // Step 1: Parse
    const { primary, cc } = extractClientEmails(["buyer@hotel.com", "manager@hotel.com"]);
    expect(primary).toBe("buyer@hotel.com");
    expect(cc).toBe("manager@hotel.com");

    // Step 2: Combine for UI
    const emailTo = [primary, cc].filter(Boolean).join(",");
    expect(emailTo).toBe("buyer@hotel.com,manager@hotel.com");

    // Step 3: Clean for QB
    const cleaned = emailTo.split(",").map((e) => e.trim()).filter(Boolean).join(",");
    expect(cleaned).toBe("buyer@hotel.com,manager@hotel.com");

    // Step 4: Build send path
    const sendPath = `/invoice/123/send?sendTo=${encodeURIComponent(cleaned)}`;
    expect(sendPath).toContain("buyer%40hotel.com%2Cmanager%40hotel.com");
  });

  it("SS emails are filtered before combining", () => {
    const { primary, cc } = extractClientEmails([
      "admin@atelier.example",
      "buyer@hotel.com",
      "alice@atelier.example",
      "manager@hotel.com",
    ]);
    const emailTo = [primary, cc].filter(Boolean).join(",");
    expect(emailTo).toBe("buyer@hotel.com,manager@hotel.com");
    expect(emailTo).not.toContain("sleepysaturday");
  });

  it("single client email works without trailing comma", () => {
    const { primary, cc } = extractClientEmails(["buyer@hotel.com"]);
    const emailTo = [primary, cc].filter(Boolean).join(",");
    expect(emailTo).toBe("buyer@hotel.com");
    expect(emailTo).not.toContain(",");
  });

  it("no client emails results in empty string", () => {
    const { primary, cc } = extractClientEmails(["admin@atelier.example"]);
    const emailTo = [primary, cc].filter(Boolean).join(",");
    expect(emailTo).toBe("");
  });
});
