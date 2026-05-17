import { describe, it, expect } from "vitest";
import { matchCustomer, type QBCustomer } from "@/lib/customer-matching";
import { validateAndFlag, type ParsedInvoice } from "@/lib/invoice-parser";

// ─── Full Customer Matching → Flagging Flow ────────────
// Tests the end-to-end flow: customer matching result feeds into
// validateAndFlag, which populates flags the UI shows to the user.

describe("Customer matching → validation flagging flow", () => {
  const qbCustomers: QBCustomer[] = [
    { Id: "80", DisplayName: "Alpine Resort", PrimaryEmailAddr: { Address: "info@alpineresort.com" } },
    { Id: "84", DisplayName: "Brush Creek Ranch", PrimaryEmailAddr: { Address: "cara@brushcreekranch.com" } },
    { Id: "42", DisplayName: "Deer Valley", PrimaryEmailAddr: { Address: "events@deervalley.com" } },
  ];

  function makeInvoice(name: string): ParsedInvoice {
    return {
      customerName: name,
      customerEmail: null,
      customerEmailCc: null,
      shippingAddress: null,
      lineItems: [
        { description: "Short Set - S", productType: "short_sleeve_pj", size: "S", quantity: 10, unitPrice: 70, qbItemId: "8", qbItemName: "Short Set - S", confidence: "high" },
      ],
      notes: null,
      paymentTerms: null,
      warnings: [],
      flags: [],
    };
  }

  it("exact match → no customer warning flags", () => {
    const invoice = makeInvoice("Brush Creek Ranch");
    const { confidence } = matchCustomer("Brush Creek Ranch", null, qbCustomers);
    validateAndFlag(invoice, confidence);
    const custFlags = invoice.flags.filter((f) => f.field === "customerName");
    expect(custFlags).toHaveLength(0);
  });

  it("domain match → info flag to verify name", () => {
    const invoice = makeInvoice("BCR Order");
    const { confidence } = matchCustomer("BCR Order", "orders@brushcreekranch.com", qbCustomers);
    validateAndFlag(invoice, confidence);
    const custFlags = invoice.flags.filter((f) => f.field === "customerName");
    expect(custFlags).toHaveLength(1);
    expect(custFlags[0].severity).toBe("info");
    expect(custFlags[0].reason).toContain("email domain");
  });

  it("fuzzy match → info flag to verify", () => {
    const invoice = makeInvoice("Brush Creek");
    const { confidence } = matchCustomer("Brush Creek", null, qbCustomers);
    validateAndFlag(invoice, confidence);
    const custFlags = invoice.flags.filter((f) => f.field === "customerName");
    expect(custFlags).toHaveLength(1);
    expect(custFlags[0].severity).toBe("info");
    expect(custFlags[0].reason).toContain("Fuzzy");
  });

  it("no match → warning flag about creating new customer", () => {
    const invoice = makeInvoice("Unknown Company");
    const { confidence } = matchCustomer("Unknown Company", null, qbCustomers);
    validateAndFlag(invoice, confidence);
    const custFlags = invoice.flags.filter((f) => f.field === "customerName");
    expect(custFlags).toHaveLength(1);
    expect(custFlags[0].severity).toBe("warning");
    expect(custFlags[0].reason).toContain("will create new");
  });
});

// ─── Full Invoice Creation Payload Construction ────────
// Tests the complete flow of building a QB invoice payload with
// the correct customer ID from the matching step.

describe("Invoice payload uses correct customer from matching", () => {
  const qbCustomers: QBCustomer[] = [
    { Id: "80", DisplayName: "Alpine Resort", PrimaryEmailAddr: { Address: "info@alpineresort.com" } },
    { Id: "84", DisplayName: "Brush Creek Ranch", PrimaryEmailAddr: { Address: "cara@brushcreekranch.com" } },
    { Id: "55", DisplayName: "Creek Side Inn", PrimaryEmailAddr: { Address: "front@creeksideinn.com" } },
  ];

  function buildCreatePayload(
    parsedName: string,
    parsedEmail: string | null,
    customers: QBCustomer[]
  ): { qbCustomerId: string | null; customerName: string } {
    const { match } = matchCustomer(parsedName, parsedEmail, customers);
    return {
      qbCustomerId: match?.Id || null,
      customerName: parsedName,
    };
  }

  it("exact match → uses the matched customer's ID", () => {
    const payload = buildCreatePayload("Brush Creek Ranch", null, qbCustomers);
    expect(payload.qbCustomerId).toBe("84");
  });

  it("domain match → uses the domain-matched customer's ID", () => {
    const payload = buildCreatePayload("BCR", "orders@brushcreekranch.com", qbCustomers);
    expect(payload.qbCustomerId).toBe("84");
  });

  it("no match → qbCustomerId is null (will create new)", () => {
    const payload = buildCreatePayload("Brand New Hotel", "orders@brandnew.com", qbCustomers);
    expect(payload.qbCustomerId).toBeNull();
  });

  it("does NOT set qbCustomerId to the first alphabetical customer", () => {
    // The original bug: any input would match "Alpine Resort" because it was first
    const payload = buildCreatePayload("Brush Creek Ranch", null, qbCustomers);
    expect(payload.qbCustomerId).not.toBe("80"); // Not Alpine Resort
    expect(payload.qbCustomerId).toBe("84"); // Brush Creek Ranch
  });

  it("prefers domain match over weak fuzzy for ambiguous names", () => {
    // "New Creek Order" could fuzzily match "Creek Side Inn" or "Brush Creek Ranch"
    // But the email domain should resolve it definitively
    const payload = buildCreatePayload("New Creek Order", "cara@brushcreekranch.com", qbCustomers);
    expect(payload.qbCustomerId).toBe("84");
  });
});

