import { describe, it, expect } from "vitest";
import { generateInvoiceEmail } from "@/lib/invoice-email-template";

const baseParams = {
  customerFirstName: "Emma",
  invoiceNumber: "1042",
  total: 3500,
  lineItems: [
    { description: "Short Set - XS", quantity: 8, unitPrice: 70 },
    { description: "Short Set - S", quantity: 10, unitPrice: 70 },
    { description: "Short Set - M", quantity: 12, unitPrice: 70 },
    { description: "Private Label Fee", quantity: 1, unitPrice: 100 },
  ],
  paymentUrl: "https://app.qbo.intuit.com/app/invoice?txnId=abc123",
  message: "Hi Emma,\n\nHere's your invoice. No rush on payment!",
};

describe("generateInvoiceEmail", () => {
  it("returns valid HTML with doctype", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("</html>");
  });

  it("includes the Atelier wordmark", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain("Atelier");
  });

  it("includes the personal message", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain("No rush on payment!");
    expect(html).toContain("Hi Emma,");
  });

  it("includes the invoice number", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain("Invoice #1042");
  });

  it("renders all line items", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain("Short Set - XS");
    expect(html).toContain("Short Set - S");
    expect(html).toContain("Short Set - M");
    expect(html).toContain("Private Label Fee");
  });

  it("calculates correct line item totals", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain("$560.00"); // 8 * 70
    expect(html).toContain("$700.00"); // 10 * 70
    expect(html).toContain("$840.00"); // 12 * 70
    expect(html).toContain("$100.00"); // 1 * 100
  });

  it("shows the grand total", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain("$3500.00");
  });

  it("includes the payment URL in the button", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain('href="https://app.qbo.intuit.com/app/invoice?txnId=abc123"');
  });

  it("includes View & Pay Invoice button text", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain("View & Pay Invoice");
  });

  it("includes footer with contact info", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain("admin@atelier.example");
    expect(html).toContain("(704) 999-7750");
  });

  it("includes payment terms note", () => {
    const html = generateInvoiceEmail(baseParams);
    expect(html).toContain("payment is due upon delivery");
  });

  describe("HTML sanitization", () => {
    it("escapes < and > in message", () => {
      const html = generateInvoiceEmail({
        ...baseParams,
        message: "We love you <3 and think you're > great",
      });
      expect(html).toContain("&lt;3");
      expect(html).toContain("&gt; great");
      expect(html).not.toContain("<3 ");
    });

    it("escapes & in message", () => {
      const html = generateInvoiceEmail({
        ...baseParams,
        message: "Salt & Pepper pajamas",
      });
      expect(html).toContain("Salt &amp; Pepper");
    });

    it("escapes HTML in line item descriptions", () => {
      const html = generateInvoiceEmail({
        ...baseParams,
        lineItems: [{ description: '<script>alert("xss")</script>', quantity: 1, unitPrice: 70 }],
      });
      expect(html).toContain("&lt;script&gt;");
      expect(html).not.toContain("<script>");
    });

    it("escapes quotes in invoice number", () => {
      const html = generateInvoiceEmail({
        ...baseParams,
        invoiceNumber: '1042"onload="alert(1)',
      });
      expect(html).toContain("&quot;onload");
    });
  });

  describe("edge cases", () => {
    it("handles empty line items", () => {
      const html = generateInvoiceEmail({ ...baseParams, lineItems: [], total: 0 });
      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("$0.00");
    });

    it("handles zero total", () => {
      const html = generateInvoiceEmail({ ...baseParams, total: 0 });
      expect(html).toContain("$0.00");
    });

    it("handles empty message", () => {
      const html = generateInvoiceEmail({ ...baseParams, message: "" });
      expect(html).toContain("<!DOCTYPE html>");
    });

    it("handles empty invoice number", () => {
      const html = generateInvoiceEmail({ ...baseParams, invoiceNumber: "" });
      expect(html).toContain("Invoice #");
    });

    it("preserves newlines in message via pre-line", () => {
      const html = generateInvoiceEmail(baseParams);
      expect(html).toContain("white-space: pre-line");
    });
  });
});
