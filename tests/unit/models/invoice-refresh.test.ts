import { describe, it, expect } from "vitest";

/**
 * Tests for invoice status refresh logic.
 * Verifies that the refresh-invoice endpoint correctly detects
 * and applies status changes from QuickBooks.
 */

interface OrderFinancials {
  quickbooksInvoiceId: string | null;
  invoiceTotal: number;
  invoicePaid: boolean;
  invoicePaidDate: string | null;
}

interface QBStatus {
  balance: number;
  totalAmt: number;
  isPaid: boolean;
}

/** Simulates the refresh logic from POST /api/orders/[id]/refresh-invoice */
function detectChanges(financials: OrderFinancials, qbStatus: QBStatus): string[] {
  const changes: string[] = [];

  // Payment status changed: unpaid → paid
  if (qbStatus.isPaid && !financials.invoicePaid) {
    changes.push("Invoice marked as paid");
  }

  // Payment status changed: paid → reopened
  if (!qbStatus.isPaid && financials.invoicePaid) {
    changes.push("Invoice reopened (was paid, now has balance)");
  }

  // Amount changed
  if (Math.abs(qbStatus.totalAmt - financials.invoiceTotal) >= 0.01) {
    changes.push(`Invoice total updated: $${financials.invoiceTotal} → $${qbStatus.totalAmt}`);
  }

  return changes;
}

describe("Invoice refresh — payment status detection", () => {
  it("detects when unpaid invoice becomes paid", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 5000,
      invoicePaid: false,
      invoicePaidDate: null,
    };
    const qbStatus: QBStatus = { balance: 0, totalAmt: 5000, isPaid: true };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toContain("Invoice marked as paid");
  });

  it("no changes when invoice is still unpaid", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 5000,
      invoicePaid: false,
      invoicePaidDate: null,
    };
    const qbStatus: QBStatus = { balance: 5000, totalAmt: 5000, isPaid: false };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toHaveLength(0);
  });

  it("no changes when invoice is already marked paid and QB confirms", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 5000,
      invoicePaid: true,
      invoicePaidDate: "2026-03-15T00:00:00Z",
    };
    const qbStatus: QBStatus = { balance: 0, totalAmt: 5000, isPaid: true };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toHaveLength(0);
  });

  it("detects when paid invoice is reopened (refund scenario)", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 5000,
      invoicePaid: true,
      invoicePaidDate: "2026-03-15T00:00:00Z",
    };
    const qbStatus: QBStatus = { balance: 5000, totalAmt: 5000, isPaid: false };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toContain("Invoice reopened (was paid, now has balance)");
  });
});

describe("Invoice refresh — amount change detection", () => {
  it("detects when invoice amount changes", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 5000,
      invoicePaid: false,
      invoicePaidDate: null,
    };
    const qbStatus: QBStatus = { balance: 6000, totalAmt: 6000, isPaid: false };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toContain("Invoice total updated: $5000 → $6000");
  });

  it("no amount change when difference is less than 1 cent", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 5000,
      invoicePaid: false,
      invoicePaidDate: null,
    };
    const qbStatus: QBStatus = { balance: 5000, totalAmt: 5000.005, isPaid: false };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toHaveLength(0);
  });

  it("detects amount change at exactly 1 cent difference", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 5000,
      invoicePaid: false,
      invoicePaidDate: null,
    };
    const qbStatus: QBStatus = { balance: 5000.01, totalAmt: 5000.01, isPaid: false };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toHaveLength(1);
  });
});

describe("Invoice refresh — multiple changes at once", () => {
  it("detects both payment and amount change simultaneously", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 5000,
      invoicePaid: false,
      invoicePaidDate: null,
    };
    const qbStatus: QBStatus = { balance: 0, totalAmt: 5500, isPaid: true };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toHaveLength(2);
    expect(changes).toContain("Invoice marked as paid");
    expect(changes[1]).toContain("Invoice total updated");
  });

  it("detects reopened + amount change simultaneously", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 5000,
      invoicePaid: true,
      invoicePaidDate: "2026-03-15T00:00:00Z",
    };
    const qbStatus: QBStatus = { balance: 4500, totalAmt: 4500, isPaid: false };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toHaveLength(2);
    expect(changes).toContain("Invoice reopened (was paid, now has balance)");
  });
});

describe("Invoice refresh — edge cases", () => {
  it("handles zero-amount invoice", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 0,
      invoicePaid: false,
      invoicePaidDate: null,
    };
    const qbStatus: QBStatus = { balance: 0, totalAmt: 0, isPaid: false };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toHaveLength(0);
  });

  it("handles partial payment (still has balance)", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 5000,
      invoicePaid: false,
      invoicePaidDate: null,
    };
    // Partial payment: balance reduced but not zero
    const qbStatus: QBStatus = { balance: 2500, totalAmt: 5000, isPaid: false };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toHaveLength(0); // No status change for partial payment
  });

  it("handles large amount changes", () => {
    const financials: OrderFinancials = {
      quickbooksInvoiceId: "qb-1",
      invoiceTotal: 100,
      invoicePaid: false,
      invoicePaidDate: null,
    };
    const qbStatus: QBStatus = { balance: 50000, totalAmt: 50000, isPaid: false };
    const changes = detectChanges(financials, qbStatus);
    expect(changes).toContain("Invoice total updated: $100 → $50000");
  });
});
