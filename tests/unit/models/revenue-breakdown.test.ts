import { describe, it, expect } from "vitest";

/**
 * Tests for the new vs recurring revenue classification logic.
 *
 * The rule: if a client has an earlier invoiced order, any subsequent
 * order from that client is "recurring revenue." Otherwise it's "new revenue."
 */

interface Order {
  id: string;
  clientId: string;
  invoiceTotal: number;
  invoiceDate: Date;
  invoiceStatus: string;
}

const INVOICED_STATUSES = ["INVOICE_SENT", "INVOICE_OVERDUE", "INVOICE_PAID"];

/** Mirrors the dashboard API logic for classifying revenue */
function classifyRevenue(
  ytdOrders: Order[],
  allInvoicedOrders: Order[]
): { newRevenue: number; recurringRevenue: number } {
  // Find each client's earliest invoice date across ALL history
  const clientFirstInvoice = new Map<string, Date>();
  for (const o of allInvoicedOrders) {
    const existing = clientFirstInvoice.get(o.clientId);
    if (!existing || o.invoiceDate < existing) {
      clientFirstInvoice.set(o.clientId, o.invoiceDate);
    }
  }

  let newRevenue = 0;
  let recurringRevenue = 0;

  for (const o of ytdOrders) {
    const firstDate = clientFirstInvoice.get(o.clientId);
    if (firstDate && o.invoiceDate.getTime() > firstDate.getTime()) {
      recurringRevenue += o.invoiceTotal;
    } else {
      newRevenue += o.invoiceTotal;
    }
  }

  return { newRevenue, recurringRevenue };
}

describe("Revenue classification — basic cases", () => {
  it("single order from new client = all new revenue", () => {
    const orders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 5000, invoiceDate: new Date("2026-02-01"), invoiceStatus: "INVOICE_SENT" },
    ];
    const result = classifyRevenue(orders, orders);
    expect(result.newRevenue).toBe(5000);
    expect(result.recurringRevenue).toBe(0);
  });

  it("second order from same client = recurring revenue", () => {
    const allOrders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 5000, invoiceDate: new Date("2025-06-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "c1", invoiceTotal: 3000, invoiceDate: new Date("2026-02-01"), invoiceStatus: "INVOICE_SENT" },
    ];
    const ytd = [allOrders[1]]; // only 2026 order
    const result = classifyRevenue(ytd, allOrders);
    expect(result.newRevenue).toBe(0);
    expect(result.recurringRevenue).toBe(3000);
  });

  it("two different clients, both first orders = all new", () => {
    const orders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 5000, invoiceDate: new Date("2026-01-15"), invoiceStatus: "INVOICE_SENT" },
      { id: "2", clientId: "c2", invoiceTotal: 3000, invoiceDate: new Date("2026-02-01"), invoiceStatus: "INVOICE_SENT" },
    ];
    const result = classifyRevenue(orders, orders);
    expect(result.newRevenue).toBe(8000);
    expect(result.recurringRevenue).toBe(0);
  });

  it("mix of new and recurring clients", () => {
    const allOrders: Order[] = [
      // Client A — has 2025 order (historical)
      { id: "1", clientId: "cA", invoiceTotal: 4000, invoiceDate: new Date("2025-09-01"), invoiceStatus: "INVOICE_PAID" },
      // Client A — 2026 reorder (recurring)
      { id: "2", clientId: "cA", invoiceTotal: 4500, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_SENT" },
      // Client B — first ever order (new)
      { id: "3", clientId: "cB", invoiceTotal: 7000, invoiceDate: new Date("2026-02-15"), invoiceStatus: "INVOICE_SENT" },
    ];
    const ytd = allOrders.filter((o) => o.invoiceDate >= new Date("2026-01-01"));
    const result = classifyRevenue(ytd, allOrders);
    expect(result.recurringRevenue).toBe(4500); // Client A's 2026 order
    expect(result.newRevenue).toBe(7000); // Client B's first order
  });
});

