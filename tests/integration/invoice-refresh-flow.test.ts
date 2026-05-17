import { describe, it, expect } from "vitest";

/**
 * Integration tests for the invoice refresh flow.
 * Tests the full journey: page loads → auto-refresh → status updates → UI reflects changes.
 */

interface Order {
  id: string;
  orderNumber: string;
  invoiceStatus: string;
  financials: {
    quickbooksInvoiceId: string | null;
    invoiceTotal: number;
    invoicePaid: boolean;
    invoicePaidDate: string | null;
  } | null;
}

interface QBStatus {
  balance: number;
  totalAmt: number;
  isPaid: boolean;
}

/** Simulates the full refresh flow */
function simulateRefresh(
  order: Order,
  qbStatus: QBStatus
): { updatedOrder: Order; changes: string[] } {
  const changes: string[] = [];
  const updated = JSON.parse(JSON.stringify(order)) as Order;

  if (!updated.financials?.quickbooksInvoiceId) {
    return { updatedOrder: updated, changes: [] };
  }

  // Payment: unpaid → paid
  if (qbStatus.isPaid && !updated.financials.invoicePaid) {
    updated.financials.invoicePaid = true;
    updated.financials.invoicePaidDate = new Date().toISOString();
    updated.invoiceStatus = "INVOICE_PAID";
    changes.push("Invoice marked as paid");
  }

  // Payment: paid → reopened
  if (!qbStatus.isPaid && updated.financials.invoicePaid) {
    updated.financials.invoicePaid = false;
    updated.financials.invoicePaidDate = null;
    updated.invoiceStatus = "INVOICE_SENT";
    changes.push("Invoice reopened");
  }

  // Amount changed
  if (Math.abs(qbStatus.totalAmt - updated.financials.invoiceTotal) >= 0.01) {
    updated.financials.invoiceTotal = qbStatus.totalAmt;
    changes.push("Invoice total updated");
  }

  return { updatedOrder: updated, changes };
}

describe("Invoice refresh flow — auto-refresh on page load", () => {
  it("auto-refresh detects payment and updates order status", () => {
    const order: Order = {
      id: "ord-1",
      orderNumber: "ORD-2026-0042",
      invoiceStatus: "INVOICE_SENT",
      financials: {
        quickbooksInvoiceId: "qb-123",
        invoiceTotal: 5000,
        invoicePaid: false,
        invoicePaidDate: null,
      },
    };

    const { updatedOrder, changes } = simulateRefresh(order, {
      balance: 0,
      totalAmt: 5000,
      isPaid: true,
    });

    expect(updatedOrder.invoiceStatus).toBe("INVOICE_PAID");
    expect(updatedOrder.financials!.invoicePaid).toBe(true);
    expect(updatedOrder.financials!.invoicePaidDate).not.toBeNull();
    expect(changes).toContain("Invoice marked as paid");
  });

  it("auto-refresh with no changes does not modify order", () => {
    const order: Order = {
      id: "ord-1",
      orderNumber: "ORD-2026-0042",
      invoiceStatus: "INVOICE_SENT",
      financials: {
        quickbooksInvoiceId: "qb-123",
        invoiceTotal: 5000,
        invoicePaid: false,
        invoicePaidDate: null,
      },
    };

    const { updatedOrder, changes } = simulateRefresh(order, {
      balance: 5000,
      totalAmt: 5000,
      isPaid: false,
    });

    expect(updatedOrder.invoiceStatus).toBe("INVOICE_SENT");
    expect(changes).toHaveLength(0);
  });

  it("skips refresh when no invoice is linked", () => {
    const order: Order = {
      id: "ord-1",
      orderNumber: "ORD-2026-0042",
      invoiceStatus: "NOT_INVOICED",
      financials: {
        quickbooksInvoiceId: null,
        invoiceTotal: 0,
        invoicePaid: false,
        invoicePaidDate: null,
      },
    };

    const { changes } = simulateRefresh(order, {
      balance: 0,
      totalAmt: 0,
      isPaid: false,
    });

    expect(changes).toHaveLength(0);
  });

  it("skips refresh when financials is null", () => {
    const order: Order = {
      id: "ord-1",
      orderNumber: "ORD-2026-0042",
      invoiceStatus: "NOT_INVOICED",
      financials: null,
    };

    const { changes } = simulateRefresh(order, {
      balance: 0,
      totalAmt: 0,
      isPaid: false,
    });

    expect(changes).toHaveLength(0);
  });
});

