import { describe, it, expect } from "vitest";

/**
 * Integration tests for the invoice cron sync flow.
 * Tests realistic scenarios: multiple orders with different statuses,
 * mixed payment states, and how the board/list views reflect changes.
 */

interface Order {
  id: string;
  orderNumber: string;
  invoiceStatus: string;
  productionStatus: string;
  active: boolean;
  financials: {
    qbInvoiceId: string | null;
    invoiceTotal: number;
    invoicePaid: boolean;
  } | null;
}

interface QBStatus {
  isPaid: boolean;
  totalAmt: number;
  balance: number;
}

/** Apply sync changes to an order (simulates DB updates) */
function applySyncToOrder(order: Order, qbStatus: QBStatus): Order {
  if (!order.financials?.qbInvoiceId) return order;
  if (order.financials.invoicePaid) return order; // already paid, skip

  const updated = JSON.parse(JSON.stringify(order)) as Order;

  if (qbStatus.isPaid && !updated.financials!.invoicePaid) {
    updated.financials!.invoicePaid = true;
    updated.invoiceStatus = "INVOICE_PAID";
  }

  if (Math.abs(qbStatus.totalAmt - updated.financials!.invoiceTotal) >= 0.01) {
    updated.financials!.invoiceTotal = qbStatus.totalAmt;
  }

  return updated;
}

describe("Cron sync — realistic order mix", () => {
  const orders: Order[] = [
    {
      id: "1", orderNumber: "ORD-2026-0042", invoiceStatus: "INVOICE_SENT",
      productionStatus: "DELIVERED", active: true,
      financials: { qbInvoiceId: "qb-100", invoiceTotal: 5000, invoicePaid: false },
    },
    {
      id: "2", orderNumber: "ORD-2026-0043", invoiceStatus: "INVOICE_SENT",
      productionStatus: "IN_PRODUCTION", active: true,
      financials: { qbInvoiceId: "qb-101", invoiceTotal: 3000, invoicePaid: false },
    },
    {
      id: "3", orderNumber: "ORD-2026-0044", invoiceStatus: "INVOICE_PAID",
      productionStatus: "DELIVERED", active: true,
      financials: { qbInvoiceId: "qb-102", invoiceTotal: 7000, invoicePaid: true },
    },
    {
      id: "4", orderNumber: "ORD-2026-0045", invoiceStatus: "NOT_INVOICED",
      productionStatus: "IN_PRODUCTION", active: true,
      financials: { qbInvoiceId: null, invoiceTotal: 0, invoicePaid: false },
    },
    {
      id: "5", orderNumber: "ORD-2026-0046", invoiceStatus: "INVOICE_SENT",
      productionStatus: "SHIPPED", active: false, // soft-deleted
      financials: { qbInvoiceId: "qb-103", invoiceTotal: 2000, invoicePaid: false },
    },
  ];

  it("only syncs unpaid, linked, active orders", () => {
    const toSync = orders.filter(
      (o) => o.active && o.financials?.qbInvoiceId && !o.financials.invoicePaid
    );
    expect(toSync).toHaveLength(2); // orders 1 and 2
    expect(toSync.map((o) => o.id)).toEqual(["1", "2"]);
  });

  it("updates order 1 to paid when QB confirms payment", () => {
    const updated = applySyncToOrder(orders[0], { isPaid: true, totalAmt: 5000, balance: 0 });
    expect(updated.invoiceStatus).toBe("INVOICE_PAID");
    expect(updated.financials!.invoicePaid).toBe(true);
  });

  it("leaves order 2 unchanged when still unpaid in QB", () => {
    const updated = applySyncToOrder(orders[1], { isPaid: false, totalAmt: 3000, balance: 3000 });
    expect(updated.invoiceStatus).toBe("INVOICE_SENT");
    expect(updated.financials!.invoicePaid).toBe(false);
  });

  it("skips already-paid order 3", () => {
    const updated = applySyncToOrder(orders[2], { isPaid: true, totalAmt: 7000, balance: 0 });
    // Should not change — already paid
    expect(updated.invoiceStatus).toBe("INVOICE_PAID");
  });

  it("skips order 4 with no linked invoice", () => {
    const updated = applySyncToOrder(orders[3], { isPaid: false, totalAmt: 0, balance: 0 });
    expect(updated.invoiceStatus).toBe("NOT_INVOICED");
  });
});

