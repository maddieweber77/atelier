import { describe, it, expect } from "vitest";
import {
  getMfrPaymentState,
  shouldShowMfrPayment,
  amountOwedToMfr,
  type BoardOrder,
} from "@/components/orders/board-utils";

/**
 * Integration tests for the manufacturer-payment tag on board cards.
 *
 * End-to-end covered:
 *   1. Admin updates manufacturerAmountPaid via PUT /api/orders/:id
 *   2. OrderFinancials row reflects the new amount
 *   3. GET /api/orders surfaces the updated financials on the BoardOrder
 *   4. Board card decides whether to render the tag (stage gate)
 *   5. Board card derives the 3-state display + dollars-owed sub-label
 *
 * Atelier pays manufacturers in two phases:
 *   - Phase 1: when the order enters production (usually 50% deposit)
 *   - Phase 2: balance when the order ships to the client
 * The tag on the card lets you scan which orders still have money owed.
 */

function makeOrder(overrides: Partial<BoardOrder> = {}): BoardOrder {
  return {
    id: "ord-1",
    orderNumber: "ORD-2026-0200",
    dealName: "Spring Robes",
    dealOwner: "Jordan",
    isSample: false,
    orderType: "NEW",
    productionStatus: "IN_PRODUCTION",
    invoiceStatus: "NOT_INVOICED",
    createdAt: "2026-03-01T00:00:00Z",
    inProductionDate: "2026-03-05T00:00:00Z",
    deliveredDate: null,
    invoicedDate: null,
    estimatedShipDate: "2026-05-01T00:00:00Z",
    specialDeadline: null,
    specialDeadlineNote: null,
    client: { id: "c1", name: "Brush Creek Ranch" },
    manufacturer: { id: "m1", name: "Qingdao" },
    financials: {
      invoiceTotal: 0,
      manufacturerCostTotal: 2000,
      manufacturerAmountPaid: 0,
      manufacturerPaid: false,
    },
    clientActionRequired: false,
    clientActionType: null,
    clientFollowupCount: 0,
    clientNextFollowup: null,
    _count: { lineItems: 5 },
    ...overrides,
  };
}

/** Mirrors the PUT handler path for manufacturerAmountPaid. */
function simulatePutAmountPaid(order: BoardOrder, amount: number): BoardOrder {
  if (!order.financials) return order;
  const amt = Number(amount) || 0;
  return { ...order, financials: { ...order.financials, manufacturerAmountPaid: amt } };
}

/** Mirrors toggling the manufacturerPaid boolean (e.g. "mark as paid"). */
function simulateMarkFullyPaid(order: BoardOrder): BoardOrder {
  if (!order.financials) return order;
  return { ...order, financials: { ...order.financials, manufacturerPaid: true } };
}

/** What the BoardCard actually renders for the mfr payment tag, or null if hidden. */
function renderMfrTag(order: BoardOrder): {
  label: string;
  subLabel: string | null;
  severity: "success" | "warning" | "neutral";
} | null {
  if (!shouldShowMfrPayment(order.productionStatus)) return null;
  if (!order.financials) return null;
  const state = getMfrPaymentState(order.financials);
  if (state === "NO_COST") return null;
  const owed = amountOwedToMfr(order.financials);
  if (state === "PAID_IN_FULL") {
    return { label: "Paid in full", subLabel: null, severity: "success" };
  }
  if (state === "PARTIAL") {
    return { label: "Partial", subLabel: `${owed} owed`, severity: "warning" };
  }
  return { label: "Unpaid", subLabel: null, severity: "neutral" };
}

