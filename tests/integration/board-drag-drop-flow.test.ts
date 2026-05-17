import { describe, it, expect } from "vitest";
import {
  isValidDrop,
  groupOrdersByStatus,
  BOARD_COLUMNS,
  type BoardOrder,
} from "@/components/orders/board-utils";

// ─── Board Drag-Drop Integration ───────────────────────
// End-to-end: cards in columns → drag → resolve target → update.

function makeOrder(overrides: Partial<BoardOrder> & { id: string; productionStatus: string }): BoardOrder {
  return {
    orderNumber: "SS-001",
    dealName: null,
    dealOwner: null,
    isSample: false,
    orderType: "NEW",
    invoiceStatus: "NOT_INVOICED",
    createdAt: "2026-03-15T00:00:00Z",
    inProductionDate: null,
    deliveredDate: null,
    invoicedDate: null,
    estimatedShipDate: null,
    specialDeadline: null,
    specialDeadlineNote: null,
    client: { id: "c1", name: "Test Client" },
    manufacturer: null,
    financials: null,
    clientActionRequired: false,
    clientActionType: null,
    clientFollowupCount: 0,
    clientNextFollowup: null,
    _count: { lineItems: 1 },
    ...overrides,
  };
}

describe("Drag-drop between populated columns", () => {
  const orders: BoardOrder[] = [
    makeOrder({ id: "a1", productionStatus: "CONFIRMED_INTEREST" }),
    makeOrder({ id: "a2", productionStatus: "CONFIRMED_INTEREST" }),
    makeOrder({ id: "b1", productionStatus: "DESIGN_IN_PROGRESS" }),
    makeOrder({ id: "c1", productionStatus: "IN_PRODUCTION" }),
    makeOrder({ id: "c2", productionStatus: "IN_PRODUCTION" }),
    makeOrder({ id: "c3", productionStatus: "IN_PRODUCTION" }),
    makeOrder({ id: "d1", productionStatus: "SHIPPED" }),
  ];

  function resolveDropTarget(overId: string): string {
    if (isValidDrop(overId)) return overId;
    const targetOrder = orders.find((o) => o.id === overId);
    if (targetOrder) {
      return targetOrder.productionStatus === "MANUFACTURER_PAID"
        ? "IN_PRODUCTION"
        : targetOrder.productionStatus;
    }
    return overId;
  }

  it("drag from CONFIRMED_INTEREST, drop ON a card in IN_PRODUCTION → resolves to IN_PRODUCTION", () => {
    const target = resolveDropTarget("c2"); // card in IN_PRODUCTION
    expect(target).toBe("IN_PRODUCTION");
    expect(isValidDrop(target)).toBe(true);
  });

  it("drag from IN_PRODUCTION, drop ON a card in SHIPPED → resolves to SHIPPED", () => {
    const target = resolveDropTarget("d1"); // card in SHIPPED
    expect(target).toBe("SHIPPED");
    expect(isValidDrop(target)).toBe(true);
  });

  it("drop on card in same column → resolves to same status (will be noop)", () => {
    // Drag c1 onto c2 — both IN_PRODUCTION
    const target = resolveDropTarget("c2");
    expect(target).toBe("IN_PRODUCTION");
    // This would be a noop since dragged order is also IN_PRODUCTION
  });

  it("columns are correctly populated before and after move", () => {
    const groups = groupOrdersByStatus(orders);
    expect(groups["CONFIRMED_INTEREST"]).toHaveLength(2);
    expect(groups["DESIGN_IN_PROGRESS"]).toHaveLength(1);
    expect(groups["IN_PRODUCTION"]).toHaveLength(3);
    expect(groups["SHIPPED"]).toHaveLength(1);

    // Simulate moving a1 to IN_PRODUCTION
    const movedOrders = orders.map((o) =>
      o.id === "a1" ? { ...o, productionStatus: "IN_PRODUCTION" } : o
    );
    const newGroups = groupOrdersByStatus(movedOrders);
    expect(newGroups["CONFIRMED_INTEREST"]).toHaveLength(1); // was 2, now 1
    expect(newGroups["IN_PRODUCTION"]).toHaveLength(4); // was 3, now 4
  });
});

// ─── Drop on card vs column — same result ──────────────

describe("Dropping on a card produces same result as dropping on empty column space", () => {
  const orders: BoardOrder[] = [
    makeOrder({ id: "src", productionStatus: "CONFIRMED_INTEREST" }),
    makeOrder({ id: "target-card", productionStatus: "SAMPLING" }),
  ];

  function resolveDropTarget(overId: string): string {
    if (isValidDrop(overId)) return overId;
    const targetOrder = orders.find((o) => o.id === overId);
    if (targetOrder) return targetOrder.productionStatus;
    return overId;
  }

  it("drop on empty column space → SAMPLING", () => {
    expect(resolveDropTarget("SAMPLING")).toBe("SAMPLING");
  });

  it("drop on card in SAMPLING column → also SAMPLING", () => {
    expect(resolveDropTarget("target-card")).toBe("SAMPLING");
  });

  it("both resolve to the same valid status", () => {
    const fromColumn = resolveDropTarget("SAMPLING");
    const fromCard = resolveDropTarget("target-card");
    expect(fromColumn).toBe(fromCard);
    expect(isValidDrop(fromColumn)).toBe(true);
  });
});

// ─── Edge cases ────────────────────────────────────────

describe("Drag-drop edge cases", () => {
  it("all BOARD_COLUMNS are valid drop targets", () => {
    for (const col of BOARD_COLUMNS) {
      expect(isValidDrop(col.status)).toBe(true);
    }
  });

  it("STALE column is a valid drop target", () => {
    expect(isValidDrop("STALE")).toBe(true);
  });

  it("CONFIRMED_INTEREST column is a valid drop target", () => {
    expect(isValidDrop("CONFIRMED_INTEREST")).toBe(true);
  });

  it("MEETING_SET column is a valid drop target", () => {
    expect(isValidDrop("MEETING_SET")).toBe(true);
  });

  it("can drag to STALE (for deals gone cold)", () => {
    const orders: BoardOrder[] = [
      makeOrder({ id: "deal", productionStatus: "MEETING_SET" }),
    ];
    // Dropping on STALE column
    const target = "STALE";
    expect(isValidDrop(target)).toBe(true);
    const order = orders.find((o) => o.id === "deal");
    expect(order!.productionStatus).not.toBe(target); // different column = will update
  });
});
