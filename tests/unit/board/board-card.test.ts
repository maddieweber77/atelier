import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { BoardOrder } from "@/components/orders/board-utils";
import {
  getProductionDaysIndicator,
  getDeliveredOverdueIndicator,
  productionDaysColor,
  calcDaysSince,
} from "@/components/orders/board-utils";

/**
 * Tests for board card display logic.
 * Since vitest runs in node environment, we test the data logic
 * that drives the card display rather than rendering.
 */

function makeOrder(overrides: Partial<BoardOrder> = {}): BoardOrder {
  return {
    id: "test-id",
    orderNumber: "ORD-2026-0042",
    dealName: null,
    dealOwner: null,
    isSample: false,
    orderType: "NEW",
    productionStatus: "IN_PRODUCTION",
    invoiceStatus: "INVOICE_SENT",
    createdAt: "2026-03-01T00:00:00Z",
    inProductionDate: null,
    deliveredDate: null,
    invoicedDate: null,
    estimatedShipDate: null,
    specialDeadline: null,
    specialDeadlineNote: null,
    client: { id: "c1", name: "Brush Creek Ranch" },
    manufacturer: { id: "m1", name: "Qingdao Manufacturing" },
    financials: { invoiceTotal: 3500, manufacturerCostTotal: 1400, manufacturerAmountPaid: 0, manufacturerPaid: false },
    clientActionRequired: false,
    clientActionType: null,
    clientFollowupCount: 0,
    clientNextFollowup: null,
    _count: { lineItems: 5 },
    ...overrides,
  };
}

/** Simulates the card's display logic */
function getCardDisplayData(order: BoardOrder) {
  const isOverdue = order.specialDeadline && new Date(order.specialDeadline) < new Date();
  return {
    orderNumber: order.orderNumber,
    clientName: order.client.name,
    dealName: order.dealName,
    displayName: order.client.name + (order.dealName ? ` — ${order.dealName}` : ""),
    manufacturerName: order.manufacturer?.name || "—",
    invoiceTotal: order.financials && order.financials.invoiceTotal > 0 ? order.financials.invoiceTotal : null,
    estimatedShipDate: order.estimatedShipDate,
    specialDeadline: order.specialDeadline,
    isOverdue: !!isOverdue,
    orderType: order.orderType,
    lineItemCount: order._count.lineItems,
  };
}

describe("Board card display logic", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-27"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("displays order number and client name", () => {
    const data = getCardDisplayData(makeOrder());
    expect(data.orderNumber).toBe("ORD-2026-0042");
    expect(data.clientName).toBe("Brush Creek Ranch");
  });

  it("shows client name with deal name when set", () => {
    const data = getCardDisplayData(makeOrder({ dealName: "Spring Sweaters" }));
    expect(data.displayName).toBe("Brush Creek Ranch — Spring Sweaters");
  });

  it("shows only client name when deal name is null", () => {
    const data = getCardDisplayData(makeOrder({ dealName: null }));
    expect(data.displayName).toBe("Brush Creek Ranch");
  });

  it("shows only client name when deal name is not set", () => {
    const data = getCardDisplayData(makeOrder());
    expect(data.displayName).toBe("Brush Creek Ranch");
  });

  it("displays manufacturer name", () => {
    const data = getCardDisplayData(makeOrder());
    expect(data.manufacturerName).toBe("Qingdao Manufacturing");
  });

  it("shows dash when manufacturer is null", () => {
    const data = getCardDisplayData(makeOrder({ manufacturer: null }));
    expect(data.manufacturerName).toBe("—");
  });

  it("displays invoice total when present", () => {
    const data = getCardDisplayData(makeOrder());
    expect(data.invoiceTotal).toBe(3500);
  });

  it("hides invoice total when zero", () => {
    const data = getCardDisplayData(makeOrder({ financials: { invoiceTotal: 0, manufacturerCostTotal: 0, manufacturerAmountPaid: 0, manufacturerPaid: false } }));
    expect(data.invoiceTotal).toBeNull();
  });

  it("hides invoice total when financials is null", () => {
    const data = getCardDisplayData(makeOrder({ financials: null }));
    expect(data.invoiceTotal).toBeNull();
  });

  it("displays estimated ship date when present", () => {
    const data = getCardDisplayData(makeOrder({ estimatedShipDate: "2026-04-15T00:00:00Z" }));
    expect(data.estimatedShipDate).toBe("2026-04-15T00:00:00Z");
  });

  it("marks deadline as overdue when past", () => {
    const data = getCardDisplayData(makeOrder({ specialDeadline: "2026-03-01T00:00:00Z" }));
    expect(data.isOverdue).toBe(true);
  });

  it("marks deadline as not overdue when future", () => {
    const data = getCardDisplayData(makeOrder({ specialDeadline: "2026-12-31T00:00:00Z" }));
    expect(data.isOverdue).toBe(false);
  });

  it("shows NEW order type", () => {
    const data = getCardDisplayData(makeOrder({ orderType: "NEW" }));
    expect(data.orderType).toBe("NEW");
  });

  it("shows REORDER type", () => {
    const data = getCardDisplayData(makeOrder({ orderType: "REORDER" }));
    expect(data.orderType).toBe("REORDER");
  });

  it("shows line item count", () => {
    const data = getCardDisplayData(makeOrder({ _count: { lineItems: 12 } }));
    expect(data.lineItemCount).toBe(12);
  });
});