// ─── Email Send Flow ───────────────────────────────────
// Tests the logic of the updated send flow: Gmail send (branded)
// instead of QB native send.

describe("Email send flow (branded Gmail)", () => {
  // Simulates the payload that page.tsx builds for /api/invoices/send-email
  function buildEmailPayload(params: {
    to: string;
    cc?: string;
    subject: string;
    message: string;
    docNumber: string;
    total: number;
    customerName: string;
    lineItems: Array<{ description: string; quantity: number; unitPrice: number }>;
    qbInvoiceId: string;
  }) {
    const trimmedTo = params.to.trim();
    const trimmedCc = params.cc?.trim();

    return {
      to: trimmedTo,
      subject: params.subject,
      message: params.message,
      ...(trimmedCc ? { cc: trimmedCc } : {}),
      invoice: {
        customerFirstName: params.customerName.split(" ")[0] || "there",
        invoiceNumber: params.docNumber,
        total: params.total,
        lineItems: params.lineItems,
        paymentUrl: `https://app.qbo.intuit.com/app/invoicedetail?txnId=${params.qbInvoiceId}`,
      },
    };
  }

  it("builds correct payload with all fields", () => {
    const payload = buildEmailPayload({
      to: "cara@brushcreekranch.com",
      cc: "manager@brushcreekranch.com",
      subject: "Atelier — Invoice #1042",
      message: "Hi Cara, here's your invoice!",
      docNumber: "1042",
      total: 3600,
      customerName: "Cara Hansen",
      lineItems: [{ description: "Short Set - S", quantity: 10, unitPrice: 70 }],
      qbInvoiceId: "abc-123",
    });

    expect(payload.to).toBe("cara@brushcreekranch.com");
    expect(payload.cc).toBe("manager@brushcreekranch.com");
    expect(payload.invoice.customerFirstName).toBe("Cara");
    expect(payload.invoice.invoiceNumber).toBe("1042");
    expect(payload.invoice.paymentUrl).toContain("abc-123");
  });

  it("omits cc when empty", () => {
    const payload = buildEmailPayload({
      to: "buyer@store.com",
      cc: "",
      subject: "Invoice",
      message: "Hi",
      docNumber: "100",
      total: 700,
      customerName: "Buyer",
      lineItems: [],
      qbInvoiceId: "xyz",
    });

    expect(payload.cc).toBeUndefined();
  });

  it("trims whitespace from email addresses", () => {
    const payload = buildEmailPayload({
      to: "  buyer@store.com  ",
      cc: "  cc@store.com  ",
      subject: "Invoice",
      message: "Hi",
      docNumber: "100",
      total: 700,
      customerName: "Buyer",
      lineItems: [],
      qbInvoiceId: "xyz",
    });

    expect(payload.to).toBe("buyer@store.com");
    expect(payload.cc).toBe("cc@store.com");
  });

  it("uses first name only for customerFirstName", () => {
    const payload = buildEmailPayload({
      to: "a@b.com",
      subject: "Invoice",
      message: "Hi",
      docNumber: "100",
      total: 700,
      customerName: "Brush Creek Ranch",
      lineItems: [],
      qbInvoiceId: "xyz",
    });

    expect(payload.invoice.customerFirstName).toBe("Brush");
  });

  it("defaults to 'there' when customer name is empty", () => {
    const payload = buildEmailPayload({
      to: "a@b.com",
      subject: "Invoice",
      message: "Hi",
      docNumber: "100",
      total: 700,
      customerName: "",
      lineItems: [],
      qbInvoiceId: "xyz",
    });

    expect(payload.invoice.customerFirstName).toBe("there");
  });

  it("uses invoicedetail URL (not plain invoice URL)", () => {
    const payload = buildEmailPayload({
      to: "a@b.com",
      subject: "Invoice",
      message: "Hi",
      docNumber: "100",
      total: 700,
      customerName: "Test",
      lineItems: [],
      qbInvoiceId: "inv-456",
    });

    expect(payload.invoice.paymentUrl).toBe("https://app.qbo.intuit.com/app/invoicedetail?txnId=inv-456");
  });
});

// ─── validateAndFlag with "domain" confidence ──────────

describe("validateAndFlag handles domain confidence", () => {
  function makeInvoice(): ParsedInvoice {
    return {
      customerName: "Test Customer",
      customerEmail: "test@example.com",
      customerEmailCc: null,
      shippingAddress: null,
      lineItems: [
        { description: "Short Set - M", productType: "short_sleeve_pj", size: "M", quantity: 5, unitPrice: 70, qbItemId: "9", qbItemName: "Short Set - M", confidence: "high" },
      ],
      notes: null,
      paymentTerms: null,
      warnings: [],
      flags: [],
    };
  }

  it("adds info flag for domain match", () => {
    const invoice = makeInvoice();
    validateAndFlag(invoice, "domain");
    expect(invoice.flags.some((f) => f.severity === "info" && f.reason.includes("email domain"))).toBe(true);
  });

  it("does not add warning for domain match (it's reliable)", () => {
    const invoice = makeInvoice();
    validateAndFlag(invoice, "domain");
    const custWarnings = invoice.flags.filter((f) => f.field === "customerName" && f.severity === "warning");
    expect(custWarnings).toHaveLength(0);
  });

  it("still flags line item issues alongside domain match", () => {
    const invoice = makeInvoice();
    invoice.lineItems[0].unitPrice = 0;
    validateAndFlag(invoice, "domain");
    expect(invoice.flags.some((f) => f.field === "unitPrice")).toBe(true);
    expect(invoice.flags.some((f) => f.field === "customerName")).toBe(true);
  });
});
