import { describe, it, expect } from "vitest";
import { extractClientEmails } from "@/lib/invoice-parser";

// ─── End-to-End Multi-Recipient Flow ───────────────────
// Tests the full lifecycle: emails are parsed from text →
// combined into comma-separated string → set on BillEmail →
// passed to ?sendTo= on send.
//
// We use comma-separated BillEmail instead of BillEmailCc because
// QB's API does not reliably honor BillEmailCc when sending invoices.

describe("Multi-recipient flow: parse → combine → create → send", () => {
  function simulateFullFlow(rawEmails: string[]) {
    // Step 1: Parse emails (filter out @atelier.example)
    const { primary, cc } = extractClientEmails(rawEmails);

    // Step 2: Combine into comma-separated (what the UI does)
    const combinedEmails = [primary, cc].filter(Boolean).join(",");

    // Step 3: Build create payload (what page.tsx sends to /api/invoices/create)
    const createPayload = {
      customerEmail: primary,
      customerEmailCc: cc,
    };

    // Step 4: Build QB invoice email fields (what create/route.ts sets on the invoice)
    const combined = [createPayload.customerEmail, createPayload.customerEmailCc].filter(Boolean).join(",");
    const qbEmailFields = combined ? {
      BillEmail: { Address: combined },
      BillEmailBcc: { Address: "admin@atelier.example" },
    } : {};

    // Step 5: Clean emails for send (what page.tsx does before sending)
    const cleanedForSend = combinedEmails.split(",").map((e) => e.trim()).filter(Boolean).join(",");

    // Step 6: Build send payload
    const sendPayload = {
      qbInvoiceId: "test-123",
      customerEmail: cleanedForSend || undefined,
    };

    // Step 7: Build QB send path
    const sendPath = cleanedForSend
      ? `/invoice/test-123/send?sendTo=${encodeURIComponent(cleanedForSend)}`
      : null;

    return { primary, cc, combinedEmails, createPayload, qbEmailFields, sendPayload, sendPath };
  }

  it("two client emails → both in BillEmail and sendTo", () => {
    const flow = simulateFullFlow(["buyer@store.com", "manager@store.com"]);

    // Both emails combined
    expect(flow.combinedEmails).toBe("buyer@store.com,manager@store.com");

    // BillEmail on invoice has both
    expect(flow.qbEmailFields.BillEmail).toEqual({
      Address: "buyer@store.com,manager@store.com",
    });

    // No BillEmailCc (unreliable)
    expect(flow.qbEmailFields).not.toHaveProperty("BillEmailCc");

    // sendTo has both
    expect(flow.sendPayload.customerEmail).toBe("buyer@store.com,manager@store.com");
    expect(flow.sendPath).toContain("buyer%40store.com%2Cmanager%40store.com");
  });

  it("single client email → only one in BillEmail and sendTo", () => {
    const flow = simulateFullFlow(["buyer@store.com"]);

    expect(flow.combinedEmails).toBe("buyer@store.com");
    expect(flow.qbEmailFields.BillEmail).toEqual({ Address: "buyer@store.com" });
    expect(flow.sendPayload.customerEmail).toBe("buyer@store.com");
  });

  it("SS emails filtered, client emails combined", () => {
    const flow = simulateFullFlow([
      "admin@atelier.example",
      "buyer@hotel.com",
      "alice@atelier.example",
      "events@hotel.com",
    ]);

    expect(flow.combinedEmails).toBe("buyer@hotel.com,events@hotel.com");
    expect(flow.qbEmailFields.BillEmail).toEqual({
      Address: "buyer@hotel.com,events@hotel.com",
    });
  });

  it("no client emails → no email fields, no send", () => {
    const flow = simulateFullFlow(["admin@atelier.example"]);

    expect(flow.combinedEmails).toBe("");
    expect(flow.qbEmailFields).toEqual({});
    expect(flow.sendPayload.customerEmail).toBeUndefined();
    expect(flow.sendPath).toBeNull();
  });

  it("three emails → first two used, combined without CC field", () => {
    const flow = simulateFullFlow(["a@one.com", "b@two.com", "c@three.com"]);

    // extractClientEmails only returns first two
    expect(flow.primary).toBe("a@one.com");
    expect(flow.cc).toBe("b@two.com");
    expect(flow.combinedEmails).toBe("a@one.com,b@two.com");

    // Both in BillEmail, no BillEmailCc
    expect(flow.qbEmailFields.BillEmail).toEqual({ Address: "a@one.com,b@two.com" });
    expect(flow.qbEmailFields).not.toHaveProperty("BillEmailCc");
  });

  it("BillEmailBcc always set to admin@atelier.example when email exists", () => {
    const flow = simulateFullFlow(["buyer@store.com"]);
    expect(flow.qbEmailFields.BillEmailBcc).toEqual({
      Address: "admin@atelier.example",
    });
  });
});

// ─── User Edits Email Field ────────────────────────────
// The user can edit the combined email field before sending.

describe("User-edited email field at send time", () => {
  function cleanAndBuildSendPayload(userInput: string, qbInvoiceId: string) {
    const cleaned = userInput.split(",").map((e) => e.trim()).filter(Boolean).join(",");
    return {
      qbInvoiceId,
      customerEmail: cleaned || undefined,
    };
  }

  it("user adds a third email", () => {
    const payload = cleanAndBuildSendPayload(
      "buyer@store.com,manager@store.com,cfo@store.com",
      "inv-123"
    );
    expect(payload.customerEmail).toBe("buyer@store.com,manager@store.com,cfo@store.com");
  });

  it("user removes one email", () => {
    const payload = cleanAndBuildSendPayload("buyer@store.com", "inv-123");
    expect(payload.customerEmail).toBe("buyer@store.com");
  });

  it("user types spaces around commas — cleaned up", () => {
    const payload = cleanAndBuildSendPayload(
      "buyer@store.com , manager@store.com",
      "inv-123"
    );
    expect(payload.customerEmail).toBe("buyer@store.com,manager@store.com");
  });

  it("user clears the field entirely", () => {
    const payload = cleanAndBuildSendPayload("", "inv-123");
    expect(payload.customerEmail).toBeUndefined();
  });

  it("user enters only spaces and commas", () => {
    const payload = cleanAndBuildSendPayload(" , , ", "inv-123");
    expect(payload.customerEmail).toBeUndefined();
  });
});
