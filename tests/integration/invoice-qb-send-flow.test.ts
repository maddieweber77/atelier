import { describe, it, expect } from "vitest";

// ─── QB Send Flow (simplified — no Gmail) ──────────────
// Tests the simplified send flow where we only send via QuickBooks,
// with editable To/CC fields but no email body editing.

describe("QB send flow payload construction", () => {
  function buildSendPayload(params: {
    qbInvoiceId: string;
    emailTo: string;
  }): { qbInvoiceId: string; customerEmail: string | undefined } {
    const trimmedTo = params.emailTo.trim();
    return {
      qbInvoiceId: params.qbInvoiceId,
      customerEmail: trimmedTo || undefined,
    };
  }

  it("builds payload with invoice ID and trimmed email", () => {
    const payload = buildSendPayload({ qbInvoiceId: "123", emailTo: "buyer@store.com" });
    expect(payload.qbInvoiceId).toBe("123");
    expect(payload.customerEmail).toBe("buyer@store.com");
  });

  it("trims whitespace from email", () => {
    const payload = buildSendPayload({ qbInvoiceId: "123", emailTo: "  buyer@store.com  " });
    expect(payload.customerEmail).toBe("buyer@store.com");
  });

  it("returns undefined customerEmail for empty string", () => {
    const payload = buildSendPayload({ qbInvoiceId: "123", emailTo: "" });
    expect(payload.customerEmail).toBeUndefined();
  });

  it("returns undefined customerEmail for whitespace-only", () => {
    const payload = buildSendPayload({ qbInvoiceId: "123", emailTo: "   " });
    expect(payload.customerEmail).toBeUndefined();
  });
});

// ─── Email auto-population from parsed data ────────────
// After invoice creation, To and CC should be pre-filled from
// the parsed customer email data.

describe("Email field auto-population", () => {
  function getEmailDefaults(parsed: {
    customerEmail: string | null;
    customerEmailCc: string | null;
  }): { to: string; cc: string } {
    return {
      to: parsed.customerEmail || "",
      cc: parsed.customerEmailCc || "",
    };
  }

  it("populates To from parsed customer email", () => {
    const { to } = getEmailDefaults({ customerEmail: "buyer@store.com", customerEmailCc: null });
    expect(to).toBe("buyer@store.com");
  });

  it("populates CC from parsed customer email CC", () => {
    const { cc } = getEmailDefaults({ customerEmail: "buyer@store.com", customerEmailCc: "manager@store.com" });
    expect(cc).toBe("manager@store.com");
  });

  it("defaults To to empty string when no email parsed", () => {
    const { to } = getEmailDefaults({ customerEmail: null, customerEmailCc: null });
    expect(to).toBe("");
  });

  it("defaults CC to empty string when no CC parsed", () => {
    const { cc } = getEmailDefaults({ customerEmail: "buyer@store.com", customerEmailCc: null });
    expect(cc).toBe("");
  });
});

// ─── Invoice Number + Send E2E ─────────────────────────
// Tests the full flow: find max from unsorted QB invoices,
// assign next number, then send via QB.

describe("Invoice numbering + send integration", () => {
  function findMaxAndGetNext(invoices: Array<{ DocNumber: string }>): string | undefined {
    let maxNum = 0;
    for (const inv of invoices) {
      const num = parseInt(inv.DocNumber, 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }
    return maxNum > 0 ? String(maxNum + 1) : undefined;
  }

  function simulateCreateAndSend(params: {
    existingInvoices: Array<{ DocNumber: string }>;
    customerEmail: string | null;
    qbInvoiceId: string;
  }) {
    const nextDocNumber = findMaxAndGetNext(params.existingInvoices);

    const createPayload = {
      ...(nextDocNumber ? { DocNumber: nextDocNumber } : {}),
      CustomerRef: { value: "84" },
    };

    const sendPayload = {
      qbInvoiceId: params.qbInvoiceId,
      customerEmail: params.customerEmail?.trim() || undefined,
    };

    return { createPayload, sendPayload, nextDocNumber };
  }

  it("finds max from unsorted list and assigns next number", () => {
    const { createPayload, sendPayload, nextDocNumber } = simulateCreateAndSend({
      existingInvoices: [
        { DocNumber: "5" },
        { DocNumber: "1042" },
        { DocNumber: "100" },
      ],
      customerEmail: "cara@brushcreekranch.com",
      qbInvoiceId: "inv-789",
    });
    expect(nextDocNumber).toBe("1043");
    expect(createPayload.DocNumber).toBe("1043");
    expect(sendPayload.customerEmail).toBe("cara@brushcreekranch.com");
  });

  it("omits DocNumber when no previous invoices exist", () => {
    const { createPayload } = simulateCreateAndSend({
      existingInvoices: [],
      customerEmail: "buyer@store.com",
      qbInvoiceId: "inv-001",
    });
    expect(createPayload).not.toHaveProperty("DocNumber");
  });

  it("handles send without email (skip scenario)", () => {
    const { sendPayload } = simulateCreateAndSend({
      existingInvoices: [{ DocNumber: "100" }],
      customerEmail: null,
      qbInvoiceId: "inv-200",
    });
    expect(sendPayload.customerEmail).toBeUndefined();
  });

  it("handles gaps in numbering correctly", () => {
    const { nextDocNumber } = simulateCreateAndSend({
      existingInvoices: [
        { DocNumber: "1" },
        { DocNumber: "5" },
        { DocNumber: "100" },
      ],
      customerEmail: "a@b.com",
      qbInvoiceId: "1",
    });
    // Should be 101, not 6 — we use max, not fill gaps
    expect(nextDocNumber).toBe("101");
  });

  it("ignores non-numeric doc numbers when finding max", () => {
    const { nextDocNumber } = simulateCreateAndSend({
      existingInvoices: [
        { DocNumber: "INV-DRAFT" },
        { DocNumber: "42" },
        { DocNumber: "NOT-A-NUM" },
      ],
      customerEmail: "a@b.com",
      qbInvoiceId: "1",
    });
    expect(nextDocNumber).toBe("43");
  });
});
