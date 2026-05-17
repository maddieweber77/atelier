import { describe, it, expect } from "vitest";
import { generateInvoiceEmail } from "@/lib/invoice-email-template";

// ─── RFC 2822 Email Construction ────────────────────────
// Tests the email header/body construction logic used in /api/invoices/send-email.
// This mirrors the exact logic in the route to ensure CC, To, and Subject
// are formatted correctly before being base64-encoded and sent to Gmail.

function buildEmailRaw(params: {
  to: string;
  cc?: string;
  subject: string;
  htmlBody: string;
}): string {
  return [
    `To: ${params.to}`,
    ...(params.cc ? [`Cc: ${params.cc}`] : []),
    `Subject: ${params.subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/html; charset=utf-8`,
    "",
    params.htmlBody,
  ].join("\r\n");
}

describe("Email RFC 2822 construction", () => {
  const baseHtml = "<html><body>Hello</body></html>";

  describe("To header", () => {
    it("includes To header with recipient email", () => {
      const raw = buildEmailRaw({ to: "buyer@store.com", subject: "Test", htmlBody: baseHtml });
      expect(raw).toContain("To: buyer@store.com");
    });

    it("places To header as the first line", () => {
      const raw = buildEmailRaw({ to: "buyer@store.com", subject: "Test", htmlBody: baseHtml });
      expect(raw.split("\r\n")[0]).toBe("To: buyer@store.com");
    });
  });

  describe("CC header", () => {
    it("includes Cc header when cc is provided", () => {
      const raw = buildEmailRaw({ to: "a@b.com", cc: "cc@b.com", subject: "Test", htmlBody: baseHtml });
      expect(raw).toContain("Cc: cc@b.com");
    });

    it("supports multiple comma-separated CC addresses", () => {
      const raw = buildEmailRaw({ to: "a@b.com", cc: "one@b.com, two@b.com, three@b.com", subject: "Test", htmlBody: baseHtml });
      expect(raw).toContain("Cc: one@b.com, two@b.com, three@b.com");
    });

    it("omits Cc header when cc is undefined", () => {
      const raw = buildEmailRaw({ to: "a@b.com", subject: "Test", htmlBody: baseHtml });
      expect(raw).not.toContain("Cc:");
    });

    it("omits Cc header when cc is empty string", () => {
      const raw = buildEmailRaw({ to: "a@b.com", cc: "", subject: "Test", htmlBody: baseHtml });
      expect(raw).not.toContain("Cc:");
    });

    it("places Cc header between To and Subject", () => {
      const raw = buildEmailRaw({ to: "a@b.com", cc: "cc@b.com", subject: "Test", htmlBody: baseHtml });
      const lines = raw.split("\r\n");
      const toIdx = lines.findIndex((l) => l.startsWith("To:"));
      const ccIdx = lines.findIndex((l) => l.startsWith("Cc:"));
      const subIdx = lines.findIndex((l) => l.startsWith("Subject:"));
      expect(ccIdx).toBeGreaterThan(toIdx);
      expect(ccIdx).toBeLessThan(subIdx);
    });
  });

  describe("Subject header", () => {
    it("includes subject line", () => {
      const raw = buildEmailRaw({ to: "a@b.com", subject: "Atelier — Invoice #1042", htmlBody: baseHtml });
      expect(raw).toContain("Subject: Atelier — Invoice #1042");
    });
  });

  describe("MIME headers", () => {
    it("includes MIME-Version header", () => {
      const raw = buildEmailRaw({ to: "a@b.com", subject: "Test", htmlBody: baseHtml });
      expect(raw).toContain("MIME-Version: 1.0");
    });

    it("includes Content-Type header with utf-8", () => {
      const raw = buildEmailRaw({ to: "a@b.com", subject: "Test", htmlBody: baseHtml });
      expect(raw).toContain("Content-Type: text/html; charset=utf-8");
    });
  });

  describe("Body separator", () => {
    it("separates headers from body with a blank line", () => {
      const raw = buildEmailRaw({ to: "a@b.com", subject: "Test", htmlBody: baseHtml });
      expect(raw).toContain("charset=utf-8\r\n\r\n<html>");
    });
  });

  describe("HTML body", () => {
    it("includes the HTML body content", () => {
      const raw = buildEmailRaw({ to: "a@b.com", subject: "Test", htmlBody: "<html><body>Invoice here</body></html>" });
      expect(raw).toContain("<html><body>Invoice here</body></html>");
    });
  });
});