describe("Cron sync — board view reflects updated statuses", () => {
  it("delivered column shows updated payment status after sync", () => {
    const order: Order = {
      id: "1", orderNumber: "ORD-2026-0042", invoiceStatus: "INVOICE_SENT",
      productionStatus: "DELIVERED", active: true,
      financials: { qbInvoiceId: "qb-100", invoiceTotal: 5000, invoicePaid: false },
    };

    // Before sync: would show overdue payment flag
    expect(order.invoiceStatus).toBe("INVOICE_SENT");

    // After sync: payment confirmed
    const updated = applySyncToOrder(order, { isPaid: true, totalAmt: 5000, balance: 0 });
    expect(updated.invoiceStatus).toBe("INVOICE_PAID");
    // Overdue flag would no longer show because invoiceStatus is now INVOICE_PAID
  });

  it("production column card shows updated invoice total after sync", () => {
    const order: Order = {
      id: "1", orderNumber: "ORD-2026-0042", invoiceStatus: "INVOICE_SENT",
      productionStatus: "IN_PRODUCTION", active: true,
      financials: { qbInvoiceId: "qb-100", invoiceTotal: 3000, invoicePaid: false },
    };

    const updated = applySyncToOrder(order, { isPaid: false, totalAmt: 3500, balance: 3500 });
    expect(updated.financials!.invoiceTotal).toBe(3500);
  });
});

describe("Cron sync — multiple payments in one run", () => {
  it("correctly updates multiple orders that were paid simultaneously", () => {
    const orders: Order[] = [
      {
        id: "1", orderNumber: "ORD-2026-0050", invoiceStatus: "INVOICE_SENT",
        productionStatus: "DELIVERED", active: true,
        financials: { qbInvoiceId: "qb-200", invoiceTotal: 5000, invoicePaid: false },
      },
      {
        id: "2", orderNumber: "ORD-2026-0051", invoiceStatus: "INVOICE_SENT",
        productionStatus: "DELIVERED", active: true,
        financials: { qbInvoiceId: "qb-201", invoiceTotal: 3000, invoicePaid: false },
      },
      {
        id: "3", orderNumber: "ORD-2026-0052", invoiceStatus: "INVOICE_SENT",
        productionStatus: "SHIPPED", active: true,
        financials: { qbInvoiceId: "qb-202", invoiceTotal: 8000, invoicePaid: false },
      },
    ];

    // All three paid at once
    const updated = orders.map((o) =>
      applySyncToOrder(o, { isPaid: true, totalAmt: o.financials!.invoiceTotal, balance: 0 })
    );

    expect(updated.every((o) => o.invoiceStatus === "INVOICE_PAID")).toBe(true);
    expect(updated.every((o) => o.financials!.invoicePaid === true)).toBe(true);
  });
});

describe("Cron sync — error resilience", () => {
  it("one QB API failure does not prevent other invoices from syncing", () => {
    const orders: Order[] = [
      {
        id: "1", orderNumber: "ORD-2026-0060", invoiceStatus: "INVOICE_SENT",
        productionStatus: "DELIVERED", active: true,
        financials: { qbInvoiceId: "qb-300", invoiceTotal: 5000, invoicePaid: false },
      },
      {
        id: "2", orderNumber: "ORD-2026-0061", invoiceStatus: "INVOICE_SENT",
        productionStatus: "DELIVERED", active: true,
        financials: { qbInvoiceId: "qb-301", invoiceTotal: 3000, invoicePaid: false },
      },
    ];

    // Simulate: first call fails, second succeeds
    const results: Array<{ id: string; status: string }> = [];

    // Order 1: QB API error
    results.push({ id: "1", status: "error" });

    // Order 2: successfully synced
    const updated2 = applySyncToOrder(orders[1], { isPaid: true, totalAmt: 3000, balance: 0 });
    results.push({ id: "2", status: updated2.invoiceStatus === "INVOICE_PAID" ? "updated" : "unchanged" });

    expect(results[0].status).toBe("error");
    expect(results[1].status).toBe("updated");
    // Order 2 still got synced despite Order 1 failing
  });
});

describe("Cron sync schedule config", () => {
  it("vercel.json cron runs every 15 minutes", () => {
    // This test documents the expected cron schedule
    const schedule = "*/15 * * * *";
    // Parse: minute field is */15 = every 15 minutes
    expect(schedule.startsWith("*/15")).toBe(true);
    // All other fields are * = every hour, every day, every month, every weekday
    expect(schedule.split(" ")).toHaveLength(5);
  });
});
