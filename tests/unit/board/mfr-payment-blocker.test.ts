import { describe, it, expect } from "vitest";
import {
  isMfrPaymentBlocker,
  sortInProductionOrders,
  groupOrdersByStatus,
  type BoardOrder,
} from "@/components/orders/board-utils";

function makeOrder(overrides: Partial<BoardOrder> = {}): BoardOrder {
  return {
    id: "o1",
    orderNumber: "ORD-2026-0001",
    dealName: null,
    dealOwner: null,
    isSample: false,
    orderType: "NEW",
    productionStatus: "IN_PRODUCTION",
    invoiceStatus: "NOT_INVOICED",
    createdAt: "2026-03-01T00:00:00Z",
    inProductionDate: "2026-03-01T00:00:00Z",
    deliveredDate: null,
    invoicedDate: null,
    estimatedShipDate: null,
    specialDeadline: null,
    specialDeadlineNote: null,
    client: { id: "c1", name: "Test" },
    manufacturer: { id: "m1", name: "Mfr" },
    financials: {
      invoiceTotal: 0,
      manufacturerCostTotal: 1000,
      manufacturerAmountPaid: 0,
      manufacturerPaid: false,
    },
    clientActionRequired: false,
    clientActionType: null,
    clientFollowupCount: 0,
    clientNextFollowup: null,
    _count: { lineItems: 1 },
    ...overrides,
  };
}

describe("isMfrPaymentBlocker", () => {
  it("flags IN_PRODUCTION order with $0 paid as blocker", () => {
    expect(isMfrPaymentBlocker(makeOrder())).toBe(true);
  });

  it("does NOT flag IN_PRODUCTION order with partial payment", () => {
    const o = makeOrder({
      financials: {
        invoiceTotal: 0,
        manufacturerCostTotal: 1000,
        manufacturerAmountPaid: 500,
        manufacturerPaid: false,
      },
    });
    expect(isMfrPaymentBlocker(o)).toBe(false);
  });

  it("does NOT flag IN_PRODUCTION order paid in full", () => {
    const o = makeOrder({
      financials: {
        invoiceTotal: 0,
        manufacturerCostTotal: 1000,
        manufacturerAmountPaid: 1000,
        manufacturerPaid: true,
      },
    });
    expect(isMfrPaymentBlocker(o)).toBe(false);
  });

  it("does NOT flag a zero-cost order as blocker (no money owed)", () => {
    const o = makeOrder({
      financials: {
        invoiceTotal: 0,
        manufacturerCostTotal: 0,
        manufacturerAmountPaid: 0,
        manufacturerPaid: false,
      },
    });
    expect(isMfrPaymentBlocker(o)).toBe(false);
  });

  it("does NOT flag unpaid order in SHIPPED (ship has already left)", () => {
    const o = makeOrder({ productionStatus: "SHIPPED" });
    expect(isMfrPaymentBlocker(o)).toBe(false);
  });

  it("does NOT flag unpaid order in DELIVERED", () => {
    const o = makeOrder({ productionStatus: "DELIVERED" });
    expect(isMfrPaymentBlocker(o)).toBe(false);
  });

  it("does NOT flag unpaid order in DESIGN_IN_PROGRESS (too early)", () => {
    const o = makeOrder({ productionStatus: "DESIGN_IN_PROGRESS" });
    expect(isMfrPaymentBlocker(o)).toBe(false);
  });

  it("does NOT flag order without financials", () => {
    const o = makeOrder({ financials: null });
    expect(isMfrPaymentBlocker(o)).toBe(false);
  });
});

