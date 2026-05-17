import { describe, it, expect } from "vitest";

/**
 * Integration tests for dashboard action items.
 * Tests realistic order mixes and the full lifecycle.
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
  dealName: string | null;
  clientName: string;
  daysSinceDelivery: number;
};

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "ord-1",
    orderNumber: "ORD-2026-0042",
    dealName: "Spring Collection",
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

function getActionItems(orders: Order[], now: Date): ActionItem[] {
  const MS_PER_DAY = 1000 * 60 * 60 * 24;
  const items: ActionItem[] = [];

  for (const o of orders) {
    if (!o.active || o.productionStatus !== "DELIVERED" || !o.deliveredDate) continue;
    const daysSince = Math.floor((now.getTime() - new Date(o.deliveredDate).getTime()) / MS_PER_DAY);

    if (o.invoiceStatus === "INVOICE_SENT" || o.invoiceStatus === "INVOICE_OVERDUE") {
      items.push({ type: "UNPAID_DELIVERED", orderId: o.id, dealName: o.dealName, clientName: o.clientName, daysSinceDelivery: daysSince });
    }

    if (o.invoiceStatus === "INVOICE_PAID" && daysSince >= 30 && !o.lastCheckinDate) {
      items.push({ type: "SELLOUT_CHECKIN", orderId: o.id, dealName: o.dealName, clientName: o.clientName, daysSinceDelivery: daysSince });
    }
  }

  items.sort((a, b) => {
    if (a.type !== b.type) return a.type === "UNPAID_DELIVERED" ? -1 : 1;
    return b.daysSinceDelivery - a.daysSinceDelivery;
  });

  return items;
}

describe("Dashboard action items — realistic scenarios", () => {
  const now = new Date("2026-04-02T12:00:00Z");

  it("mixed order portfolio produces correct action items", () => {
    const orders = [
      makeOrder({ id: "1", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-01T00:00:00Z", dealName: "Unpaid Order" }),
      makeOrder({ id: "2", invoiceStatus: "INVOICE_PAID", deliveredDate: "2026-02-01T00:00:00Z", dealName: "Old Paid" }),
      makeOrder({ id: "3", invoiceStatus: "INVOICE_PAID", deliveredDate: "2026-03-20T00:00:00Z", dealName: "Recent Paid" }),
      makeOrder({ id: "4", productionStatus: "IN_PRODUCTION", dealName: "Still Making" }),
      makeOrder({ id: "5", invoiceStatus: "INVOICE_PAID", deliveredDate: "2026-01-15T00:00:00Z", lastCheckinDate: "2026-03-01T00:00:00Z", dealName: "Already Checked" }),
    ];
    const items = getActionItems(orders, now);

    // Order 1: unpaid delivered
    // Order 2: check-in (60+ days, paid)
    // Order 3: too recent (13 days)
    // Order 4: not delivered
    // Order 5: dismissed
    expect(items).toHaveLength(2);
    expect(items[0].type).toBe("UNPAID_DELIVERED");
    expect(items[0].orderId).toBe("1");
    expect(items[1].type).toBe("SELLOUT_CHECKIN");
    expect(items[1].orderId).toBe("2");
  });

  it("multiple unpaid orders sorted by oldest delivery first", () => {
    const orders = [
      makeOrder({ id: "1", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-15T00:00:00Z" }),
      makeOrder({ id: "2", invoiceStatus: "INVOICE_OVERDUE", deliveredDate: "2026-02-01T00:00:00Z" }),
      makeOrder({ id: "3", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-25T00:00:00Z" }),
    ];
    const items = getActionItems(orders, now);
    expect(items.map((i) => i.orderId)).toEqual(["2", "1", "3"]);
  });

  it("same client with multiple delivered orders shows multiple items", () => {
    const orders = [
      makeOrder({ id: "1", clientName: "Brush Creek", deliveredDate: "2026-02-01T00:00:00Z", dealName: "Fall Pajamas" }),
      makeOrder({ id: "2", clientName: "Brush Creek", deliveredDate: "2026-02-15T00:00:00Z", dealName: "Holiday Robes" }),
    ];
    const items = getActionItems(orders, now);
    expect(items).toHaveLength(2);
    expect(items.every((i) => i.clientName === "Brush Creek")).toBe(true);
  });

  it("empty when no delivered orders exist", () => {
    const orders = [
      makeOrder({ productionStatus: "IN_PRODUCTION" }),
      makeOrder({ productionStatus: "SHIPPED" }),
      makeOrder({ productionStatus: "DESIGN_IN_PROGRESS" }),
    ];
    expect(getActionItems(orders, now)).toHaveLength(0);
  });

  it("empty when all check-ins are dismissed and all invoices paid", () => {
    const orders = [
      makeOrder({ id: "1", deliveredDate: "2026-01-01T00:00:00Z", lastCheckinDate: "2026-03-01T00:00:00Z" }),
      makeOrder({ id: "2", deliveredDate: "2026-02-01T00:00:00Z", lastCheckinDate: "2026-03-15T00:00:00Z" }),
    ];
    expect(getActionItems(orders, now)).toHaveLength(0);
  });
});

describe("Dashboard action items — lifecycle", () => {
  const now = new Date("2026-04-02T12:00:00Z");

  it("order progresses: delivered unpaid → paid → check-in → dismissed", () => {
    const order = makeOrder({
      invoiceStatus: "INVOICE_SENT",
      deliveredDate: "2026-02-15T00:00:00Z",
    });

    // Step 1: unpaid
    let items = getActionItems([order], now);
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe("UNPAID_DELIVERED");

    // Step 2: invoice paid → becomes check-in (46 days > 30)
    order.invoiceStatus = "INVOICE_PAID";
    items = getActionItems([order], now);
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe("SELLOUT_CHECKIN");

    // Step 3: dismissed → gone
    order.lastCheckinDate = "2026-04-02T00:00:00Z";
    items = getActionItems([order], now);
    expect(items).toHaveLength(0);
  });

  it("recently delivered paid order has no items until 30 days pass", () => {
    const order = makeOrder({
      deliveredDate: "2026-03-20T00:00:00Z", // 13 days ago
    });
    let items = getActionItems([order], now);
    expect(items).toHaveLength(0);

    // 30 days later
    const later = new Date("2026-04-20T12:00:00Z");
    items = getActionItems([order], later);
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe("SELLOUT_CHECKIN");
  });
});

describe("Action item display text", () => {
  const now = new Date("2026-04-02T12:00:00Z");

  it("uses deal name when available", () => {
    const items = getActionItems([
      makeOrder({ dealName: "Holiday Pajamas", deliveredDate: "2026-02-01T00:00:00Z" }),
    ], now);
    expect(items[0].dealName).toBe("Holiday Pajamas");
  });

  it("deal name is null when not set", () => {
    const items = getActionItems([
      makeOrder({ dealName: null, deliveredDate: "2026-02-01T00:00:00Z" }),
    ], now);
    expect(items[0].dealName).toBeNull();
  });
});
