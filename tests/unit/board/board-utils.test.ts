import { describe, it, expect } from "vitest";
import {
  BOARD_COLUMNS,
  EXCLUDED_STATUSES,
  groupOrdersByStatus,
  getExcludedOrders,
  isValidDrop,
  getColumnLabel,
  sortDeliveredOrders,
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

describe("Board columns configuration", () => {
  it("has 9 active columns", () => {
    expect(BOARD_COLUMNS).toHaveLength(9);
  });

  it("starts with CONFIRMED_INTEREST and ends with STALE", () => {
    expect(BOARD_COLUMNS[0].status).toBe("CONFIRMED_INTEREST");
    expect(BOARD_COLUMNS[8].status).toBe("STALE");
  });

  it("excludes ON_HOLD, CANCELLED, and MANUFACTURER_PAID", () => {
    const statuses = BOARD_COLUMNS.map((c) => c.status);
    expect(statuses).not.toContain("ON_HOLD");
    expect(statuses).not.toContain("CANCELLED");
    expect(statuses).not.toContain("MANUFACTURER_PAID");
  });

  it("includes STALE as the last column", () => {
    const statuses = BOARD_COLUMNS.map((c) => c.status);
    expect(statuses).toContain("STALE");
    expect(statuses[statuses.length - 1]).toBe("STALE");
  });

  it("EXCLUDED_STATUSES has ON_HOLD and CANCELLED", () => {
    expect(EXCLUDED_STATUSES).toContain("ON_HOLD");
    expect(EXCLUDED_STATUSES).toContain("CANCELLED");
  });
});

describe("groupOrdersByStatus", () => {
  it("groups orders into correct columns", () => {
    const orders = [
      makeOrder({ id: "1", productionStatus: "IN_PRODUCTION" }),
      makeOrder({ id: "2", productionStatus: "IN_PRODUCTION" }),
      makeOrder({ id: "3", productionStatus: "SHIPPED" }),
      makeOrder({ id: "4", productionStatus: "DESIGN_IN_PROGRESS" }),
    ];
    const groups = groupOrdersByStatus(orders);
    expect(groups["IN_PRODUCTION"]).toHaveLength(2);
    expect(groups["SHIPPED"]).toHaveLength(1);
    expect(groups["DESIGN_IN_PROGRESS"]).toHaveLength(1);
  });

  it("returns empty arrays for statuses with no orders", () => {
    const orders = [makeOrder({ productionStatus: "IN_PRODUCTION" })];
    const groups = groupOrdersByStatus(orders);
    expect(groups["DESIGN_IN_PROGRESS"]).toHaveLength(0);
    expect(groups["SAMPLING"]).toHaveLength(0);
    expect(groups["DELIVERED"]).toHaveLength(0);
  });

  it("always has all 9 column keys", () => {
    const groups = groupOrdersByStatus([]);
    expect(Object.keys(groups)).toHaveLength(9);
    for (const col of BOARD_COLUMNS) {
      expect(groups[col.status]).toBeDefined();
      expect(groups[col.status]).toHaveLength(0);
    }
  });

  it("merges MANUFACTURER_PAID orders into IN_PRODUCTION column", () => {
    const orders = [
      makeOrder({ id: "1", productionStatus: "IN_PRODUCTION" }),
      makeOrder({ id: "2", productionStatus: "MANUFACTURER_PAID" }),
    ];
    const groups = groupOrdersByStatus(orders);
    expect(groups["IN_PRODUCTION"]).toHaveLength(2);
    expect(groups["MANUFACTURER_PAID"]).toBeUndefined();
  });

  it("excludes ON_HOLD and CANCELLED from columns", () => {
    const orders = [
      makeOrder({ id: "1", productionStatus: "ON_HOLD" }),
      makeOrder({ id: "2", productionStatus: "CANCELLED" }),
      makeOrder({ id: "3", productionStatus: "IN_PRODUCTION" }),
    ];
    const groups = groupOrdersByStatus(orders);
    expect(groups["ON_HOLD"]).toBeUndefined();
    expect(groups["CANCELLED"]).toBeUndefined();
    expect(groups["IN_PRODUCTION"]).toHaveLength(1);
  });

  it("handles all orders in same status", () => {
    const orders = [
      makeOrder({ id: "1", productionStatus: "SHIPPED" }),
      makeOrder({ id: "2", productionStatus: "SHIPPED" }),
      makeOrder({ id: "3", productionStatus: "SHIPPED" }),
    ];
    const groups = groupOrdersByStatus(orders);
    expect(groups["SHIPPED"]).toHaveLength(3);
    expect(groups["IN_PRODUCTION"]).toHaveLength(0);
  });
});

describe("getExcludedOrders", () => {
  it("returns ON_HOLD and CANCELLED orders", () => {
    const orders = [
      makeOrder({ id: "1", productionStatus: "ON_HOLD" }),
      makeOrder({ id: "2", productionStatus: "CANCELLED" }),
      makeOrder({ id: "3", productionStatus: "IN_PRODUCTION" }),
    ];
    const excluded = getExcludedOrders(orders);
    expect(excluded).toHaveLength(2);
    expect(excluded.map((o) => o.id)).toContain("1");
    expect(excluded.map((o) => o.id)).toContain("2");
  });

  it("returns empty array when none excluded", () => {
    const orders = [
      makeOrder({ productionStatus: "IN_PRODUCTION" }),
      makeOrder({ productionStatus: "SHIPPED" }),
    ];
    expect(getExcludedOrders(orders)).toHaveLength(0);
  });

  it("returns empty array for empty input", () => {
    expect(getExcludedOrders([])).toHaveLength(0);
  });
});

describe("isValidDrop", () => {
  it("returns true for all 6 board column statuses", () => {
    for (const col of BOARD_COLUMNS) {
      expect(isValidDrop(col.status)).toBe(true);
    }
  });

  it("returns false for CANCELLED", () => {
    expect(isValidDrop("CANCELLED")).toBe(false);
  });

  it("returns false for ON_HOLD", () => {
    expect(isValidDrop("ON_HOLD")).toBe(false);
  });

  it("returns false for empty string", () => {
    expect(isValidDrop("")).toBe(false);
  });

  it("returns false for arbitrary strings", () => {
    expect(isValidDrop("INVALID")).toBe(false);
    expect(isValidDrop("in_production")).toBe(false);
  });
});

describe("getColumnLabel", () => {
  it("returns correct labels for known statuses", () => {
    expect(getColumnLabel("DESIGN_IN_PROGRESS")).toBe("Design In Progress");
    expect(getColumnLabel("IN_PRODUCTION")).toBe("In Production");
    expect(getColumnLabel("DELIVERED")).toBe("Delivered");
  });

  it("falls back to formatted string for unknown statuses", () => {
    expect(getColumnLabel("SOME_STATUS")).toBe("some status");
  });
});

describe("sortDeliveredOrders", () => {
  it("puts unpaid-invoiced orders first", () => {
    const orders = [
      makeOrder({ id: "paid", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID", deliveredDate: "2026-03-01T00:00:00Z" }),
      makeOrder({ id: "unpaid", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-10T00:00:00Z" }),
      makeOrder({ id: "not-invoiced", productionStatus: "DELIVERED", invoiceStatus: "NOT_INVOICED", deliveredDate: "2026-03-05T00:00:00Z" }),
    ];
    const sorted = sortDeliveredOrders(orders);
    expect(sorted[0].id).toBe("unpaid");
  });

  it("sorts multiple unpaid orders by delivery date ascending (longest overdue first)", () => {
    const orders = [
      makeOrder({ id: "recent", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-20T00:00:00Z" }),
      makeOrder({ id: "oldest", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_OVERDUE", deliveredDate: "2026-02-01T00:00:00Z" }),
      makeOrder({ id: "middle", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-10T00:00:00Z" }),
    ];
    const sorted = sortDeliveredOrders(orders);
    expect(sorted[0].id).toBe("oldest");
    expect(sorted[1].id).toBe("middle");
    expect(sorted[2].id).toBe("recent");
  });

  it("keeps paid/not-invoiced orders after unpaid ones", () => {
    const orders = [
      makeOrder({ id: "paid-1", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID" }),
      makeOrder({ id: "overdue", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_OVERDUE", deliveredDate: "2026-02-01T00:00:00Z" }),
      makeOrder({ id: "paid-2", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID" }),
    ];
    const sorted = sortDeliveredOrders(orders);
    expect(sorted[0].id).toBe("overdue");
    expect(sorted.slice(1).map(o => o.id)).toEqual(expect.arrayContaining(["paid-1", "paid-2"]));
  });

  it("handles empty array", () => {
    expect(sortDeliveredOrders([])).toEqual([]);
  });

  it("handles single order", () => {
    const orders = [makeOrder({ id: "only", productionStatus: "DELIVERED" })];
    const sorted = sortDeliveredOrders(orders);
    expect(sorted).toHaveLength(1);
    expect(sorted[0].id).toBe("only");
  });

  it("handles all orders being paid (no reordering needed)", () => {
    const orders = [
      makeOrder({ id: "a", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID" }),
      makeOrder({ id: "b", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID" }),
    ];
    const sorted = sortDeliveredOrders(orders);
    expect(sorted).toHaveLength(2);
  });

  it("handles unpaid orders with null deliveredDate (sorts to end of unpaid group)", () => {
    const orders = [
      makeOrder({ id: "no-date", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: null }),
      makeOrder({ id: "has-date", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-01T00:00:00Z" }),
    ];
    const sorted = sortDeliveredOrders(orders);
    expect(sorted[0].id).toBe("has-date");
    expect(sorted[1].id).toBe("no-date");
  });

  it("does not mutate the original array", () => {
    const orders = [
      makeOrder({ id: "b", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID" }),
      makeOrder({ id: "a", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-01T00:00:00Z" }),
    ];
    const original = [...orders];
    sortDeliveredOrders(orders);
    expect(orders[0].id).toBe(original[0].id);
  });
});

describe("groupOrdersByStatus sorts delivered column", () => {
  it("delivered column has unpaid-invoiced orders first", () => {
    const orders = [
      makeOrder({ id: "paid", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_PAID", deliveredDate: "2026-03-01T00:00:00Z" }),
      makeOrder({ id: "unpaid", productionStatus: "DELIVERED", invoiceStatus: "INVOICE_SENT", deliveredDate: "2026-03-10T00:00:00Z" }),
      makeOrder({ id: "not-invoiced", productionStatus: "DELIVERED", invoiceStatus: "NOT_INVOICED" }),
    ];
    const groups = groupOrdersByStatus(orders);
    expect(groups["DELIVERED"][0].id).toBe("unpaid");
  });

  it("other columns are not sorted by invoice status", () => {
    const orders = [
      makeOrder({ id: "1", productionStatus: "IN_PRODUCTION", invoiceStatus: "INVOICE_PAID" }),
      makeOrder({ id: "2", productionStatus: "IN_PRODUCTION", invoiceStatus: "INVOICE_SENT" }),
    ];
    const groups = groupOrdersByStatus(orders);
    // Original order preserved (not sorted by invoice status)
    expect(groups["IN_PRODUCTION"][0].id).toBe("1");
  });
});