// ─── Base64url Encoding ─────────────────────────────────
// Gmail API requires base64url encoding (no +, /, or trailing =).

describe("Base64url encoding for Gmail", () => {
  function base64urlEncode(input: string): string {
    return Buffer.from(input)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  }

  it("produces valid base64url (no + / =)", () => {
    const encoded = base64urlEncode("To: test@example.com\r\nSubject: Hello\r\n\r\n<html></html>");
    expect(encoded).not.toMatch(/[+/=]/);
  });

  it("round-trips back to original", () => {
    const original = "To: a@b.com\r\nCc: c@d.com\r\nSubject: Test\r\n\r\n<html>Hi</html>";
    const encoded = base64urlEncode(original);
    const decoded = Buffer.from(encoded.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString();
    expect(decoded).toBe(original);
  });

  it("handles unicode characters in subject/body", () => {
    const original = "Subject: Atelier — Invoice\r\n\r\n<html>Héllo</html>";
    const encoded = base64urlEncode(original);
    expect(encoded).not.toMatch(/[+/=]/);
  });
});

// ─── Send-Email Validation ──────────────────────────────

describe("Send-email request validation", () => {
  function validateSendEmail(body: { to?: string; subject?: string; message?: string; cc?: string }): string | null {
    if (!body.to || !body.subject || !body.message) return "to, subject, and message are required";
    return null;
  }

  it("passes with all required fields", () => {
    expect(validateSendEmail({ to: "a@b.com", subject: "Test", message: "Hi" })).toBeNull();
  });

  it("passes with optional cc", () => {
    expect(validateSendEmail({ to: "a@b.com", subject: "Test", message: "Hi", cc: "c@d.com" })).toBeNull();
  });

  it("fails when to is missing", () => {
    expect(validateSendEmail({ subject: "Test", message: "Hi" })).toBe("to, subject, and message are required");
  });

  it("fails when subject is missing", () => {
    expect(validateSendEmail({ to: "a@b.com", message: "Hi" })).toBe("to, subject, and message are required");
  });

  it("fails when message is missing", () => {
    expect(validateSendEmail({ to: "a@b.com", subject: "Test" })).toBe("to, subject, and message are required");
  });

  it("fails when all fields are missing", () => {
    expect(validateSendEmail({})).toBe("to, subject, and message are required");
  });
});

// ─── Branded Email Template with CC context ─────────────
// Ensures the branded template still works correctly when used
// in a CC context (template itself doesn't change, but we verify
// it generates valid HTML for the email body).

describe("Branded email template for send-email", () => {
  const invoiceParams = {
    customerFirstName: "Sarah",
    invoiceNumber: "2001",
    total: 2100,
    lineItems: [
      { description: "Short Set - S", quantity: 15, unitPrice: 70 },
      { description: "Short Set - M", quantity: 15, unitPrice: 70 },
    ],
    paymentUrl: "https://app.qbo.intuit.com/app/invoice?txnId=xyz",
    message: "Hi Sarah, here's your invoice!",
  };

  it("generates valid HTML for email body", () => {
    const html = generateInvoiceEmail(invoiceParams);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("</html>");
  });

  it("can be used in email with CC header", () => {
    const html = generateInvoiceEmail(invoiceParams);
    const raw = buildEmailRaw({
      to: "sarah@store.com",
      cc: "manager@store.com",
      subject: "Atelier — Invoice #2001",
      htmlBody: html,
    });
    expect(raw).toContain("To: sarah@store.com");
    expect(raw).toContain("Cc: manager@store.com");
    expect(raw).toContain("Invoice #2001");
    expect(raw).toContain("Sarah");
  });

  it("works without CC in email construction", () => {
    const html = generateInvoiceEmail(invoiceParams);
    const raw = buildEmailRaw({
      to: "sarah@store.com",
      subject: "Atelier — Invoice #2001",
      htmlBody: html,
    });
    expect(raw).toContain("To: sarah@store.com");
    expect(raw).not.toContain("Cc:");
    expect(raw).toContain("Invoice #2001");
  });
});
