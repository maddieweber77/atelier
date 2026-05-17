import { describe, it, expect } from "vitest";

/**
 * Integration tests for the dashboard revenue breakdown.
 * Tests how the new/recurring split integrates with the rest of
 * the dashboard summary data.
 */

interface Order {
  id: string;
  clientId: string;
  invoiceTotal: number;
  invoiceDate: Date;
  invoiceStatus: string;
}

interface DashboardSummary {
  ytdTotal: number;
  ytdCollected: number;
  ytdNewRevenue: number;
  ytdRecurringRevenue: number;
}

/** Mirrors the full dashboard calculation */
function calculateDashboardSummary(allOrders: Order[]): DashboardSummary {
  const yearStart = new Date(new Date().getFullYear(), 0, 1);

  const ytdOrders = allOrders.filter(
    (o) => o.invoiceStatus !== "NOT_INVOICED" &&
      o.invoiceStatus !== "INVOICE_DRAFTED" &&
      o.invoiceStatus !== "INVOICE_CANCELLED" &&
      o.invoiceDate >= yearStart
  );

  const invoicedOrders = allOrders.filter(
    (o) => o.invoiceStatus !== "NOT_INVOICED" &&
      o.invoiceStatus !== "INVOICE_DRAFTED" &&
      o.invoiceStatus !== "INVOICE_CANCELLED"
  );

  const ytdTotal = ytdOrders.reduce((s, o) => s + o.invoiceTotal, 0);
  const ytdCollected = ytdOrders
    .filter((o) => o.invoiceStatus === "INVOICE_PAID")
    .reduce((s, o) => s + o.invoiceTotal, 0);

  // Client first invoice map
  const clientFirstInvoice = new Map<string, Date>();
  for (const o of invoicedOrders) {
    const existing = clientFirstInvoice.get(o.clientId);
    if (!existing || o.invoiceDate < existing) {
      clientFirstInvoice.set(o.clientId, o.invoiceDate);
    }
  }

  let ytdNewRevenue = 0;
  let ytdRecurringRevenue = 0;
  for (const o of ytdOrders) {
    const firstDate = clientFirstInvoice.get(o.clientId);
    if (firstDate && o.invoiceDate.getTime() > firstDate.getTime()) {
      ytdRecurringRevenue += o.invoiceTotal;
    } else {
      ytdNewRevenue += o.invoiceTotal;
    }
  }

  return { ytdTotal, ytdCollected, ytdNewRevenue, ytdRecurringRevenue };
}