describe("sortInProductionOrders", () => {
  it("puts blockers at the top of the list", () => {
    const orders = [
      makeOrder({ id: "paid", financials: { invoiceTotal: 0, manufacturerCostTotal: 1000, manufacturerAmountPaid: 1000, manufacturerPaid: true } }),
      makeOrder({ id: "partial", financials: { invoiceTotal: 0, manufacturerCostTotal: 2000, manufacturerAmountPaid: 1000, manufacturerPaid: false } }),
      makeOrder({ id: "blocker", financials: { invoiceTotal: 0, manufacturerCostTotal: 500, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
    ];
    const sorted = sortInProductionOrders(orders);
    expect(sorted[0].id).toBe("blocker");
  });

  it("sorts multiple blockers by manufacturer cost descending (most at risk first)", () => {
    const orders = [
      makeOrder({ id: "small", financials: { invoiceTotal: 0, manufacturerCostTotal: 500, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
      makeOrder({ id: "huge", financials: { invoiceTotal: 0, manufacturerCostTotal: 10000, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
      makeOrder({ id: "medium", financials: { invoiceTotal: 0, manufacturerCostTotal: 3000, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
    ];
    const sorted = sortInProductionOrders(orders);
    expect(sorted.map((o) => o.id)).toEqual(["huge", "medium", "small"]);
  });

  it("preserves non-blocker order among themselves (stable within group)", () => {
    const orders = [
      makeOrder({ id: "a", financials: { invoiceTotal: 0, manufacturerCostTotal: 1000, manufacturerAmountPaid: 500, manufacturerPaid: false } }),
      makeOrder({ id: "b", financials: { invoiceTotal: 0, manufacturerCostTotal: 1000, manufacturerAmountPaid: 1000, manufacturerPaid: true } }),
      makeOrder({ id: "c", financials: { invoiceTotal: 0, manufacturerCostTotal: 1000, manufacturerAmountPaid: 500, manufacturerPaid: false } }),
    ];
    const sorted = sortInProductionOrders(orders);
    expect(sorted.map((o) => o.id)).toEqual(["a", "b", "c"]);
  });

  it("returns a new array without mutating the input", () => {
    const orders = [
      makeOrder({ id: "paid", financials: { invoiceTotal: 0, manufacturerCostTotal: 1000, manufacturerAmountPaid: 1000, manufacturerPaid: true } }),
      makeOrder({ id: "blocker", financials: { invoiceTotal: 0, manufacturerCostTotal: 500, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
    ];
    const inputOrder = orders.map((o) => o.id);
    sortInProductionOrders(orders);
    expect(orders.map((o) => o.id)).toEqual(inputOrder);
  });

  it("handles empty input", () => {
    expect(sortInProductionOrders([])).toEqual([]);
  });
});

describe("groupOrdersByStatus auto-sorts the IN_PRODUCTION column", () => {
  it("blockers surface first in IN_PRODUCTION after grouping", () => {
    const orders = [
      makeOrder({ id: "paid", financials: { invoiceTotal: 0, manufacturerCostTotal: 1000, manufacturerAmountPaid: 1000, manufacturerPaid: true } }),
      makeOrder({ id: "partial", financials: { invoiceTotal: 0, manufacturerCostTotal: 2000, manufacturerAmountPaid: 1000, manufacturerPaid: false } }),
      makeOrder({ id: "blocker", financials: { invoiceTotal: 0, manufacturerCostTotal: 3000, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
    ];
    const groups = groupOrdersByStatus(orders);
    expect(groups["IN_PRODUCTION"][0].id).toBe("blocker");
  });

  it("MANUFACTURER_PAID orders merged into IN_PRODUCTION are also considered — they are never blockers", () => {
    const orders = [
      makeOrder({
        id: "mfr-paid",
        productionStatus: "MANUFACTURER_PAID",
        financials: { invoiceTotal: 0, manufacturerCostTotal: 1000, manufacturerAmountPaid: 0, manufacturerPaid: false },
      }),
      makeOrder({
        id: "real-blocker",
        productionStatus: "IN_PRODUCTION",
        financials: { invoiceTotal: 0, manufacturerCostTotal: 500, manufacturerAmountPaid: 0, manufacturerPaid: false },
      }),
    ];
    const groups = groupOrdersByStatus(orders);
    // MANUFACTURER_PAID has $0 paid but shouldn't flag — its stage isn't IN_PRODUCTION
    expect(isMfrPaymentBlocker(orders[0])).toBe(false);
    // Real IN_PRODUCTION blocker surfaces first
    expect(groups["IN_PRODUCTION"][0].id).toBe("real-blocker");
  });

  it("no-op when only one IN_PRODUCTION order exists", () => {
    const orders = [makeOrder({ id: "solo" })];
    const groups = groupOrdersByStatus(orders);
    expect(groups["IN_PRODUCTION"]).toHaveLength(1);
    expect(groups["IN_PRODUCTION"][0].id).toBe("solo");
  });
});
