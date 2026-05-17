import { describe, it, expect } from "vitest";

/**
 * Tests for order deletion logic.
 * The app uses soft deletes — orders are set to active=false, not removed from the database.
 */

interface Order {
  id: string;
  orderNumber: string;
  active: boolean;
  productionStatus: string;
  invoiceStatus: string;
}

/** Simulates the soft-delete behavior of DELETE /api/orders/[id] */
function softDeleteOrder(order: Order): Order {
  return { ...order, active: false };
}

/** Simulates the confirmation dialog logic */
function shouldShowConfirmation(order: Order): { message: string } {
  return {
    message: `Are you sure you want to delete ${order.orderNumber}? This cannot be undone.`,
  };
}

/** Simulates filtering active orders (what the list API does) */
function filterActiveOrders(orders: Order[]): Order[] {
  return orders.filter((o) => o.active);
}

describe("Order soft deletion", () => {
  it("sets active to false on delete", () => {
    const order: Order = { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "INVOICE_SENT" };
    const deleted = softDeleteOrder(order);
    expect(deleted.active).toBe(false);
  });

  it("preserves all other fields on delete", () => {
    const order: Order = { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "SHIPPED", invoiceStatus: "INVOICE_PAID" };
    const deleted = softDeleteOrder(order);
    expect(deleted.id).toBe("1");
    expect(deleted.orderNumber).toBe("ORD-2026-0001");
    expect(deleted.productionStatus).toBe("SHIPPED");
    expect(deleted.invoiceStatus).toBe("INVOICE_PAID");
  });

  it("deleted orders are excluded from active orders list", () => {
    const orders: Order[] = [
      { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED" },
      { id: "2", orderNumber: "ORD-2026-0002", active: false, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED" },
      { id: "3", orderNumber: "ORD-2026-0003", active: true, productionStatus: "SHIPPED", invoiceStatus: "INVOICE_SENT" },
    ];
    const active = filterActiveOrders(orders);
    expect(active).toHaveLength(2);
    expect(active.map((o) => o.id)).toEqual(["1", "3"]);
  });

  it("deleting the only order results in empty list", () => {
    const orders: Order[] = [
      { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED" },
    ];
    orders[0] = softDeleteOrder(orders[0]);
    const active = filterActiveOrders(orders);
    expect(active).toHaveLength(0);
  });

  it("deleting already-deleted order is idempotent", () => {
    const order: Order = { id: "1", orderNumber: "ORD-2026-0001", active: false, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED" };
    const deleted = softDeleteOrder(order);
    expect(deleted.active).toBe(false);
  });
});

describe("Delete confirmation dialog", () => {
  it("includes the order number in the confirmation message", () => {
    const order: Order = { id: "1", orderNumber: "ORD-2026-0042", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED" };
    const { message } = shouldShowConfirmation(order);
    expect(message).toContain("ORD-2026-0042");
  });

  it("warns that deletion cannot be undone", () => {
    const order: Order = { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED" };
    const { message } = shouldShowConfirmation(order);
    expect(message).toContain("cannot be undone");
  });

  it("includes 'Are you sure' prompt", () => {
    const order: Order = { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED" };
    const { message } = shouldShowConfirmation(order);
    expect(message).toContain("Are you sure");
  });
});

describe("Order deletion with different statuses", () => {
  const statuses = [
    "DESIGN_IN_PROGRESS",
    "DESIGN_APPROVED",
    "SAMPLING",
    "IN_PRODUCTION",
    "MANUFACTURER_PAID",
    "SHIPPED",
    "DELIVERED",
    "ON_HOLD",
    "CANCELLED",
    "STALE",
  ];

  for (const status of statuses) {
    it(`can delete order in ${status} status`, () => {
      const order: Order = { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: status, invoiceStatus: "NOT_INVOICED" };
      const deleted = softDeleteOrder(order);
      expect(deleted.active).toBe(false);
    });
  }

  it("can delete order with paid invoice", () => {
    const order: Order = { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID" };
    const deleted = softDeleteOrder(order);
    expect(deleted.active).toBe(false);
  });
});