describe("Dashboard revenue breakdown — consistency checks", () => {
  it("new + recurring always equals ytdTotal", () => {
    const orders: Order[] = [
      { id: "1", clientId: "cA", invoiceTotal: 3000, invoiceDate: new Date("2025-06-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "cA", invoiceTotal: 4000, invoiceDate: new Date("2026-02-01"), invoiceStatus: "INVOICE_SENT" },
      { id: "3", clientId: "cB", invoiceTotal: 5000, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_PAID" },
    ];
    const summary = calculateDashboardSummary(orders);
    expect(summary.ytdNewRevenue + summary.ytdRecurringRevenue).toBe(summary.ytdTotal);
  });

  it("collected is always <= ytdTotal", () => {
    const orders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 5000, invoiceDate: new Date("2026-02-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "c2", invoiceTotal: 3000, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_SENT" },
    ];
    const summary = calculateDashboardSummary(orders);
    expect(summary.ytdCollected).toBeLessThanOrEqual(summary.ytdTotal);
  });

  it("non-invoiced orders are excluded from all revenue calculations", () => {
    const orders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 5000, invoiceDate: new Date("2026-02-01"), invoiceStatus: "NOT_INVOICED" },
      { id: "2", clientId: "c2", invoiceTotal: 3000, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_DRAFTED" },
      { id: "3", clientId: "c3", invoiceTotal: 2000, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_CANCELLED" },
    ];
    const summary = calculateDashboardSummary(orders);
    expect(summary.ytdTotal).toBe(0);
    expect(summary.ytdNewRevenue).toBe(0);
    expect(summary.ytdRecurringRevenue).toBe(0);
  });
});

describe("Dashboard revenue breakdown — realistic scenarios", () => {
  it("start of year with only new clients", () => {
    const orders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 10000, invoiceDate: new Date("2026-01-15"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "c2", invoiceTotal: 8000, invoiceDate: new Date("2026-02-01"), invoiceStatus: "INVOICE_SENT" },
      { id: "3", clientId: "c3", invoiceTotal: 12000, invoiceDate: new Date("2026-02-20"), invoiceStatus: "INVOICE_PAID" },
    ];
    const summary = calculateDashboardSummary(orders);
    expect(summary.ytdNewRevenue).toBe(30000);
    expect(summary.ytdRecurringRevenue).toBe(0);
  });

  it("established business with mostly recurring clients", () => {
    const orders: Order[] = [
      // 2025 history
      { id: "1", clientId: "cA", invoiceTotal: 5000, invoiceDate: new Date("2025-03-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "cB", invoiceTotal: 8000, invoiceDate: new Date("2025-06-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "3", clientId: "cC", invoiceTotal: 3000, invoiceDate: new Date("2025-09-01"), invoiceStatus: "INVOICE_PAID" },
      // 2026 — all repeat clients + one new
      { id: "4", clientId: "cA", invoiceTotal: 5500, invoiceDate: new Date("2026-01-15"), invoiceStatus: "INVOICE_PAID" },
      { id: "5", clientId: "cB", invoiceTotal: 9000, invoiceDate: new Date("2026-02-01"), invoiceStatus: "INVOICE_SENT" },
      { id: "6", clientId: "cC", invoiceTotal: 3200, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_SENT" },
      { id: "7", clientId: "cD", invoiceTotal: 4000, invoiceDate: new Date("2026-03-15"), invoiceStatus: "INVOICE_SENT" }, // NEW client
    ];
    const summary = calculateDashboardSummary(orders);
    expect(summary.ytdRecurringRevenue).toBe(5500 + 9000 + 3200); // 17700
    expect(summary.ytdNewRevenue).toBe(4000); // only Client D
    expect(summary.ytdTotal).toBe(21700);
  });

  it("client that placed first order earlier this year, then reorders later this year", () => {
    const orders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 6000, invoiceDate: new Date("2026-01-10"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "c1", invoiceTotal: 6500, invoiceDate: new Date("2026-03-20"), invoiceStatus: "INVOICE_SENT" },
    ];
    const summary = calculateDashboardSummary(orders);
    expect(summary.ytdNewRevenue).toBe(6000); // first order this year
    expect(summary.ytdRecurringRevenue).toBe(6500); // reorder is recurring
  });
});

describe("Dashboard revenue breakdown — pre-2026 orders affect classification", () => {
  it("old client from 2023 returning in 2026 = recurring", () => {
    const orders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 1000, invoiceDate: new Date("2023-04-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "c1", invoiceTotal: 15000, invoiceDate: new Date("2026-02-01"), invoiceStatus: "INVOICE_SENT" },
    ];
    const summary = calculateDashboardSummary(orders);
    expect(summary.ytdRecurringRevenue).toBe(15000);
    expect(summary.ytdNewRevenue).toBe(0);
  });

  it("pre-YTD orders are not counted in ytdTotal but affect classification", () => {
    const orders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 2000, invoiceDate: new Date("2025-12-15"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "c1", invoiceTotal: 3000, invoiceDate: new Date("2026-01-05"), invoiceStatus: "INVOICE_SENT" },
    ];
    const summary = calculateDashboardSummary(orders);
    expect(summary.ytdTotal).toBe(3000); // only 2026 order
    expect(summary.ytdRecurringRevenue).toBe(3000); // classified as recurring because of 2025 order
    expect(summary.ytdNewRevenue).toBe(0);
  });
});
