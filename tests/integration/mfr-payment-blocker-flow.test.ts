import { describe, it, expect } from "vitest";
import {
  isMfrPaymentBlocker,
  groupOrdersByStatus,
  getMfrPaymentState,
  shouldShowMfrPayment,
  amountOwedToMfr,
  type BoardOrder,
} from "@/components/orders/board-utils";

/**
 * Integration test for the "IN_PRODUCTION + unpaid = BLOCKER" urgency signal.
 *
 * Manufacturers require a deposit before starting. An IN_PRODUCTION order
 * with $0 paid is effectively blocked — the card must (a) render bright red,
 * (b) float to the top of its column so it's the first thing anyone sees.
 */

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
    client: { id: "c1", name: "Test Client" },
    manufacturer: { id: "m1", name: "Test Mfr" },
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

/** Mirrors the card's styling decision tree for the Mfr payment tag. */
function renderTagStyle(order: BoardOrder): {
  visible: boolean;
  severity: "error" | "success" | "warning" | "neutral" | "hidden";
  label: string;
} {
  if (!shouldShowMfrPayment(order.productionStatus) || !order.financials) {
    return { visible: false, severity: "hidden", label: "" };
  }
  const state = getMfrPaymentState(order.financials);
  if (state === "NO_COST") return { visible: false, severity: "hidden", label: "" };
  if (isMfrPaymentBlocker(order)) {
    return { visible: true, severity: "error", label: "Unpaid — BLOCKING" };
  }
  if (state === "PAID_IN_FULL") return { visible: true, severity: "success", label: "Paid in full" };
  if (state === "PARTIAL") return {
    visible: true,
    severity: "warning",
    label: `Partial — ${amountOwedToMfr(order.financials)} owed`,
  };
  return { visible: true, severity: "neutral", label: "Unpaid" };
}

describe("Mfr blocker — red styling", () => {
  it("IN_PRODUCTION + $0 paid → red error tag with BLOCKING label", () => {
    const tag = renderTagStyle(makeOrder());
    expect(tag).toEqual({ visible: true, severity: "error", label: "Unpaid — BLOCKING" });
  });

  it("IN_PRODUCTION + partial payment → amber (warning), not red", () => {
    const o = makeOrder({
      financials: { invoiceTotal: 0, manufacturerCostTotal: 1000, manufacturerAmountPaid: 500, manufacturerPaid: false },
    });
    expect(renderTagStyle(o).severity).toBe("warning");
  });

  it("IN_PRODUCTION + paid in full → green", () => {
    const o = makeOrder({
      financials: { invoiceTotal: 0, manufacturerCostTotal: 1000, manufacturerAmountPaid: 1000, manufacturerPaid: true },
    });
    expect(renderTagStyle(o).severity).toBe("success");
  });

  it("SHIPPED + $0 paid → neutral gray (the ship left; not a production blocker anymore)", () => {
    const o = makeOrder({ productionStatus: "SHIPPED" });
    expect(renderTagStyle(o).severity).toBe("neutral");
    expect(renderTagStyle(o).label).toBe("Unpaid");
  });

  it("DELIVERED + $0 paid → neutral gray (past the production phase)", () => {
    const o = makeOrder({ productionStatus: "DELIVERED" });
    expect(renderTagStyle(o).severity).toBe("neutral");
  });

  it("DESIGN_IN_PROGRESS + $0 paid → tag hidden (before payment window)", () => {
    const o = makeOrder({ productionStatus: "DESIGN_IN_PROGRESS" });
    expect(renderTagStyle(o).visible).toBe(false);
  });

  it("zero-cost IN_PRODUCTION order → tag hidden (nothing to pay)", () => {
    const o = makeOrder({
      financials: { invoiceTotal: 0, manufacturerCostTotal: 0, manufacturerAmountPaid: 0, manufacturerPaid: false },
    });
    expect(renderTagStyle(o).visible).toBe(false);
    expect(isMfrPaymentBlocker(o)).toBe(false);
  });
});

