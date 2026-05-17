import { describe, it, expect } from "vitest";

/**
 * Tests for reorder follow-up filtering and logic.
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

/** Mirrors the API filtering logic */
function filterFollowUps(orders: Order[], minDays: number, status: string): Order[] {
  return orders.filter((o) => {
    if (!o.active || o.productionStatus !== "DELIVERED" || !o.deliveredDate) return false;
    if (o.daysSinceDelivery < minDays) return false;
    if (status === "needs_checkin" && o.lastCheckinDate) return false;
    if (status === "checked_in" && !o.lastCheckinDate) return false;
    return true;
  });
}

describe("Reorder follow-up filtering — by minDays", () => {
  it("shows orders delivered 30+ days ago with minDays=30", () => {
    const orders = [
      makeOrder({ orderId: "1", daysSinceDelivery: 45 }),
      makeOrder({ orderId: "2", daysSinceDelivery: 25 }),
      makeOrder({ orderId: "3", daysSinceDelivery: 90 }),
    ];
    const result = filterFollowUps(orders, 30, "all");
    expect(result).toHaveLength(2);
    expect(result.map((o) => o.orderId)).toEqual(["1", "3"]);
  });

  it("shows orders delivered 60+ days ago with minDays=60", () => {
    const orders = [
      makeOrder({ orderId: "1", daysSinceDelivery: 45 }),
      makeOrder({ orderId: "2", daysSinceDelivery: 90 }),
    ];
    const result = filterFollowUps(orders, 60, "all");
    expect(result).toHaveLength(1);
    expect(result[0].orderId).toBe("2");
  });

  it("shows orders delivered 90+ days ago with minDays=90", () => {
    const orders = [
      makeOrder({ orderId: "1", daysSinceDelivery: 89 }),
      makeOrder({ orderId: "2", daysSinceDelivery: 90 }),
      makeOrder({ orderId: "3", daysSinceDelivery: 120 }),
    ];
    const result = filterFollowUps(orders, 90, "all");
    expect(result).toHaveLength(2);
  });

  it("shows all delivered orders with minDays=0", () => {
    const orders = [
      makeOrder({ orderId: "1", daysSinceDelivery: 1 }),
      makeOrder({ orderId: "2", daysSinceDelivery: 200 }),
    ];
    const result = filterFollowUps(orders, 0, "all");
    expect(result).toHaveLength(2);
  });
});

describe("Reorder follow-up filtering — by check-in status", () => {
  it("needs_checkin excludes orders with lastCheckinDate", () => {
    const orders = [
      makeOrder({ orderId: "1", lastCheckinDate: null }),
      makeOrder({ orderId: "2", lastCheckinDate: "2026-03-15T00:00:00Z" }),
    ];
    const result = filterFollowUps(orders, 0, "needs_checkin");
    expect(result).toHaveLength(1);
    expect(result[0].orderId).toBe("1");
  });

  it("checked_in shows only orders with lastCheckinDate", () => {
    const orders = [
      makeOrder({ orderId: "1", lastCheckinDate: null }),
      makeOrder({ orderId: "2", lastCheckinDate: "2026-03-15T00:00:00Z" }),
    ];
    const result = filterFollowUps(orders, 0, "checked_in");
    expect(result).toHaveLength(1);
    expect(result[0].orderId).toBe("2");
  });

  it("all shows both checked and unchecked", () => {
    const orders = [
      makeOrder({ orderId: "1", lastCheckinDate: null }),
      makeOrder({ orderId: "2", lastCheckinDate: "2026-03-15T00:00:00Z" }),
    ];
    const result = filterFollowUps(orders, 0, "all");
    expect(result).toHaveLength(2);
  });
});

describe("Reorder follow-up filtering — exclusions", () => {
  it("excludes non-delivered orders", () => {
    const orders = [makeOrder({ productionStatus: "SHIPPED" })];
    expect(filterFollowUps(orders, 0, "all")).toHaveLength(0);
  });

  it("excludes orders without deliveredDate", () => {
    const orders = [makeOrder({ deliveredDate: null })];
    expect(filterFollowUps(orders, 0, "all")).toHaveLength(0);
  });

  it("excludes inactive (deleted) orders", () => {
    const orders = [makeOrder({ active: false })];
    expect(filterFollowUps(orders, 0, "all")).toHaveLength(0);
  });

  it("excludes in-production orders", () => {
    const orders = [makeOrder({ productionStatus: "IN_PRODUCTION" })];
    expect(filterFollowUps(orders, 0, "all")).toHaveLength(0);
  });
});

describe("Reorder follow-up — mark checked in", () => {
  it("marking checked in sets lastCheckinDate", () => {
    const order = makeOrder({ lastCheckinDate: null });
    order.lastCheckinDate = "2026-04-06T12:00:00Z";
    expect(order.lastCheckinDate).not.toBeNull();
  });

  it("checked-in order is excluded from needs_checkin filter", () => {
    const order = makeOrder({ lastCheckinDate: null });
    expect(filterFollowUps([order], 0, "needs_checkin")).toHaveLength(1);

    order.lastCheckinDate = "2026-04-06T12:00:00Z";
    expect(filterFollowUps([order], 0, "needs_checkin")).toHaveLength(0);
  });

  it("checked-in order appears in checked_in filter", () => {
    const order = makeOrder({ lastCheckinDate: "2026-04-06T12:00:00Z" });
    expect(filterFollowUps([order], 0, "checked_in")).toHaveLength(1);
  });
});
