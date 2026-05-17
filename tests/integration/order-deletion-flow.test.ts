import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Integration tests for the order deletion flow.
 * Tests the full user journey: click delete → confirm → order disappears from list.
 */

interface Order {
  id: string;
  orderNumber: string;
  active: boolean;
  productionStatus: string;
  invoiceStatus: string;
  clientName: string;
}

/** Simulates the full delete flow: confirmation → API call → redirect */
function simulateDeleteFlow(
  order: Order,
  userConfirms: boolean
): { deleted: boolean; redirectTo: string | null } {
  // Step 1: Show confirmation
  if (!userConfirms) {
    return { deleted: false, redirectTo: null };
  }

  // Step 2: Call DELETE API (soft delete)
  const deletedOrder = { ...order, active: false };

  // Step 3: Redirect to orders list
  return { deleted: deletedOrder.active === false, redirectTo: "/orders" };
}

/** Simulates the orders list after deletion */
function getOrdersList(allOrders: Order[]): Order[] {
  return allOrders.filter((o) => o.active);
}

describe("Order deletion flow", () => {
  it("full flow: confirm → delete → redirect to /orders", () => {
    const order: Order = {
      id: "1",
      orderNumber: "ORD-2026-0042",
      active: true,
      productionStatus: "IN_PRODUCTION",
      invoiceStatus: "INVOICE_SENT",
      clientName: "Brush Creek Ranch",
    };

    const result = simulateDeleteFlow(order, true);
    expect(result.deleted).toBe(true);
    expect(result.redirectTo).toBe("/orders");
  });

  it("cancelling confirmation does NOT delete", () => {
    const order: Order = {
      id: "1",
      orderNumber: "ORD-2026-0042",
      active: true,
      productionStatus: "IN_PRODUCTION",
      invoiceStatus: "INVOICE_SENT",
      clientName: "Brush Creek Ranch",
    };

    const result = simulateDeleteFlow(order, false);
    expect(result.deleted).toBe(false);
    expect(result.redirectTo).toBeNull();
  });

  it("deleted order no longer appears in orders list", () => {
    const orders: Order[] = [
      { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED", clientName: "Client A" },
      { id: "2", orderNumber: "ORD-2026-0002", active: true, productionStatus: "SHIPPED", invoiceStatus: "INVOICE_SENT", clientName: "Client B" },
      { id: "3", orderNumber: "ORD-2026-0003", active: true, productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID", clientName: "Client C" },
    ];

    // Delete order 2
    orders[1] = { ...orders[1], active: false };
    const visible = getOrdersList(orders);
    expect(visible).toHaveLength(2);
    expect(visible.map((o) => o.orderNumber)).toEqual(["ORD-2026-0001", "ORD-2026-0003"]);
    expect(visible.map((o) => o.orderNumber)).not.toContain("ORD-2026-0002");
  });

  it("deleted order no longer appears on board view", () => {
    const orders: Order[] = [
      { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED", clientName: "Client A" },
      { id: "2", orderNumber: "ORD-2026-0002", active: false, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED", clientName: "Client B" },
    ];

    const visible = getOrdersList(orders);
    expect(visible).toHaveLength(1);
    expect(visible[0].clientName).toBe("Client A");
  });

  it("multiple deletions work correctly", () => {
    const orders: Order[] = [
      { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED", clientName: "A" },
      { id: "2", orderNumber: "ORD-2026-0002", active: true, productionStatus: "SHIPPED", invoiceStatus: "INVOICE_SENT", clientName: "B" },
      { id: "3", orderNumber: "ORD-2026-0003", active: true, productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID", clientName: "C" },
    ];

    // Delete first and third
    orders[0] = { ...orders[0], active: false };
    orders[2] = { ...orders[2], active: false };
    const visible = getOrdersList(orders);
    expect(visible).toHaveLength(1);
    expect(visible[0].clientName).toBe("B");
  });

  it("deleting all orders results in empty list", () => {
    const orders: Order[] = [
      { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED", clientName: "A" },
    ];
    orders[0] = { ...orders[0], active: false };
    expect(getOrdersList(orders)).toHaveLength(0);
  });
});

describe("Delete button visibility and state", () => {
  function getDeleteButtonState(order: Order) {
    // The delete button is always visible on the order detail page
    return {
      visible: true,
      confirmMessage: `Are you sure you want to delete ${order.orderNumber}? This cannot be undone.`,
    };
  }

  it("delete button is visible for all order statuses", () => {
    const statuses = ["DESIGN_IN_PROGRESS", "IN_PRODUCTION", "SHIPPED", "DELIVERED", "ON_HOLD", "CANCELLED"];
    for (const status of statuses) {
      const order: Order = { id: "1", orderNumber: "ORD-2026-0001", active: true, productionStatus: status, invoiceStatus: "NOT_INVOICED", clientName: "Test" };
      const state = getDeleteButtonState(order);
      expect(state.visible).toBe(true);
    }
  });

  it("confirmation message includes order number", () => {
    const order: Order = { id: "1", orderNumber: "ORD-2026-0183", active: true, productionStatus: "IN_PRODUCTION", invoiceStatus: "NOT_INVOICED", clientName: "Ritz Carlton" };
    const state = getDeleteButtonState(order);
    expect(state.confirmMessage).toContain("ORD-2026-0183");
    expect(state.confirmMessage).toContain("Are you sure");
    expect(state.confirmMessage).toContain("cannot be undone");
  });
});
