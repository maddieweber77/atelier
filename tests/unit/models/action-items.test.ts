import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Tests for dashboard action item logic.
 * Two types: sellout check-ins (30+ days post-delivery, paid)
 * and unpaid delivered invoices.
 */

interface Order {
  id: string;
  orderNumber: string;
  dealName: string | null;
  productionStatus: string;
  invoiceStatus: string;
  deliveredDate: string | null;
  lastCheckinDate: string | null;
  active: boolean;
  clientId: string;
  clientName: string;
}

type ActionItem = {
  type: "SELLOUT_CHECKIN" | "UNPAID_DELIVERED";
  orderId: string;
  orderNumber: string;
  dealName: string | null;
  clientName: string;
  daysSinceDelivery: number;
};

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "ord-1",
    orderNumber: "ORD-2026-0042",
    dealName: "Spring Sweaters",
    productionStatus: "DELIVERED",
    invoiceStatus: "INVOICE_PAID",
    deliveredDate: "2026-02-15T00:00:00Z",
    lastCheckinDate: null,
    active: true,
    clientId: "c1",
    clientName: "Brush Creek Ranch",
    ...overrides,
  };
}

/** Mirrors the dashboard API logic */
function getActionItems(orders: Order[], now: Date): ActionItem[] {
  const MS_PER_DAY = 1000 * 60 * 60 * 24;
  const items: ActionItem[] = [];

  for (const o of orders) {
    if (!o.active || o.productionStatus !== "DELIVERED" || !o.deliveredDate) continue;
    const daysSince = Math.floor((now.getTime() - new Date(o.deliveredDate).getTime()) / MS_PER_DAY);

    if (o.invoiceStatus === "INVOICE_SENT" || o.invoiceStatus === "INVOICE_OVERDUE") {
      items.push({
        type: "UNPAID_DELIVERED",
        orderId: o.id,
        orderNumber: o.orderNumber,
        dealName: o.dealName,
        clientName: o.clientName,
        daysSinceDelivery: daysSince,
      });
    }

    if (o.invoiceStatus === "INVOICE_PAID" && daysSince >= 30 && !o.lastCheckinDate) {
      items.push({
        type: "SELLOUT_CHECKIN",
        orderId: o.id,
        orderNumber: o.orderNumber,
        dealName: o.dealName,
        clientName: o.clientName,
        daysSinceDelivery: daysSince,
      });
    }
  }

  items.sort((a, b) => {
    if (a.type !== b.type) return a.type === "UNPAID_DELIVERED" ? -1 : 1;
    return b.daysSinceDelivery - a.daysSinceDelivery;
  });

  return items;
}

