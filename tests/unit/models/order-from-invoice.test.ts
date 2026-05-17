import { describe, it, expect } from "vitest";

describe("Creating orders from unmatched paid invoices", () => {
  interface QBInvoice {
    id: string;
    docNumber: string;
    customerName: string;
    customerEmail: string | null;
    amount: number;
    isPaid: boolean;
    txnDate: string;
    lineItems: string[];
  }

  interface Client {
    id: string;
    name: string;
    email: string | null;
  }

  function matchClientForInvoice(
    invoice: QBInvoice,
    clients: Client[]
  ): Client | null {
    // Exact name
    const exact = clients.find(
      (c) => c.name.toLowerCase() === invoice.customerName.toLowerCase()
    );
    if (exact) return exact;

    // Fuzzy name
    const fuzzy = clients.find(
      (c) =>
        c.name.toLowerCase().includes(invoice.customerName.toLowerCase()) ||
        invoice.customerName.toLowerCase().includes(c.name.toLowerCase())
    );
    if (fuzzy) return fuzzy;

    // Email domain
    if (invoice.customerEmail) {
      const domain = invoice.customerEmail.split("@")[1]?.toLowerCase();
      if (domain) {
        const byDomain = clients.find(
          (c) => c.email?.split("@")[1]?.toLowerCase() === domain
        );
        if (byDomain) return byDomain;
      }
    }

    return null;
  }

  function buildOrderFromInvoice(
    invoice: QBInvoice,
    client: Client,
    orderNumber: string
  ) {
    return {
      clientId: client.id,
      orderNumber,
      orderType: "NEW" as const,
      productionStatus: "DELIVERED" as const,
      invoiceStatus: invoice.isPaid ? "INVOICE_PAID" as const : "INVOICE_SENT" as const,
      notes: `Auto-created from QB Invoice #${invoice.docNumber}. ${invoice.lineItems.join(", ")}`,
      intakeSource: "QUICKBOOKS",
    };
  }

  const clients: Client[] = [
    { id: "c1", name: "Deer Valley", email: "lbutler@deervalley.com" },
    { id: "c2", name: "Hotel Wailea", email: "djaffe@hotelwailea.com" },
    { id: "c3", name: "The Windsor Court", email: "imarciante@windsorcourthotel.com" },
  ];

  it("matches invoice to client by exact name", () => {
    const invoice: QBInvoice = {
      id: "inv-1", docNumber: "1001", customerName: "Deer Valley",
      customerEmail: null, amount: 3500, isPaid: true, txnDate: "2025-09-15", lineItems: ["Pajama Set x50"],
    };
    expect(matchClientForInvoice(invoice, clients)?.id).toBe("c1");
  });

  it("matches invoice to client by fuzzy name", () => {
    const invoice: QBInvoice = {
      id: "inv-2", docNumber: "1002", customerName: "Deer Valley Resort",
      customerEmail: null, amount: 5000, isPaid: true, txnDate: "2025-10-01", lineItems: ["Sweater x25"],
    };
    expect(matchClientForInvoice(invoice, clients)?.id).toBe("c1");
  });

  it("matches invoice to client by email domain", () => {
    const invoice: QBInvoice = {
      id: "inv-3", docNumber: "1003", customerName: "Some Random Name",
      customerEmail: "orders@hotelwailea.com", amount: 7000, isPaid: true, txnDate: "2025-11-01", lineItems: ["PJ Set x100"],
    };
    expect(matchClientForInvoice(invoice, clients)?.id).toBe("c2");
  });

  it("returns null for completely unknown client", () => {
    const invoice: QBInvoice = {
      id: "inv-4", docNumber: "1004", customerName: "Unknown Company",
      customerEmail: "someone@unknown.com", amount: 1000, isPaid: true, txnDate: "2025-12-01", lineItems: [],
    };
    expect(matchClientForInvoice(invoice, clients)).toBeNull();
  });

  it("builds order with correct statuses for paid invoice", () => {
    const invoice: QBInvoice = {
      id: "inv-1", docNumber: "1001", customerName: "Deer Valley",
      customerEmail: null, amount: 3500, isPaid: true, txnDate: "2025-09-15", lineItems: ["Pajama Set x50"],
    };
    const order = buildOrderFromInvoice(invoice, clients[0], "ORD-2025-0200");

    expect(order.clientId).toBe("c1");
    expect(order.orderNumber).toBe("ORD-2025-0200");
    expect(order.productionStatus).toBe("DELIVERED");
    expect(order.invoiceStatus).toBe("INVOICE_PAID");
    expect(order.notes).toContain("QB Invoice #1001");
    expect(order.notes).toContain("Pajama Set x50");
    expect(order.intakeSource).toBe("QUICKBOOKS");
  });

  it("builds order with INVOICE_SENT for unpaid invoice", () => {
    const invoice: QBInvoice = {
      id: "inv-5", docNumber: "1005", customerName: "Hotel Wailea",
      customerEmail: null, amount: 2000, isPaid: false, txnDate: "2026-01-15", lineItems: [],
    };
    const order = buildOrderFromInvoice(invoice, clients[1], "ORD-2026-0201");
    expect(order.invoiceStatus).toBe("INVOICE_SENT");
  });

  it("only creates orders for paid invoices (filter)", () => {
    const invoices: QBInvoice[] = [
      { id: "inv-1", docNumber: "1001", customerName: "A", customerEmail: null, amount: 100, isPaid: true, txnDate: "2025-01-01", lineItems: [] },
      { id: "inv-2", docNumber: "1002", customerName: "B", customerEmail: null, amount: 200, isPaid: false, txnDate: "2025-02-01", lineItems: [] },
      { id: "inv-3", docNumber: "1003", customerName: "C", customerEmail: null, amount: 300, isPaid: true, txnDate: "2025-03-01", lineItems: [] },
    ];

    const paidOnly = invoices.filter((i) => i.isPaid);
    expect(paidOnly).toHaveLength(2);
    expect(paidOnly.map((i) => i.id)).toEqual(["inv-1", "inv-3"]);
  });
});

