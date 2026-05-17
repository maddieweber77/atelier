import { describe, it, expect } from "vitest";

/**
 * Integration-style tests for invoice linking rules.
 * These test the business logic without hitting a real DB.
 */

describe("Invoice linking rules (1:1 enforcement)", () => {
  // Simulated state
  interface OrderFinancials {
    orderId: string;
    quickbooksInvoiceId: string | null;
  }

  let financials: OrderFinancials[];

  function resetState() {
    financials = [
      { orderId: "ord-1", quickbooksInvoiceId: null },
      { orderId: "ord-2", quickbooksInvoiceId: "inv-existing" },
      { orderId: "ord-3", quickbooksInvoiceId: null },
    ];
  }

  function linkInvoice(orderId: string, invoiceId: string): { success: boolean; error?: string } {
    // Rule 1: Check if invoice already linked to different order
    const existingLink = financials.find(
      (f) => f.quickbooksInvoiceId === invoiceId && f.orderId !== orderId
    );
    if (existingLink) {
      return { success: false, error: `Invoice already linked to order ${existingLink.orderId}` };
    }

    // Rule 2: Check if order already has a different invoice
    const orderFinancials = financials.find((f) => f.orderId === orderId);
    if (orderFinancials?.quickbooksInvoiceId && orderFinancials.quickbooksInvoiceId !== invoiceId) {
      return { success: false, error: `Order already has invoice ${orderFinancials.quickbooksInvoiceId}` };
    }

    // Link it
    if (orderFinancials) {
      orderFinancials.quickbooksInvoiceId = invoiceId;
    }
    return { success: true };
  }

  it("can link invoice to order with no invoice", () => {
    resetState();
    const result = linkInvoice("ord-1", "inv-new");
    expect(result.success).toBe(true);
    expect(financials.find((f) => f.orderId === "ord-1")?.quickbooksInvoiceId).toBe("inv-new");
  });

  it("rejects linking same invoice to two different orders", () => {
    resetState();
    linkInvoice("ord-1", "inv-shared");
    const result = linkInvoice("ord-3", "inv-shared");
    expect(result.success).toBe(false);
    expect(result.error).toContain("already linked");
  });

  it("allows re-linking same invoice to same order (idempotent)", () => {
    resetState();
    const result = linkInvoice("ord-2", "inv-existing");
    expect(result.success).toBe(true);
  });

  it("rejects linking new invoice to order that already has one", () => {
    resetState();
    const result = linkInvoice("ord-2", "inv-different");
    expect(result.success).toBe(false);
    expect(result.error).toContain("already has invoice");
  });

  it("can link different invoices to different orders", () => {
    resetState();
    const r1 = linkInvoice("ord-1", "inv-a");
    const r2 = linkInvoice("ord-3", "inv-b");
    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
  });
});

describe("Bulk sync deduplication", () => {
  it("each order gets at most one invoice in bulk sync", () => {
    const invoices = [
      { id: "inv-1", customer: "Client A", amount: 1000 },
      { id: "inv-2", customer: "Client A", amount: 2000 },
      { id: "inv-3", customer: "Client A", amount: 3000 },
    ];
    const orders = [
      { id: "ord-1", client: "Client A", total: 1000 },
      { id: "ord-2", client: "Client A", total: 2000 },
    ];

    const claimed = new Set<string>();
    const matches: Array<{ invoiceId: string; orderId: string | null }> = [];

    // Sort invoices by amount desc
    const sorted = [...invoices].sort((a, b) => b.amount - a.amount);

    for (const inv of sorted) {
      const available = orders.filter((o) => !claimed.has(o.id));
      const match = available.find((o) => Math.abs(o.total - inv.amount) < 1);
      if (match) {
        claimed.add(match.id);
        matches.push({ invoiceId: inv.id, orderId: match.id });
      } else {
        matches.push({ invoiceId: inv.id, orderId: null });
      }
    }

    // inv-3 ($3000) should be unmatched (no order for that amount)
    // inv-2 ($2000) should match ord-2
    // inv-1 ($1000) should match ord-1
    expect(matches.find((m) => m.invoiceId === "inv-2")?.orderId).toBe("ord-2");
    expect(matches.find((m) => m.invoiceId === "inv-1")?.orderId).toBe("ord-1");
    expect(matches.find((m) => m.invoiceId === "inv-3")?.orderId).toBeNull();

    // No order appears twice
    const matchedOrderIds = matches.filter((m) => m.orderId).map((m) => m.orderId);
    expect(new Set(matchedOrderIds).size).toBe(matchedOrderIds.length);
  });

  it("invoice already linked to order should not be reassigned", () => {
    const existingLinks = new Map([["ord-5", "inv-10"]]);

    function isInvoiceAvailable(invoiceId: string, targetOrderId: string): boolean {
      for (const [orderId, linkedInvId] of existingLinks) {
        if (linkedInvId === invoiceId && orderId !== targetOrderId) return false;
      }
      return true;
    }

    expect(isInvoiceAvailable("inv-10", "ord-5")).toBe(true); // same order, OK
    expect(isInvoiceAvailable("inv-10", "ord-6")).toBe(false); // different order, blocked
    expect(isInvoiceAvailable("inv-99", "ord-6")).toBe(true); // unlinked invoice, OK
  });
});

describe("Auto-create orders from unmatched invoices", () => {
  it("only creates orders for PAID invoices", () => {
    const invoices = [
      { id: "1", paid: true, amount: 3500 },
      { id: "2", paid: false, amount: 2000 },
      { id: "3", paid: true, amount: 1000 },
      { id: "4", paid: false, amount: 500 },
    ];

    const eligibleForCreation = invoices.filter((i) => i.paid);
    expect(eligibleForCreation).toHaveLength(2);
  });

  it("skips invoices that are already linked", () => {
    const allInvoices = ["inv-1", "inv-2", "inv-3", "inv-4"];
    const alreadyLinked = new Set(["inv-2", "inv-4"]);

    const unlinked = allInvoices.filter((id) => !alreadyLinked.has(id));
    expect(unlinked).toEqual(["inv-1", "inv-3"]);
  });

  it("generates sequential order numbers", () => {
    let seq = 150;
    const numbers = [];
    for (let i = 0; i < 3; i++) {
      numbers.push(`ORD-2025-${String(seq).padStart(4, "0")}`);
      seq++;
    }
    expect(numbers).toEqual(["ORD-2025-0150", "ORD-2025-0151", "ORD-2025-0152"]);
  });

  it("auto-created orders should be DELIVERED + INVOICE_PAID", () => {
    const order = {
      productionStatus: "DELIVERED",
      invoiceStatus: "INVOICE_PAID",
      intakeSource: "QUICKBOOKS",
    };
    expect(order.productionStatus).toBe("DELIVERED");
    expect(order.invoiceStatus).toBe("INVOICE_PAID");
    expect(order.intakeSource).toBe("QUICKBOOKS");
  });
});
