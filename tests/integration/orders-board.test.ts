import { describe, it, expect } from "vitest";
import { vi, beforeEach, afterEach } from "vitest";
import {
  groupOrdersByStatus,
  getExcludedOrders,
  isValidDrop,
  getProductionDaysIndicator,
  getDeliveredOverdueIndicator,
  sortDeliveredOrders,
  BOARD_COLUMNS,
  type BoardOrder,
} from "@/components/orders/board-utils";

function makeOrder(overrides: Partial<BoardOrder> = {}): BoardOrder {
  return {
    id: "test-id",
    orderNumber: "ORD-2026-0001",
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
    client: { id: "c1", name: "Test Client" },
    manufacturer: { id: "m1", name: "Test Mfr" },
    financials: { invoiceTotal: 3500, manufacturerCostTotal: 1400, manufacturerAmountPaid: 0, manufacturerPaid: false },
    clientActionRequired: false,
    clientActionType: null,
    clientFollowupCount: 0,
    clientNextFollowup: null,
    _count: { lineItems: 5 },
    ...overrides,
  };
}

describe("Orders board view integration", () => {
  describe("Drag status update logic", () => {
    function simulateDrag(
      orders: BoardOrder[],
      orderId: string,
      targetStatus: string
    ): { shouldUpdate: boolean; newStatus?: string; reason?: string } {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { shouldUpdate: false, reason: "order not found" };
      if (order.productionStatus === targetStatus) return { shouldUpdate: false, reason: "same column" };
      if (!isValidDrop(targetStatus)) return { shouldUpdate: false, reason: "invalid target" };
      return { shouldUpdate: true, newStatus: targetStatus };
    }

    it("allows drag from IN_PRODUCTION to SHIPPED", () => {
      const orders = [makeOrder({ id: "1", productionStatus: "IN_PRODUCTION" })];
      const result = simulateDrag(orders, "1", "SHIPPED");
      expect(result.shouldUpdate).toBe(true);
      expect(result.newStatus).toBe("SHIPPED");
    });

    it("allows drag from DESIGN_IN_PROGRESS to SAMPLING", () => {
      const orders = [makeOrder({ id: "1", productionStatus: "DESIGN_IN_PROGRESS" })];
      const result = simulateDrag(orders, "1", "SAMPLING");
      expect(result.shouldUpdate).toBe(true);
    });

    it("rejects drag to same column", () => {
      const orders = [makeOrder({ id: "1", productionStatus: "IN_PRODUCTION" })];
      const result = simulateDrag(orders, "1", "IN_PRODUCTION");
      expect(result.shouldUpdate).toBe(false);
      expect(result.reason).toBe("same column");
    });

    it("rejects drag to CANCELLED", () => {
      const orders = [makeOrder({ id: "1", productionStatus: "IN_PRODUCTION" })];
      const result = simulateDrag(orders, "1", "CANCELLED");
      expect(result.shouldUpdate).toBe(false);
      expect(result.reason).toBe("invalid target");
    });

    it("rejects drag to ON_HOLD", () => {
      const orders = [makeOrder({ id: "1", productionStatus: "IN_PRODUCTION" })];
      const result = simulateDrag(orders, "1", "ON_HOLD");
      expect(result.shouldUpdate).toBe(false);
    });

    it("rejects drag of non-existent order", () => {
      const result = simulateDrag([], "nonexistent", "SHIPPED");
      expect(result.shouldUpdate).toBe(false);
    });

    it("allows backwards drag (SHIPPED to IN_PRODUCTION)", () => {
      const orders = [makeOrder({ id: "1", productionStatus: "SHIPPED" })];
      const result = simulateDrag(orders, "1", "IN_PRODUCTION");
      expect(result.shouldUpdate).toBe(true);
    });
  });

  describe("Board with filters applied", () => {
    const allOrders = [
      makeOrder({ id: "1", productionStatus: "IN_PRODUCTION", orderType: "NEW", client: { id: "c1", name: "Brush Creek" } }),
      makeOrder({ id: "2", productionStatus: "IN_PRODUCTION", orderType: "REORDER", client: { id: "c2", name: "Deer Valley" } }),
      makeOrder({ id: "3", productionStatus: "SHIPPED", orderType: "NEW", client: { id: "c3", name: "Gasparilla" } }),
      makeOrder({ id: "4", productionStatus: "ON_HOLD", orderType: "NEW", client: { id: "c4", name: "Eldorado" } }),
    ];

    it("search filter reduces board orders", () => {
      const filtered = allOrders.filter((o) => o.client.name.toLowerCase().includes("brush"));
      const groups = groupOrdersByStatus(filtered);
      expect(groups["IN_PRODUCTION"]).toHaveLength(1);
      expect(groups["SHIPPED"]).toHaveLength(0);
    });

    it("type filter works with board", () => {
      const filtered = allOrders.filter((o) => o.orderType === "REORDER");
      const groups = groupOrdersByStatus(filtered);
      expect(groups["IN_PRODUCTION"]).toHaveLength(1);
      expect(groups["IN_PRODUCTION"][0].client.name).toBe("Deer Valley");
    });

    it("excluded orders appear separately", () => {
      const excluded = getExcludedOrders(allOrders);
      expect(excluded).toHaveLength(1);
      expect(excluded[0].client.name).toBe("Eldorado");
    });
  });

  describe("View toggle state", () => {
    it("table and board receive same filtered data", () => {
      const orders = [
        makeOrder({ id: "1", productionStatus: "IN_PRODUCTION" }),
        makeOrder({ id: "2", productionStatus: "SHIPPED" }),
      ];
      // Same array goes to both views — filters apply before view selection
      const groups = groupOrdersByStatus(orders);
      const totalInBoard = Object.values(groups).reduce((s, arr) => s + arr.length, 0);
      expect(totalInBoard).toBe(orders.length);
    });

    it("switching views preserves order count", () => {
      const orders = [
        makeOrder({ id: "1" }),
        makeOrder({ id: "2" }),
        makeOrder({ id: "3" }),
      ];
      // Table shows sorted.length, board shows sum of all columns
      const groups = groupOrdersByStatus(orders);
      const boardTotal = Object.values(groups).reduce((s, arr) => s + arr.length, 0);
      expect(boardTotal).toBe(orders.length);
    });
  });

  describe("Empty board state", () => {
    it("all columns empty when no orders", () => {
      const groups = groupOrdersByStatus([]);
      for (const col of BOARD_COLUMNS) {
        expect(groups[col.status]).toHaveLength(0);
      }
    });

    it("no excluded orders when empty", () => {
      expect(getExcludedOrders([])).toHaveLength(0);
    });
  });

  describe("Column order matches pipeline", () => {
    it("columns are in chronological pipeline order", () => {
      const statuses = BOARD_COLUMNS.map((c) => c.status);
      expect(statuses.indexOf("DESIGN_IN_PROGRESS")).toBeLessThan(statuses.indexOf("DESIGN_APPROVED"));
      expect(statuses.indexOf("DESIGN_APPROVED")).toBeLessThan(statuses.indexOf("SAMPLING"));
      expect(statuses.indexOf("SAMPLING")).toBeLessThan(statuses.indexOf("IN_PRODUCTION"));
      expect(statuses.indexOf("IN_PRODUCTION")).toBeLessThan(statuses.indexOf("SHIPPED"));
      expect(statuses.indexOf("SHIPPED")).toBeLessThan(statuses.indexOf("DELIVERED"));
    });

    it("has 9 columns (MANUFACTURER_PAID merged into IN_PRODUCTION)", () => {
      expect(BOARD_COLUMNS).toHaveLength(9);
      expect(BOARD_COLUMNS.map((c) => c.status)).not.toContain("MANUFACTURER_PAID");
    });
  });

  describe("MANUFACTURER_PAID merge", () => {
    it("MANUFACTURER_PAID orders appear in IN_PRODUCTION column", () => {
      const orders = [
        makeOrder({ id: "1", productionStatus: "MANUFACTURER_PAID" }),
        makeOrder({ id: "2", productionStatus: "IN_PRODUCTION" }),
      ];
      const groups = groupOrdersByStatus(orders);
      expect(groups["IN_PRODUCTION"]).toHaveLength(2);
    });
  });

  describe("Production days indicator on board", () => {
    const now = new Date("2026-03-27T12:00:00Z");

    it("shows production timer for IN_PRODUCTION orders in board view", () => {
      const orders = [
        makeOrder({ id: "1", productionStatus: "IN_PRODUCTION", inProductionDate: "2026-03-01T00:00:00Z" }),
        makeOrder({ id: "2", productionStatus: "IN_PRODUCTION", inProductionDate: "2026-03-20T00:00:00Z" }),
        makeOrder({ id: "3", productionStatus: "SHIPPED" }),
      ];
      const groups = groupOrdersByStatus(orders);
      // Both IN_PRODUCTION orders should have indicators
      for (const order of groups["IN_PRODUCTION"]) {
        const indicator = getProductionDaysIndicator(order, now);
        expect(indicator).not.toBeNull();
      }
      // SHIPPED orders should NOT have indicators
      for (const order of groups["SHIPPED"]) {
        const indicator = getProductionDaysIndicator(order, now);
        expect(indicator).toBeNull();
      }
    });

    it("MANUFACTURER_PAID orders in IN_PRODUCTION column also show timer", () => {
      const orders = [
        makeOrder({ id: "1", productionStatus: "MANUFACTURER_PAID", inProductionDate: "2026-03-10T00:00:00Z" }),
      ];
      const groups = groupOrdersByStatus(orders);
      expect(groups["IN_PRODUCTION"]).toHaveLength(1);
      const indicator = getProductionDaysIndicator(groups["IN_PRODUCTION"][0], now);
      expect(indicator).not.toBeNull();
      expect(indicator!.days).toBe(17);
    });

    it("orders without inProductionDate gracefully show no indicator", () => {
      const orders = [
        makeOrder({ id: "1", productionStatus: "IN_PRODUCTION", inProductionDate: null }),
      ];
      const groups = groupOrdersByStatus(orders);
      const indicator = getProductionDaysIndicator(groups["IN_PRODUCTION"][0], now);
      expect(indicator).toBeNull();
    });

    it("color scale progresses from green to red across board orders", () => {
      const orders = [
        makeOrder({ id: "fresh", productionStatus: "IN_PRODUCTION", inProductionDate: "2026-03-26T00:00:00Z" }),
        makeOrder({ id: "mid", productionStatus: "IN_PRODUCTION", inProductionDate: "2026-02-25T00:00:00Z" }),
        makeOrder({ id: "old", productionStatus: "IN_PRODUCTION", inProductionDate: "2026-01-26T00:00:00Z" }),
      ];
      const groups = groupOrdersByStatus(orders);
      const indicators = groups["IN_PRODUCTION"].map(o => getProductionDaysIndicator(o, now)!);

      // Fresh order should be greenish (high hue)
      expect(indicators[0].color).toMatch(/hsl\(1[01]\d/); // hue ~110-120
      // Mid order should be yellowish (hue ~60)
      expect(indicators[1].color).toMatch(/hsl\([4-7]\d/); // hue ~40-70
      // Old order should be red (hue 0)
      expect(indicators[2].color).toBe("hsl(0, 80%, 42%)");
    });
  });

  describe("Delivered column with overdue payment sorting", () => {
    const now = new Date("2026-03-27T12:00:00Z");

    it("unpaid-invoiced delivered orders appear at top of column", () => {
      const orders = [
        makeOrder({ id: "paid", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID", deliveredDate: "2026-03-01T00:00:00Z" }),
        makeOrder({ id: "not-invoiced", productionStatus: "DELIVERED", invoiceStatus: "NOT_INVOICED" }),
        makeOrder({ id: "unpaid-old", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-02-01T00:00:00Z" }),
        makeOrder({ id: "unpaid-recent", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_OVERDUE", deliveredDate: "2026-03-15T00:00:00Z" }),
      ];
      const groups = groupOrdersByStatus(orders);
      const delivered = groups["DELIVERED"];
      // Unpaid orders should be first, sorted by delivery date (oldest first)
      expect(delivered[0].id).toBe("unpaid-old");
      expect(delivered[1].id).toBe("unpaid-recent");
      // Paid/not-invoiced follow
      expect(["paid", "not-invoiced"]).toContain(delivered[2].id);
      expect(["paid", "not-invoiced"]).toContain(delivered[3].id);
    });

    it("overdue indicators only show for unpaid-invoiced delivered orders", () => {
      const orders = [
        makeOrder({ id: "unpaid", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-10T00:00:00Z" }),
        makeOrder({ id: "paid", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID", deliveredDate: "2026-03-01T00:00:00Z" }),
        makeOrder({ id: "not-invoiced", productionStatus: "DELIVERED", invoiceStatus: "NOT_INVOICED" }),
      ];
      const groups = groupOrdersByStatus(orders);
      const indicators = groups["DELIVERED"].map(o => ({
        id: o.id,
        indicator: getDeliveredOverdueIndicator(o, now),
      }));
      expect(indicators.find(i => i.id === "unpaid")!.indicator).not.toBeNull();
      expect(indicators.find(i => i.id === "paid")!.indicator).toBeNull();
      expect(indicators.find(i => i.id === "not-invoiced")!.indicator).toBeNull();
    });

    it("production timer and overdue payment are mutually exclusive by status", () => {
      const orders = [
        makeOrder({ id: "prod", productionStatus: "IN_PRODUCTION", inProductionDate: "2026-03-01T00:00:00Z" }),
        makeOrder({ id: "delivered", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-10T00:00:00Z" }),
      ];
      const groups = groupOrdersByStatus(orders);
      // IN_PRODUCTION order: has production timer, no overdue
      const prodOrder = groups["IN_PRODUCTION"][0];
      expect(getProductionDaysIndicator(prodOrder, now)).not.toBeNull();
      expect(getDeliveredOverdueIndicator(prodOrder, now)).toBeNull();
      // DELIVERED order: no production timer, has overdue
      const delOrder = groups["DELIVERED"][0];
      expect(getProductionDaysIndicator(delOrder, now)).toBeNull();
      expect(getDeliveredOverdueIndicator(delOrder, now)).not.toBeNull();
    });

    it("full board scenario: mixed statuses with indicators", () => {
      const orders = [
        makeOrder({ id: "design", productionStatus: "DESIGN_IN_PROGRESS" }),
        makeOrder({ id: "prod-10d", productionStatus: "IN_PRODUCTION", inProductionDate: "2026-03-17T00:00:00Z" }),
        makeOrder({ id: "prod-50d", productionStatus: "IN_PRODUCTION", inProductionDate: "2026-02-05T00:00:00Z" }),
        makeOrder({ id: "shipped", productionStatus: "SHIPPED" }),
        makeOrder({ id: "delivered-paid", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID", deliveredDate: "2026-03-01T00:00:00Z" }),
        makeOrder({ id: "delivered-unpaid", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-05T00:00:00Z" }),
      ];
      const groups = groupOrdersByStatus(orders);

      // Design: no indicators
      expect(getProductionDaysIndicator(groups["DESIGN_IN_PROGRESS"][0], now)).toBeNull();
      expect(getDeliveredOverdueIndicator(groups["DESIGN_IN_PROGRESS"][0], now)).toBeNull();

      // Production: timer only
      expect(getProductionDaysIndicator(groups["IN_PRODUCTION"][0], now)!.days).toBe(10);
      expect(getProductionDaysIndicator(groups["IN_PRODUCTION"][1], now)!.days).toBe(50);

      // Shipped: no indicators
      expect(getProductionDaysIndicator(groups["SHIPPED"][0], now)).toBeNull();

      // Delivered: unpaid first, with overdue indicator
      expect(groups["DELIVERED"][0].id).toBe("delivered-unpaid");
      expect(getDeliveredOverdueIndicator(groups["DELIVERED"][0], now)!.days).toBe(22);
      expect(getDeliveredOverdueIndicator(groups["DELIVERED"][1], now)).toBeNull();
    });
  });
});
