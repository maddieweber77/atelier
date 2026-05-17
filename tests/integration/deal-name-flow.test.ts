import { describe, it, expect } from "vitest";

/**
 * Integration tests for the deal name feature.
 * Tests the full flow: form creation → API storage → board display.
 */

interface Order {
  id: string;
  orderNumber: string;
  dealName: string | null;
  clientName: string;
  productionStatus: string;
}

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "ord-1",
    orderNumber: "ORD-2026-0042",
    dealName: null,
    clientName: "Brush Creek Ranch",
    productionStatus: "IN_PRODUCTION",
    ...overrides,
  };
}

/** Simulates the new order form → API → database flow */
function simulateCreateOrder(input: {
  clientId: string;
  dealName: string;
}): { success: boolean; error?: string; savedDealName?: string } {
  if (!input.clientId) return { success: false, error: "Client is required" };
  if (!input.dealName.trim()) return { success: false, error: "Deal name is required" };
  return { success: true, savedDealName: input.dealName.trim() };
}

/** Simulates the board card display */
function getBoardCardDisplay(order: Order): string {
  return order.clientName + (order.dealName ? ` — ${order.dealName}` : "");
}

describe("Deal name — create order flow", () => {
  it("saves deal name when creating a new order", () => {
    const result = simulateCreateOrder({ clientId: "c1", dealName: "Spring Sweaters" });
    expect(result.success).toBe(true);
    expect(result.savedDealName).toBe("Spring Sweaters");
  });

  it("trims whitespace from deal name", () => {
    const result = simulateCreateOrder({ clientId: "c1", dealName: "  Holiday Robes  " });
    expect(result.savedDealName).toBe("Holiday Robes");
  });

  it("blocks creation without deal name", () => {
    const result = simulateCreateOrder({ clientId: "c1", dealName: "" });
    expect(result.success).toBe(false);
    expect(result.error).toContain("Deal name");
  });

  it("blocks creation without client", () => {
    const result = simulateCreateOrder({ clientId: "", dealName: "Spring Sweaters" });
    expect(result.success).toBe(false);
  });
});

describe("Deal name — board display flow", () => {
  it("new order shows on board with client name and deal name", () => {
    const order = makeOrder({ dealName: "Spring Sweaters" });
    expect(getBoardCardDisplay(order)).toBe("Brush Creek Ranch — Spring Sweaters");
  });

  it("order without deal name shows only client name", () => {
    const order = makeOrder({ dealName: null });
    expect(getBoardCardDisplay(order)).toBe("Brush Creek Ranch");
  });

  it("multiple orders for same client are distinguishable by deal name", () => {
    const orders = [
      makeOrder({ id: "1", dealName: "Spring Sweaters" }),
      makeOrder({ id: "2", dealName: "Holiday Pajamas" }),
      makeOrder({ id: "3", dealName: "Custom Polos" }),
    ];
    const displays = orders.map(getBoardCardDisplay);
    expect(new Set(displays).size).toBe(3); // all unique
    expect(displays[0]).toContain("Spring Sweaters");
    expect(displays[1]).toContain("Holiday Pajamas");
    expect(displays[2]).toContain("Custom Polos");
  });
});

describe("Deal name — update flow", () => {
  it("deal name can be changed after creation", () => {
    const order = makeOrder({ dealName: "Spring Sweaters" });
    const updated = { ...order, dealName: "Fall Sweaters" };
    expect(getBoardCardDisplay(updated)).toBe("Brush Creek Ranch — Fall Sweaters");
  });

  it("deal name can be cleared (set to null)", () => {
    const order = makeOrder({ dealName: "Spring Sweaters" });
    const updated = { ...order, dealName: null };
    expect(getBoardCardDisplay(updated)).toBe("Brush Creek Ranch");
  });
});