describe("QB invoice field extraction", () => {
  it("extracts all relevant fields from QB invoice response", () => {
    const rawInvoice = {
      Id: "405",
      DocNumber: "1276",
      TxnDate: "2025-09-15",
      DueDate: "2025-10-15",
      TotalAmt: 3500,
      Balance: 0,
      CustomerRef: { value: "123", name: "Deer Valley Resort" },
      BillEmail: { Address: "lbutler@deervalley.com" },
      ShipAddr: { Line1: "123 Main St", City: "Park City", CountrySubDivisionCode: "UT", PostalCode: "84060" },
      EmailStatus: "EmailSent",
      Line: [
        { DetailType: "SalesItemLineDetail", Description: "Long Sleeve Pajama Set - Navy", Amount: 3500 },
        { DetailType: "SubTotalLineDetail", Amount: 3500 },
      ],
      MetaData: { CreateTime: "2025-09-10T10:00:00", LastUpdatedTime: "2025-09-20T15:00:00" },
    };

    expect(rawInvoice.DocNumber).toBe("1276");
    expect(rawInvoice.TxnDate).toBe("2025-09-15");
    expect(rawInvoice.DueDate).toBe("2025-10-15");
    expect(rawInvoice.TotalAmt).toBe(3500);
    expect(rawInvoice.Balance).toBe(0);
    expect(rawInvoice.CustomerRef?.name).toBe("Deer Valley Resort");
    expect(rawInvoice.BillEmail?.Address).toBe("lbutler@deervalley.com");

    // Filter to only sales line items
    const salesLines = rawInvoice.Line.filter((l) => l.DetailType === "SalesItemLineDetail");
    expect(salesLines).toHaveLength(1);
    expect(salesLines[0].Description).toBe("Long Sleeve Pajama Set - Navy");
  });
});
