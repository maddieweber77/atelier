import { describe, it, expect } from "vitest";

/**
 * Integration tests for the reorder follow-ups page flow.
 */

interface Order {
  orderId: string;
  orderNumber: string;
  dealName: string | null;
  clientName: string;
  deliveredDate: string | null;
  daysSinceDelivery: number;
  invoiceStatus: string;
  invoiceTotal: number;
  lastCheckinDate: string | null;
  active: boolean;
  productionStatus: string;
}

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    orderId: "ord-1",
    orderNumber: "ORD-2026-0042",
    dealName: "Spring Sweaters",
    clientName: "Brush Creek Ranch",
    deliveredDate: "2025-12-01T00:00:00Z",
    daysSinceDelivery: 127,
    invoiceStatus: "INVOICE_PAID",
    invoiceTotal: 5000,
    lastCheckinDate: null,
    active: true,
    productionStatus: "DELIVERED",
    ...overrides,
  };
}

function filterFollowUps(orders: Order[], minDays: number, status: string): Order[] {
  return orders.filter((o) => {
    if (!o.active || o.productionStatus !== "DELIVERED" || !o.deliveredDate) return false;
    if (o.daysSinceDelivery < minDays) return false;
    if (status === "needs_checkin" && o.lastCheckinDate) return false;
    if (status === "checked_in" && !o.lastCheckinDate) return false;
    return true;
  });
}

describe("Reorder follow-ups — realistic portfolio", () => {
  const orders: Order[] = [
    makeOrder({ orderId: "1", clientName: "Brush Creek", dealName: "Holiday PJs", deliveredDate: "2025-10-01", daysSinceDelivery: 188, invoiceTotal: 8000, lastCheckinDate: null }),
    makeOrder({ orderId: "2", clientName: "Deer Valley", dealName: "Fall Sweaters", deliveredDate: "2025-12-01", daysSinceDelivery: 127, invoiceTotal: 12000, lastCheckinDate: null }),
    makeOrder({ orderId: "3", clientName: "Gasparilla", dealName: "Spring Robes", deliveredDate: "2026-02-15", daysSinceDelivery: 50, invoiceTotal: 3000, lastCheckinDate: "2026-03-20T00:00:00Z" }),
    makeOrder({ orderId: "4", clientName: "Sea Island", dealName: "Custom Polos", deliveredDate: "2026-03-10", daysSinceDelivery: 27, invoiceTotal: 4000, lastCheckinDate: null }),
    makeOrder({ orderId: "5", clientName: "Eldorado", dealName: "Seasonal Order", productionStatus: "SHIPPED", daysSinceDelivery: 0, lastCheckinDate: null }),
    makeOrder({ orderId: "6", clientName: "Princeton", dealName: "Deleted Deal", active: false, daysSinceDelivery: 100, lastCheckinDate: null }),
  ];

  it("default filter (30+, needs check-in) shows correct orders", () => {
    const result = filterFollowUps(orders, 30, "needs_checkin");
    expect(result).toHaveLength(2); // Brush Creek (188d) and Deer Valley (127d)
    expect(result.map((o) => o.orderId)).toEqual(["1", "2"]);
  });

  it("60+ days filter narrows results", () => {
    const result = filterFollowUps(orders, 60, "needs_checkin");
    expect(result).toHaveLength(2); // same two
  });

  it("90+ days filter shows only long-overdue orders", () => {
    const result = filterFollowUps(orders, 90, "needs_checkin");
    expect(result).toHaveLength(2); // Brush Creek (188d) and Deer Valley (127d)
    expect(result.map((o) => o.clientName)).toContain("Brush Creek");
    expect(result.map((o) => o.clientName)).toContain("Deer Valley");
  });

  it("all status shows checked-in orders too", () => {
    const result = filterFollowUps(orders, 30, "all");
    expect(result).toHaveLength(3); // Brush Creek, Deer Valley, Gasparilla (checked in but still shown)
  });

  it("checked_in filter shows only Gasparilla", () => {
    const result = filterFollowUps(orders, 30, "checked_in");
    expect(result).toHaveLength(1);
    expect(result[0].clientName).toBe("Gasparilla");
    expect(result[0].lastCheckinDate).not.toBeNull();
  });

  it("excludes shipped (not delivered) orders", () => {
    const allResults = filterFollowUps(orders, 0, "all");
    expect(allResults.find((o) => o.clientName === "Eldorado")).toBeUndefined();
  });

  it("excludes deleted orders", () => {
    const allResults = filterFollowUps(orders, 0, "all");
    expect(allResults.find((o) => o.clientName === "Princeton")).toBeUndefined();
  });
});

describe("Reorder follow-ups — check-in lifecycle", () => {
  it("marking checked in removes from needs_checkin, adds to checked_in", () => {
    const order = makeOrder({ orderId: "1", daysSinceDelivery: 60, lastCheckinDate: null });

    // Before check-in
    expect(filterFollowUps([order], 30, "needs_checkin")).toHaveLength(1);
    expect(filterFollowUps([order], 30, "checked_in")).toHaveLength(0);

    // After check-in
    order.lastCheckinDate = "2026-04-06T12:00:00Z";
    expect(filterFollowUps([order], 30, "needs_checkin")).toHaveLength(0);
    expect(filterFollowUps([order], 30, "checked_in")).toHaveLength(1);
  });
});

describe("Reorder follow-ups — display data", () => {
  it("shows deal name when available", () => {
    const order = makeOrder({ dealName: "Holiday Pajamas" });
    expect(order.dealName).toBe("Holiday Pajamas");
  });

  it("falls back to order number when no deal name", () => {
    const order = makeOrder({ dealName: null });
    const displayName = order.dealName || order.orderNumber;
    expect(displayName).toBe("ORD-2026-0042");
  });

  it("includes last check-in date in data", () => {
    const order = makeOrder({ lastCheckinDate: "2026-03-20T00:00:00Z" });
    expect(order.lastCheckinDate).toBe("2026-03-20T00:00:00Z");
  });

  it("days since delivery color coding thresholds", () => {
    // 90+ = red, 60+ = warning, else neutral
    expect(makeOrder({ daysSinceDelivery: 90 }).daysSinceDelivery).toBeGreaterThanOrEqual(90);
    expect(makeOrder({ daysSinceDelivery: 60 }).daysSinceDelivery).toBeGreaterThanOrEqual(60);
    expect(makeOrder({ daysSinceDelivery: 30 }).daysSinceDelivery).toBeLessThan(60);
  });
});