describe("Invoice status visibility on board cards", () => {
  const LATER_STAGES = ["IN_PRODUCTION", "MANUFACTURER_PAID", "SHIPPED", "DELIVERED"];
  const EARLY_STAGES = ["DESIGN_IN_PROGRESS", "DESIGN_APPROVED", "SAMPLING"];

  function getInvoiceBanner(order: BoardOrder) {
    const showBanner = LATER_STAGES.includes(order.productionStatus);
    if (!showBanner) return null;

    const paid = order.invoiceStatus === "INVOICE_PAID";
    const overdue = order.invoiceStatus === "INVOICE_OVERDUE";
    const sent = order.invoiceStatus === "INVOICE_SENT";
    const notInvoiced = order.invoiceStatus === "NOT_INVOICED" || order.invoiceStatus === "INVOICE_DRAFTED";

    return {
      visible: true,
      paid,
      overdue,
      sent,
      notInvoiced,
      label: paid ? "Paid" : overdue ? "Overdue" : sent ? "Invoiced" : "Not Invoiced",
      severity: paid ? "success" : overdue ? "error" : sent ? "info" : "warning",
    };
  }

  it("shows invoice banner for IN_PRODUCTION orders", () => {
    const banner = getInvoiceBanner(makeOrder({ productionStatus: "IN_PRODUCTION", invoiceStatus: "INVOICE_SENT" }));
    expect(banner).not.toBeNull();
    expect(banner!.sent).toBe(true);
    expect(banner!.label).toBe("Invoiced");
  });

  it("shows invoice banner for SHIPPED orders", () => {
    const banner = getInvoiceBanner(makeOrder({ productionStatus: "SHIPPED", invoiceStatus: "INVOICE_PAID" }));
    expect(banner!.paid).toBe(true);
    expect(banner!.label).toBe("Paid");
    expect(banner!.severity).toBe("success");
  });

  it("shows invoice banner for DELIVERED orders", () => {
    const banner = getInvoiceBanner(makeOrder({ productionStatus: "DELIVERED", invoiceStatus: "INVOICE_OVERDUE" }));
    expect(banner!.overdue).toBe(true);
    expect(banner!.label).toBe("Overdue");
    expect(banner!.severity).toBe("error");
  });

  it("shows Not Invoiced warning for production orders without invoice", () => {
    const banner = getInvoiceBanner(makeOrder({ productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED" }));
    expect(banner!.notInvoiced).toBe(true);
    expect(banner!.label).toBe("Not Invoiced");
    expect(banner!.severity).toBe("warning");
  });

  it("treats INVOICE_DRAFTED as not invoiced", () => {
    const banner = getInvoiceBanner(makeOrder({ productionStatus: "MANUFACTURER_PAID", invoiceStatus: "INVOICE_DRAFTED" }));
    expect(banner!.notInvoiced).toBe(true);
  });

  it("does NOT show banner for DESIGN_IN_PROGRESS", () => {
    for (const stage of EARLY_STAGES) {
      const banner = getInvoiceBanner(makeOrder({ productionStatus: stage, invoiceStatus: "NOT_INVOICED" }));
      expect(banner).toBeNull();
    }
  });

  it("shows banner for all later stages", () => {
    for (const stage of LATER_STAGES) {
      const banner = getInvoiceBanner(makeOrder({ productionStatus: stage, invoiceStatus: "INVOICE_SENT" }));
      expect(banner).not.toBeNull();
    }
  });
});

describe("Follow-up badge on board cards", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-27"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function getFollowupBadge(order: BoardOrder) {
    if (!order.clientActionRequired) return null;
    const isOverdue = order.clientNextFollowup && new Date(order.clientNextFollowup) < new Date();
    return {
      visible: true,
      isOverdue: !!isOverdue,
      label: isOverdue ? "Follow-up overdue" : "Waiting on client",
      actionType: order.clientActionType?.replace(/_/g, " ").toLowerCase() || null,
      followupCount: order.clientFollowupCount,
    };
  }

  it("shows badge when clientActionRequired is true", () => {
    const badge = getFollowupBadge(makeOrder({ clientActionRequired: true, clientActionType: "DESIGN_APPROVAL" }));
    expect(badge).not.toBeNull();
    expect(badge!.visible).toBe(true);
  });

  it("does NOT show badge when clientActionRequired is false", () => {
    const badge = getFollowupBadge(makeOrder({ clientActionRequired: false }));
    expect(badge).toBeNull();
  });

  it("shows amber (waiting) when follow-up is in the future", () => {
    const badge = getFollowupBadge(makeOrder({
      clientActionRequired: true,
      clientNextFollowup: "2026-04-01T00:00:00Z",
    }));
    expect(badge!.isOverdue).toBe(false);
    expect(badge!.label).toBe("Waiting on client");
  });

  it("shows red (overdue) when follow-up date has passed", () => {
    const badge = getFollowupBadge(makeOrder({
      clientActionRequired: true,
      clientNextFollowup: "2026-03-20T00:00:00Z",
    }));
    expect(badge!.isOverdue).toBe(true);
    expect(badge!.label).toBe("Follow-up overdue");
  });

  it("shows action type", () => {
    const badge = getFollowupBadge(makeOrder({
      clientActionRequired: true,
      clientActionType: "DESIGN_APPROVAL",
    }));
    expect(badge!.actionType).toBe("design approval");
  });

  it("shows follow-up count", () => {
    const badge = getFollowupBadge(makeOrder({
      clientActionRequired: true,
      clientFollowupCount: 3,
    }));
    expect(badge!.followupCount).toBe(3);
  });

  it("handles null nextFollowup (just marked, no follow-up yet)", () => {
    const badge = getFollowupBadge(makeOrder({
      clientActionRequired: true,
      clientNextFollowup: null,
      clientFollowupCount: 0,
    }));
    expect(badge!.isOverdue).toBe(false);
    expect(badge!.label).toBe("Waiting on client");
  });
});

describe("Production days indicator on board cards", () => {
  const now = new Date("2026-03-27T12:00:00Z");

  it("shows indicator for IN_PRODUCTION orders with inProductionDate", () => {
    const indicator = getProductionDaysIndicator(
      makeOrder({ productionStatus: "IN_PRODUCTION", inProductionDate: "2026-03-20T00:00:00Z" }),
      now
    );
    expect(indicator).not.toBeNull();
    expect(indicator!.days).toBe(7);
    expect(indicator!.label).toBe("7d");
  });

  it("shows indicator for MANUFACTURER_PAID orders (merged into IN_PRODUCTION column)", () => {
    const indicator = getProductionDaysIndicator(
      makeOrder({ productionStatus: "MANUFACTURER_PAID", inProductionDate: "2026-03-01T00:00:00Z" }),
      now
    );
    expect(indicator).not.toBeNull();
    expect(indicator!.days).toBe(26);
  });

  it("returns null for non-production statuses", () => {
    for (const status of ["DESIGN_IN_PROGRESS", "SAMPLING", "SHIPPED", "DELIVERED"]) {
      const indicator = getProductionDaysIndicator(
        makeOrder({ productionStatus: status, inProductionDate: "2026-03-01T00:00:00Z" }),
        now
      );
      expect(indicator).toBeNull();
    }
  });

  it("returns null when inProductionDate is null", () => {
    const indicator = getProductionDaysIndicator(
      makeOrder({ productionStatus: "IN_PRODUCTION", inProductionDate: null }),
      now
    );
    expect(indicator).toBeNull();
  });

  it("shows 0d for order that just entered production", () => {
    const indicator = getProductionDaysIndicator(
      makeOrder({ productionStatus: "IN_PRODUCTION", inProductionDate: "2026-03-27T10:00:00Z" }),
      now
    );
    expect(indicator).not.toBeNull();
    expect(indicator!.days).toBe(0);
    expect(indicator!.label).toBe("0d");
  });

  it("shows correct days for 60-day-old order", () => {
    const indicator = getProductionDaysIndicator(
      makeOrder({ productionStatus: "IN_PRODUCTION", inProductionDate: "2026-01-26T00:00:00Z" }),
      now
    );
    expect(indicator!.days).toBe(60);
  });

  it("shows days beyond 60", () => {
    const indicator = getProductionDaysIndicator(
      makeOrder({ productionStatus: "IN_PRODUCTION", inProductionDate: "2025-12-27T00:00:00Z" }),
      now
    );
    expect(indicator!.days).toBe(90);
    expect(indicator!.label).toBe("90d");
  });

  it("returns null when inProductionDate is in the future", () => {
    const indicator = getProductionDaysIndicator(
      makeOrder({ productionStatus: "IN_PRODUCTION", inProductionDate: "2026-04-01T00:00:00Z" }),
      now
    );
    expect(indicator).toBeNull();
  });
});

describe("Production days color scale", () => {
  it("is green at 0 days (hue 120)", () => {
    const color = productionDaysColor(0);
    expect(color).toBe("hsl(120, 80%, 42%)");
  });

  it("is yellow-ish at 30 days (hue 60)", () => {
    const color = productionDaysColor(30);
    expect(color).toBe("hsl(60, 80%, 42%)");
  });

  it("is red at 60 days (hue 0)", () => {
    const color = productionDaysColor(60);
    expect(color).toBe("hsl(0, 80%, 42%)");
  });

  it("stays red beyond 60 days (clamped)", () => {
    const color = productionDaysColor(90);
    expect(color).toBe("hsl(0, 80%, 42%)");
  });

  it("is green for negative days (clamped)", () => {
    const color = productionDaysColor(-5);
    expect(color).toBe("hsl(120, 80%, 42%)");
  });

  it("transitions smoothly at 15 days (hue 90)", () => {
    const color = productionDaysColor(15);
    expect(color).toBe("hsl(90, 80%, 42%)");
  });

  it("transitions smoothly at 45 days (hue 30)", () => {
    const color = productionDaysColor(45);
    expect(color).toBe("hsl(30, 80%, 42%)");
  });
});

describe("calcDaysSince", () => {
  const now = new Date("2026-03-27T12:00:00Z");

  it("calculates days between start and now", () => {
    expect(calcDaysSince("2026-03-20T00:00:00Z", now)).toBe(7);
  });

  it("returns 0 for same day", () => {
    expect(calcDaysSince("2026-03-27T00:00:00Z", now)).toBe(0);
  });

  it("returns null for null input", () => {
    expect(calcDaysSince(null, now)).toBeNull();
  });

  it("returns negative for future dates", () => {
    expect(calcDaysSince("2026-04-01T00:00:00Z", now)).toBe(-5);
  });

  it("handles cross-month boundaries", () => {
    expect(calcDaysSince("2026-02-27T00:00:00Z", now)).toBe(28);
  });

  it("handles cross-year boundaries", () => {
    expect(calcDaysSince("2025-12-27T00:00:00Z", now)).toBe(90);
  });
});

describe("Delivered overdue payment indicator", () => {
  const now = new Date("2026-03-27T12:00:00Z");

  it("shows overdue indicator for DELIVERED + INVOICE_SENT", () => {
    const indicator = getDeliveredOverdueIndicator(
      makeOrder({
        productionStatus: "DELIVERED",
        invoiceStatus: "INVOICE_SENT",
        deliveredDate: "2026-03-10T00:00:00Z",
      }),
      now
    );
    expect(indicator).not.toBeNull();
    expect(indicator!.days).toBe(17);
    expect(indicator!.label).toBe("17d since delivery — payment overdue");
  });

  it("shows overdue indicator for DELIVERED + INVOICE_OVERDUE", () => {
    const indicator = getDeliveredOverdueIndicator(
      makeOrder({
        productionStatus: "DELIVERED",
        invoiceStatus: "INVOICE_OVERDUE",
        deliveredDate: "2026-02-15T00:00:00Z",
      }),
      now
    );
    expect(indicator).not.toBeNull();
    expect(indicator!.days).toBe(40);
  });

  it("returns null for DELIVERED + INVOICE_PAID (already paid)", () => {
    const indicator = getDeliveredOverdueIndicator(
      makeOrder({
        productionStatus: "DELIVERED",
        invoiceStatus: "INVOICE_PAID",
        deliveredDate: "2026-03-10T00:00:00Z",
      }),
      now
    );
    expect(indicator).toBeNull();
  });

  it("returns null for DELIVERED + NOT_INVOICED (nothing to be overdue on)", () => {
    const indicator = getDeliveredOverdueIndicator(
      makeOrder({
        productionStatus: "DELIVERED",
        invoiceStatus: "NOT_INVOICED",
        deliveredDate: "2026-03-10T00:00:00Z",
      }),
      now
    );
    expect(indicator).toBeNull();
  });

  it("returns null for non-DELIVERED statuses", () => {
    for (const status of ["IN_PRODUCTION", "SHIPPED", "DESIGN_IN_PROGRESS"]) {
      const indicator = getDeliveredOverdueIndicator(
        makeOrder({
          productionStatus: status,
          invoiceStatus: "INVOICE_SENT",
          deliveredDate: "2026-03-10T00:00:00Z",
        }),
        now
      );
      expect(indicator).toBeNull();
    }
  });

  it("returns null when deliveredDate is null", () => {
    const indicator = getDeliveredOverdueIndicator(
      makeOrder({
        productionStatus: "DELIVERED",
        invoiceStatus: "INVOICE_SENT",
        deliveredDate: null,
      }),
      now
    );
    expect(indicator).toBeNull();
  });

  it("shows 0d for order delivered today", () => {
    const indicator = getDeliveredOverdueIndicator(
      makeOrder({
        productionStatus: "DELIVERED",
        invoiceStatus: "INVOICE_SENT",
        deliveredDate: "2026-03-27T08:00:00Z",
      }),
      now
    );
    expect(indicator).not.toBeNull();
    expect(indicator!.days).toBe(0);
    expect(indicator!.label).toBe("0d since delivery — payment overdue");
  });

  it("returns null for DELIVERED + INVOICE_DRAFTED", () => {
    const indicator = getDeliveredOverdueIndicator(
      makeOrder({
        productionStatus: "DELIVERED",
        invoiceStatus: "INVOICE_DRAFTED",
        deliveredDate: "2026-03-10T00:00:00Z",
      }),
      now
    );
    expect(indicator).toBeNull();
  });

  it("returns null for voided invoice (INVOICE_SENT but total is $0)", () => {
    const indicator = getDeliveredOverdueIndicator(
      makeOrder({
        productionStatus: "DELIVERED",
        invoiceStatus: "INVOICE_SENT",
        deliveredDate: "2026-03-10T00:00:00Z",
        financials: { invoiceTotal: 0, manufacturerCostTotal: 1400, manufacturerAmountPaid: 0, manufacturerPaid: false },
      }),
      now
    );
    expect(indicator).toBeNull();
  });

  it("returns null for voided invoice (INVOICE_OVERDUE but total is $0)", () => {
    const indicator = getDeliveredOverdueIndicator(
      makeOrder({
        productionStatus: "DELIVERED",
        invoiceStatus: "INVOICE_OVERDUE",
        deliveredDate: "2026-02-15T00:00:00Z",
        financials: { invoiceTotal: 0, manufacturerCostTotal: 1400, manufacturerAmountPaid: 0, manufacturerPaid: false },
      }),
      now
    );
    expect(indicator).toBeNull();
  });

  it("still shows overdue for INVOICE_SENT with a real invoice total", () => {
    const indicator = getDeliveredOverdueIndicator(
      makeOrder({
        productionStatus: "DELIVERED",
        invoiceStatus: "INVOICE_SENT",
        deliveredDate: "2026-03-10T00:00:00Z",
        financials: { invoiceTotal: 3500, manufacturerCostTotal: 1400, manufacturerAmountPaid: 0, manufacturerPaid: false },
      }),
      now
    );
    expect(indicator).not.toBeNull();
    expect(indicator!.days).toBe(17);
  });

});