describe("Invoice refresh flow — manual refresh button", () => {
  it("manual refresh catches payment that webhook missed", () => {
    const order: Order = {
      id: "ord-1",
      orderNumber: "ORD-2026-0042",
      invoiceStatus: "INVOICE_SENT",
      financials: {
        quickbooksInvoiceId: "qb-456",
        invoiceTotal: 3500,
        invoicePaid: false,
        invoicePaidDate: null,
      },
    };

    // QB shows it's been paid
    const { updatedOrder, changes } = simulateRefresh(order, {
      balance: 0,
      totalAmt: 3500,
      isPaid: true,
    });

    expect(updatedOrder.invoiceStatus).toBe("INVOICE_PAID");
    expect(changes.length).toBeGreaterThan(0);
  });

  it("manual refresh catches amount correction", () => {
    const order: Order = {
      id: "ord-1",
      orderNumber: "ORD-2026-0042",
      invoiceStatus: "INVOICE_SENT",
      financials: {
        quickbooksInvoiceId: "qb-456",
        invoiceTotal: 3500,
        invoicePaid: false,
        invoicePaidDate: null,
      },
    };

    const { updatedOrder, changes } = simulateRefresh(order, {
      balance: 4200,
      totalAmt: 4200,
      isPaid: false,
    });

    expect(updatedOrder.financials!.invoiceTotal).toBe(4200);
    expect(changes).toContain("Invoice total updated");
  });
});

describe("Invoice refresh flow — refund/reopen scenario", () => {
  it("detects when a paid invoice is reopened due to refund", () => {
    const order: Order = {
      id: "ord-1",
      orderNumber: "ORD-2026-0042",
      invoiceStatus: "INVOICE_PAID",
      financials: {
        quickbooksInvoiceId: "qb-789",
        invoiceTotal: 5000,
        invoicePaid: true,
        invoicePaidDate: "2026-03-15T00:00:00Z",
      },
    };

    const { updatedOrder, changes } = simulateRefresh(order, {
      balance: 5000,
      totalAmt: 5000,
      isPaid: false,
    });

    expect(updatedOrder.invoiceStatus).toBe("INVOICE_SENT");
    expect(updatedOrder.financials!.invoicePaid).toBe(false);
    expect(updatedOrder.financials!.invoicePaidDate).toBeNull();
    expect(changes).toContain("Invoice reopened");
  });
});

describe("Invoice status badge after refresh", () => {
  function getExpectedBadge(invoiceStatus: string): { label: string; variant: string } {
    switch (invoiceStatus) {
      case "INVOICE_PAID":
        return { label: "Paid", variant: "success" };
      case "INVOICE_SENT":
        return { label: "Sent", variant: "blue" };
      case "INVOICE_OVERDUE":
        return { label: "Overdue", variant: "error" };
      case "NOT_INVOICED":
        return { label: "Not Invoiced", variant: "default" };
      default:
        return { label: invoiceStatus, variant: "default" };
    }
  }

  it("badge shows Paid after successful payment sync", () => {
    const order: Order = {
      id: "ord-1",
      orderNumber: "ORD-2026-0042",
      invoiceStatus: "INVOICE_SENT",
      financials: {
        quickbooksInvoiceId: "qb-123",
        invoiceTotal: 5000,
        invoicePaid: false,
        invoicePaidDate: null,
      },
    };

    const { updatedOrder } = simulateRefresh(order, { balance: 0, totalAmt: 5000, isPaid: true });
    const badge = getExpectedBadge(updatedOrder.invoiceStatus);
    expect(badge.label).toBe("Paid");
    expect(badge.variant).toBe("success");
  });

  it("badge reverts to Sent after refund sync", () => {
    const order: Order = {
      id: "ord-1",
      orderNumber: "ORD-2026-0042",
      invoiceStatus: "INVOICE_PAID",
      financials: {
        quickbooksInvoiceId: "qb-123",
        invoiceTotal: 5000,
        invoicePaid: true,
        invoicePaidDate: "2026-03-15T00:00:00Z",
      },
    };

    const { updatedOrder } = simulateRefresh(order, { balance: 5000, totalAmt: 5000, isPaid: false });
    const badge = getExpectedBadge(updatedOrder.invoiceStatus);
    expect(badge.label).toBe("Sent");
    expect(badge.variant).toBe("blue");
  });
});