describe("Sellout check-in action items", () => {
  const now = new Date("2026-04-02T12:00:00Z");

  it("triggers for delivered + paid + 30+ days", () => {
    const orders = [makeOrder({ deliveredDate: "2026-02-15T00:00:00Z" })]; // ~46 days
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe("SELLOUT_CHECKIN");
    expect(items[0].daysSinceDelivery).toBeGreaterThanOrEqual(30);
  });

  it("does NOT trigger at 29 days", () => {
    const orders = [makeOrder({ deliveredDate: "2026-03-04T00:00:00Z" })]; // 29 days
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(0);
  });

  it("triggers at exactly 30 days", () => {
    const orders = [makeOrder({ deliveredDate: "2026-03-03T12:00:00Z" })]; // 30 days
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe("SELLOUT_CHECKIN");
  });

  it("does NOT trigger when dismissed", () => {
    const orders = [makeOrder({ deliveredDate: "2026-02-01T00:00:00Z", lastCheckinDate: "2026-03-15T00:00:00Z" })];
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(0);
  });

  it("does NOT trigger for unpaid orders", () => {
    const orders = [makeOrder({ invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-02-01T00:00:00Z" })];
    const items = getActionItems(orders, now);
    // Should be UNPAID_DELIVERED, not SELLOUT_CHECKIN
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe("UNPAID_DELIVERED");
  });

  it("does NOT trigger for non-delivered orders", () => {
    const orders = [makeOrder({ productionStatus: "SHIPPED" })];
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(0);
  });

  it("does NOT trigger for inactive (deleted) orders", () => {
    const orders = [makeOrder({ active: false, deliveredDate: "2026-02-01T00:00:00Z" })];
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(0);
  });

  it("does NOT trigger when deliveredDate is null", () => {
    const orders = [makeOrder({ deliveredDate: null })];
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(0);
  });
});

describe("Unpaid delivered invoice action items", () => {
  const now = new Date("2026-04-02T12:00:00Z");

  it("triggers for delivered + INVOICE_SENT", () => {
    const orders = [makeOrder({ invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-15T00:00:00Z" })];
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe("UNPAID_DELIVERED");
  });

  it("triggers for delivered + INVOICE_OVERDUE", () => {
    const orders = [makeOrder({ invoiceStatus: "INVOICE_OVERDUE", deliveredDate: "2026-02-01T00:00:00Z" })];
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe("UNPAID_DELIVERED");
  });

  it("does NOT trigger for INVOICE_PAID", () => {
    // Paid + <30 days → no items at all
    const orders = [makeOrder({ invoiceStatus: "INVOICE_PAID", deliveredDate: "2026-03-20T00:00:00Z" })];
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(0);
  });

  it("does NOT trigger for NOT_INVOICED", () => {
    const orders = [makeOrder({ invoiceStatus: "NOT_INVOICED", deliveredDate: "2026-03-01T00:00:00Z" })];
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(0);
  });

  it("does NOT trigger for non-delivered orders", () => {
    const orders = [makeOrder({ productionStatus: "IN_PRODUCTION", invoiceStatus: "INVOICE_SENT" })];
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(0);
  });
});

describe("Action items sorting", () => {
  const now = new Date("2026-04-02T12:00:00Z");

  it("unpaid items come before check-in items", () => {
    const orders = [
      makeOrder({ id: "1", invoiceStatus: "INVOICE_PAID", deliveredDate: "2026-02-01T00:00:00Z" }), // check-in
      makeOrder({ id: "2", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-15T00:00:00Z" }), // unpaid
    ];
    const items = getActionItems(orders, now);
    expect(items[0].type).toBe("UNPAID_DELIVERED");
    expect(items[1].type).toBe("SELLOUT_CHECKIN");
  });

  it("within same type, sorts by days descending (oldest first)", () => {
    const orders = [
      makeOrder({ id: "1", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-20T00:00:00Z" }),
      makeOrder({ id: "2", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-01T00:00:00Z" }),
    ];
    const items = getActionItems(orders, now);
    expect(items[0].orderId).toBe("2"); // older delivery first
    expect(items[1].orderId).toBe("1");
  });

  it("empty when no qualifying orders", () => {
    const orders = [
      makeOrder({ productionStatus: "IN_PRODUCTION" }),
      makeOrder({ productionStatus: "SHIPPED" }),
    ];
    expect(getActionItems(orders, now)).toHaveLength(0);
  });
});

describe("Dismiss action", () => {
  const now = new Date("2026-04-02T12:00:00Z");

  it("dismissing a check-in removes it from the list", () => {
    const order = makeOrder({ deliveredDate: "2026-02-01T00:00:00Z" });
    expect(getActionItems([order], now)).toHaveLength(1);

    // Simulate check-in
    order.lastCheckinDate = "2026-04-02T00:00:00Z";
    expect(getActionItems([order], now)).toHaveLength(0);
  });

  it("unpaid items cannot be dismissed (disappear when paid)", () => {
    const order = makeOrder({ invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-01T00:00:00Z" });
    expect(getActionItems([order], now)).toHaveLength(1);

    // Simulate payment
    order.invoiceStatus = "INVOICE_PAID";
    // Now it's paid but <30 days wouldn't apply, let's set old date
    order.deliveredDate = "2026-02-01T00:00:00Z";
    const items = getActionItems([order], now);
    // Now it becomes a check-in instead
    expect(items[0].type).toBe("SELLOUT_CHECKIN");
  });
});
