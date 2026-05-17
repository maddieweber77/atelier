import { describe, it, expect } from "vitest";

/**
 * Tests for voided invoice handling in overdue payment logic.
 * When an invoice is voided in QuickBooks, the total gets set to $0.
 * These orders should NOT show as "payment overdue" on the board or dashboard.
 */

interface DashboardOrder {
  id: string;
  productionStatus: string;
  invoiceStatus: string;
  deliveredDate: string | null;
  financials: { invoiceTotal: number } | null;
  client: { name: string };
}

/**
 * Simulates the dashboard action items logic for UNPAID_DELIVERED.
 * Mirrors GET /api/dashboard route.ts lines 149-160.
 */
function isUnpaidDelivered(order: DashboardOrder): boolean {
  if (order.productionStatus !== "DELIVERED" || !order.deliveredDate) return false;
  const invoiceTotal = order.financials?.invoiceTotal || 0;
  if (invoiceTotal <= 0) return false;
  return order.invoiceStatus === "INVOICE_SENT" || order.invoiceStatus === "INVOICE_OVERDUE";
}

const baseOrder: DashboardOrder = {
  id: "order-1",
  productionStatus: "DELIVERED",
  invoiceStatus: "INVOICE_SENT",
  deliveredDate: "2025-07-21T00:00:00Z",
  financials: { invoiceTotal: 3500 },
  client: { name: "Ponte Vedra Inn & Club" },
};

describe("Voided invoice should not trigger payment overdue", () => {
  it("flags a normal unpaid delivered order as overdue", () => {
    expect(isUnpaidDelivered(baseOrder)).toBe(true);
  });

  it("does NOT flag order with voided invoice ($0 total) as overdue", () => {
    const voided = { ...baseOrder, financials: { invoiceTotal: 0 } };
    expect(isUnpaidDelivered(voided)).toBe(false);
  });

  it("does NOT flag order with negative invoice total as overdue", () => {
    const negative = { ...baseOrder, financials: { invoiceTotal: -100 } };
    expect(isUnpaidDelivered(negative)).toBe(false);
  });

  it("does NOT flag order with null financials as overdue", () => {
    const noFinancials = { ...baseOrder, financials: null };
    expect(isUnpaidDelivered(noFinancials)).toBe(false);
  });

  it("does NOT flag INVOICE_PAID orders regardless of total", () => {
    const paid = { ...baseOrder, invoiceStatus: "INVOICE_PAID" };
    expect(isUnpaidDelivered(paid)).toBe(false);
  });

  it("does NOT flag INVOICE_CANCELLED orders", () => {
    const cancelled = { ...baseOrder, invoiceStatus: "INVOICE_CANCELLED" };
    expect(isUnpaidDelivered(cancelled)).toBe(false);
  });

  it("does NOT flag non-DELIVERED orders", () => {
    const inProd = { ...baseOrder, productionStatus: "IN_PRODUCTION" };
    expect(isUnpaidDelivered(inProd)).toBe(false);
  });

  it("does NOT flag orders with no delivery date", () => {
    const noDate = { ...baseOrder, deliveredDate: null };
    expect(isUnpaidDelivered(noDate)).toBe(false);
  });

  it("flags INVOICE_OVERDUE with real total as overdue", () => {
    const overdue = { ...baseOrder, invoiceStatus: "INVOICE_OVERDUE" };
    expect(isUnpaidDelivered(overdue)).toBe(true);
  });

  it("does NOT flag INVOICE_OVERDUE with $0 total (voided)", () => {
    const voidedOverdue = {
      ...baseOrder,
      invoiceStatus: "INVOICE_OVERDUE",
      financials: { invoiceTotal: 0 },
    };
    expect(isUnpaidDelivered(voidedOverdue)).toBe(false);
  });
});