describe("Revenue classification — edge cases", () => {
  it("empty orders = zero revenue", () => {
    const result = classifyRevenue([], []);
    expect(result.newRevenue).toBe(0);
    expect(result.recurringRevenue).toBe(0);
  });

  it("client with two orders on the same day — first is new, second is recurring? No, same date = both new", () => {
    const orders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 5000, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_SENT" },
      { id: "2", clientId: "c1", invoiceTotal: 3000, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_SENT" },
    ];
    const result = classifyRevenue(orders, orders);
    // Both have the same date as the "first" invoice, so neither is strictly after
    // They're both classified as new (same timestamp)
    expect(result.newRevenue).toBe(8000);
    expect(result.recurringRevenue).toBe(0);
  });

  it("client's first order is from a previous year — YTD order is recurring", () => {
    const allOrders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 2000, invoiceDate: new Date("2024-05-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "c1", invoiceTotal: 6000, invoiceDate: new Date("2026-01-15"), invoiceStatus: "INVOICE_SENT" },
    ];
    const ytd = [allOrders[1]];
    const result = classifyRevenue(ytd, allOrders);
    expect(result.recurringRevenue).toBe(6000);
    expect(result.newRevenue).toBe(0);
  });

  it("client with three orders — first is new, second and third are recurring", () => {
    const allOrders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 1000, invoiceDate: new Date("2026-01-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "c1", invoiceTotal: 2000, invoiceDate: new Date("2026-02-01"), invoiceStatus: "INVOICE_SENT" },
      { id: "3", clientId: "c1", invoiceTotal: 3000, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_SENT" },
    ];
    const result = classifyRevenue(allOrders, allOrders);
    expect(result.newRevenue).toBe(1000); // first order
    expect(result.recurringRevenue).toBe(5000); // second + third
  });

  it("zero-amount orders don't affect totals", () => {
    const allOrders: Order[] = [
      { id: "1", clientId: "c1", invoiceTotal: 0, invoiceDate: new Date("2025-06-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "c1", invoiceTotal: 5000, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_SENT" },
    ];
    const ytd = [allOrders[1]];
    const result = classifyRevenue(ytd, allOrders);
    expect(result.recurringRevenue).toBe(5000); // still recurring — client ordered before
    expect(result.newRevenue).toBe(0);
  });

  it("new + recurring always sum to ytdTotal", () => {
    const allOrders: Order[] = [
      { id: "1", clientId: "cA", invoiceTotal: 4000, invoiceDate: new Date("2025-09-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "cA", invoiceTotal: 4500, invoiceDate: new Date("2026-03-01"), invoiceStatus: "INVOICE_SENT" },
      { id: "3", clientId: "cB", invoiceTotal: 7000, invoiceDate: new Date("2026-02-15"), invoiceStatus: "INVOICE_SENT" },
      { id: "4", clientId: "cC", invoiceTotal: 2000, invoiceDate: new Date("2026-01-20"), invoiceStatus: "INVOICE_PAID" },
      { id: "5", clientId: "cC", invoiceTotal: 3000, invoiceDate: new Date("2026-03-10"), invoiceStatus: "INVOICE_SENT" },
    ];
    const ytd = allOrders.filter((o) => o.invoiceDate >= new Date("2026-01-01"));
    const ytdTotal = ytd.reduce((sum, o) => sum + o.invoiceTotal, 0);
    const result = classifyRevenue(ytd, allOrders);
    expect(result.newRevenue + result.recurringRevenue).toBe(ytdTotal);
  });
});

describe("Revenue classification — multiple clients scenario", () => {
  it("handles 5 clients with mixed history correctly", () => {
    const allOrders: Order[] = [
      // Client A: ordered in 2025, reordering in 2026 → recurring
      { id: "1", clientId: "cA", invoiceTotal: 3000, invoiceDate: new Date("2025-03-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "2", clientId: "cA", invoiceTotal: 3500, invoiceDate: new Date("2026-02-01"), invoiceStatus: "INVOICE_SENT" },

      // Client B: brand new in 2026 → new
      { id: "3", clientId: "cB", invoiceTotal: 8000, invoiceDate: new Date("2026-01-15"), invoiceStatus: "INVOICE_PAID" },

      // Client C: two orders in 2026, first is new, second is recurring
      { id: "4", clientId: "cC", invoiceTotal: 2000, invoiceDate: new Date("2026-01-10"), invoiceStatus: "INVOICE_PAID" },
      { id: "5", clientId: "cC", invoiceTotal: 2500, invoiceDate: new Date("2026-03-20"), invoiceStatus: "INVOICE_SENT" },

      // Client D: ordered in 2024, back again → recurring
      { id: "6", clientId: "cD", invoiceTotal: 5000, invoiceDate: new Date("2024-11-01"), invoiceStatus: "INVOICE_PAID" },
      { id: "7", clientId: "cD", invoiceTotal: 6000, invoiceDate: new Date("2026-02-28"), invoiceStatus: "INVOICE_SENT" },

      // Client E: only pre-2026 orders, nothing in YTD → not counted
      { id: "8", clientId: "cE", invoiceTotal: 1000, invoiceDate: new Date("2025-06-01"), invoiceStatus: "INVOICE_PAID" },
    ];

    const ytd = allOrders.filter((o) => o.invoiceDate >= new Date("2026-01-01"));
    const result = classifyRevenue(ytd, allOrders);

    // New: Client B ($8000) + Client C's first order ($2000) = $10000
    expect(result.newRevenue).toBe(10000);
    // Recurring: Client A ($3500) + Client C's second ($2500) + Client D ($6000) = $12000
    expect(result.recurringRevenue).toBe(12000);
  });
});