describe("Mfr blocker — surfaces to top of IN_PRODUCTION column", () => {
  it("all-red orders appear before all-green orders in the grouped column", () => {
    const orders = [
      makeOrder({ id: "g1", financials: { invoiceTotal: 0, manufacturerCostTotal: 500, manufacturerAmountPaid: 500, manufacturerPaid: true } }),
      makeOrder({ id: "g2", financials: { invoiceTotal: 0, manufacturerCostTotal: 800, manufacturerAmountPaid: 800, manufacturerPaid: true } }),
      makeOrder({ id: "r1", financials: { invoiceTotal: 0, manufacturerCostTotal: 1200, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
      makeOrder({ id: "r2", financials: { invoiceTotal: 0, manufacturerCostTotal: 900, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
    ];
    const col = groupOrdersByStatus(orders)["IN_PRODUCTION"];
    // both blockers before both paid
    expect(col.slice(0, 2).map((o) => o.id).sort()).toEqual(["r1", "r2"]);
    expect(col.slice(2).map((o) => o.id).sort()).toEqual(["g1", "g2"]);
  });

  it("largest-cost blocker appears first (highest capital risk)", () => {
    const orders = [
      makeOrder({ id: "small", financials: { invoiceTotal: 0, manufacturerCostTotal: 300, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
      makeOrder({ id: "big", financials: { invoiceTotal: 0, manufacturerCostTotal: 8000, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
      makeOrder({ id: "medium", financials: { invoiceTotal: 0, manufacturerCostTotal: 2000, manufacturerAmountPaid: 0, manufacturerPaid: false } }),
    ];
    const col = groupOrdersByStatus(orders)["IN_PRODUCTION"];
    expect(col.map((o) => o.id)).toEqual(["big", "medium", "small"]);
  });

  it("moving an order from DESIGN to IN_PRODUCTION automatically classifies it as a blocker if unpaid", () => {
    let order = makeOrder({ id: "o1", productionStatus: "DESIGN_IN_PROGRESS" });
    expect(isMfrPaymentBlocker(order)).toBe(false);
    order = { ...order, productionStatus: "IN_PRODUCTION" };
    expect(isMfrPaymentBlocker(order)).toBe(true);
    expect(renderTagStyle(order).severity).toBe("error");
  });

  it("paying the deposit removes the blocker status immediately", () => {
    let order = makeOrder();
    expect(renderTagStyle(order).severity).toBe("error");
    order = { ...order, financials: { ...order.financials!, manufacturerAmountPaid: 500 } };
    expect(renderTagStyle(order).severity).toBe("warning"); // partial
  });

  it("SHIPPED + unpaid does NOT jump to the top (only IN_PRODUCTION blockers sort)", () => {
    const orders = [
      makeOrder({
        id: "shipped-unpaid",
        productionStatus: "SHIPPED",
        financials: { invoiceTotal: 0, manufacturerCostTotal: 1000, manufacturerAmountPaid: 0, manufacturerPaid: false },
      }),
    ];
    const groups = groupOrdersByStatus(orders);
    expect(groups["IN_PRODUCTION"]).toEqual([]);
    // Landed in SHIPPED column, no special sorting applied there
    expect(groups["SHIPPED"][0].id).toBe("shipped-unpaid");
  });
});

describe("Mfr blocker — interaction with delivered-unpaid signal", () => {
  it("the two signals live in different columns and never collide", () => {
    const orders = [
      makeOrder({
        id: "delivered-unpaid-invoice",
        productionStatus: "DELIVERED",
        invoiceStatus: "INVOICE_OVERDUE",
        deliveredDate: "2026-03-01T00:00:00Z",
        financials: { invoiceTotal: 5000, manufacturerCostTotal: 1000, manufacturerAmountPaid: 1000, manufacturerPaid: true },
      }),
      makeOrder({
        id: "production-blocker",
        productionStatus: "IN_PRODUCTION",
        financials: { invoiceTotal: 0, manufacturerCostTotal: 2000, manufacturerAmountPaid: 0, manufacturerPaid: false },
      }),
    ];
    const groups = groupOrdersByStatus(orders);
    expect(groups["IN_PRODUCTION"][0].id).toBe("production-blocker");
    expect(groups["DELIVERED"][0].id).toBe("delivered-unpaid-invoice");
  });
});