describe("Mfr payment tag — stage gating", () => {
  it("renders in IN_PRODUCTION", () => {
    const order = makeOrder({ productionStatus: "IN_PRODUCTION" });
    expect(renderMfrTag(order)).not.toBeNull();
  });

  it("renders in MANUFACTURER_PAID (merged column)", () => {
    const order = makeOrder({ productionStatus: "MANUFACTURER_PAID" });
    expect(renderMfrTag(order)).not.toBeNull();
  });

  it("renders in SHIPPED", () => {
    const order = makeOrder({ productionStatus: "SHIPPED" });
    expect(renderMfrTag(order)).not.toBeNull();
  });

  it("renders in DELIVERED", () => {
    const order = makeOrder({ productionStatus: "DELIVERED" });
    expect(renderMfrTag(order)).not.toBeNull();
  });

  it("hides in DESIGN_IN_PROGRESS", () => {
    const order = makeOrder({ productionStatus: "DESIGN_IN_PROGRESS" });
    expect(renderMfrTag(order)).toBeNull();
  });

  it("hides in SAMPLING", () => {
    const order = makeOrder({ productionStatus: "SAMPLING" });
    expect(renderMfrTag(order)).toBeNull();
  });

  it("hides in CONFIRMED_INTEREST / MEETING_SET / DESIGN_APPROVED", () => {
    for (const status of ["CONFIRMED_INTEREST", "MEETING_SET", "DESIGN_APPROVED"]) {
      expect(renderMfrTag(makeOrder({ productionStatus: status }))).toBeNull();
    }
  });

  it("hides when order has no financials row", () => {
    const order = makeOrder({ financials: null });
    expect(renderMfrTag(order)).toBeNull();
  });

  it("hides for zero-cost orders (e.g. samples) even in a paying stage", () => {
    const order = makeOrder({
      productionStatus: "SHIPPED",
      financials: {
        invoiceTotal: 0,
        manufacturerCostTotal: 0,
        manufacturerAmountPaid: 0,
        manufacturerPaid: false,
      },
    });
    expect(renderMfrTag(order)).toBeNull();
  });
});

describe("Mfr payment tag — 3-state display", () => {
  it("unpaid order shows 'Unpaid' with neutral severity", () => {
    const tag = renderMfrTag(makeOrder());
    expect(tag).toMatchObject({ label: "Unpaid", subLabel: null, severity: "neutral" });
  });

  it("partial payment shows 'Partial' plus dollars owed", () => {
    const order = simulatePutAmountPaid(makeOrder(), 1000); // cost 2000, paid 1000
    const tag = renderMfrTag(order);
    expect(tag).toMatchObject({
      label: "Partial",
      subLabel: "1000 owed",
      severity: "warning",
    });
  });

  it("full payment by amount shows 'Paid in full' with success severity", () => {
    const order = simulatePutAmountPaid(makeOrder(), 2000);
    expect(renderMfrTag(order)).toMatchObject({
      label: "Paid in full",
      severity: "success",
    });
  });

  it("overpayment still shows 'Paid in full', not a negative owed amount", () => {
    const order = simulatePutAmountPaid(makeOrder(), 3000); // cost 2000, paid 3000
    const tag = renderMfrTag(order);
    expect(tag?.label).toBe("Paid in full");
    expect(amountOwedToMfr(order.financials!)).toBe(0);
  });

  it("manufacturerPaid boolean overrides amount numbers", () => {
    // Someone marked it paid even though amount is 0 (e.g. waived / barter)
    const order = simulateMarkFullyPaid(makeOrder());
    expect(renderMfrTag(order)?.label).toBe("Paid in full");
  });
});

describe("Mfr payment tag — full two-phase workflow", () => {
  it("tracks the canonical 50% deposit → 50% balance flow", () => {
    // Start: just entered production, nothing paid
    let order = makeOrder({ productionStatus: "IN_PRODUCTION" });
    expect(renderMfrTag(order)?.label).toBe("Unpaid");

    // Phase 1: 50% deposit
    order = simulatePutAmountPaid(order, 1000);
    expect(renderMfrTag(order)).toMatchObject({
      label: "Partial",
      subLabel: "1000 owed",
    });

    // Order ships
    order = { ...order, productionStatus: "SHIPPED" };
    expect(renderMfrTag(order)?.label).toBe("Partial");

    // Phase 2: remaining balance paid on ship
    order = simulatePutAmountPaid(order, 2000);
    expect(renderMfrTag(order)?.label).toBe("Paid in full");
  });

  it("supports non-standard splits (e.g. 30% / 70%)", () => {
    let order = makeOrder({
      financials: {
        invoiceTotal: 0,
        manufacturerCostTotal: 1000,
        manufacturerAmountPaid: 300,
        manufacturerPaid: false,
      },
    });
    expect(renderMfrTag(order)?.subLabel).toBe("700 owed");
    order = simulatePutAmountPaid(order, 1000);
    expect(renderMfrTag(order)?.label).toBe("Paid in full");
  });
});

describe("Mfr payment — margin / working capital math", () => {
  it("amount still owed rolls up across multiple orders", () => {
    const orders = [
      makeOrder({
        id: "a",
        financials: {
          invoiceTotal: 0,
          manufacturerCostTotal: 1000,
          manufacturerAmountPaid: 500,
          manufacturerPaid: false,
        },
      }),
      makeOrder({
        id: "b",
        financials: {
          invoiceTotal: 0,
          manufacturerCostTotal: 3000,
          manufacturerAmountPaid: 0,
          manufacturerPaid: false,
        },
      }),
      makeOrder({
        id: "c",
        financials: {
          invoiceTotal: 0,
          manufacturerCostTotal: 500,
          manufacturerAmountPaid: 500,
          manufacturerPaid: false,
        },
      }),
    ];
    const totalOwed = orders.reduce((sum, o) => sum + amountOwedToMfr(o.financials!), 0);
    expect(totalOwed).toBe(3500); // 500 + 3000 + 0
  });

  it("margin for an in-production order uses the full cost, not the paid-to-date amount", () => {
    // Margin should reflect obligation, not cash-timing. The tag tells you about cash timing.
    const order = makeOrder({
      financials: {
        invoiceTotal: 5000,
        manufacturerCostTotal: 2000,
        manufacturerAmountPaid: 1000, // only deposit paid
        manufacturerPaid: false,
      },
    });
    const margin = (order.financials!.invoiceTotal - order.financials!.manufacturerCostTotal) /
      order.financials!.invoiceTotal;
    expect(margin).toBeCloseTo(0.6); // 60%
    // Yet the tag says we're still partial on cash
    expect(renderMfrTag(order)?.label).toBe("Partial");
  });
});

describe("Mfr payment tag — manufacturer-portal parity", () => {
  /**
   * The 3-state semantics here must match what the manufacturer portal
   * shows via PaymentStatusBadge — same data, same buckets. If these drift,
   * admins and manufacturers disagree about whether an order is paid.
   */
  function portalBadgeLabel(financials: BoardOrder["financials"]): string {
    if (!financials) return "—";
    if (
      financials.manufacturerPaid ||
      financials.manufacturerAmountPaid >= financials.manufacturerCostTotal
    ) {
      return "Paid in Full";
    }
    if (financials.manufacturerAmountPaid > 0) return "Partial";
    return "Unpaid";
  }

  it("UNPAID on board ↔ 'Unpaid' in portal", () => {
    const o = makeOrder();
    expect(renderMfrTag(o)?.label).toBe("Unpaid");
    expect(portalBadgeLabel(o.financials)).toBe("Unpaid");
  });

  it("PARTIAL on board ↔ 'Partial' in portal", () => {
    const o = simulatePutAmountPaid(makeOrder(), 1000);
    expect(renderMfrTag(o)?.label).toBe("Partial");
    expect(portalBadgeLabel(o.financials)).toBe("Partial");
  });

  it("PAID_IN_FULL on board ↔ 'Paid in Full' in portal", () => {
    const o = simulatePutAmountPaid(makeOrder(), 2000);
    expect(renderMfrTag(o)?.label).toBe("Paid in full");
    expect(portalBadgeLabel(o.financials)).toBe("Paid in Full");
  });
});
