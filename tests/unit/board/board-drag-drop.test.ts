import { describe, it, expect } from "vitest";
import { isValidDrop, BOARD_COLUMNS } from "@/components/orders/board-utils";

// ─── Drop Target Resolution ───────────────────────────
// When a card is dropped on another card (not an empty column),
// we need to resolve the drop target to the column status.

describe("Drop target resolution", () => {
  interface Order {
    id: string;
    productionStatus: string;
  }

  // Mirrors the logic in OrderBoardView.handleDragEnd
  function resolveDropTarget(overId: string, orders: Order[]): string {
    // If overId is a valid column status, use it directly
    if (isValidDrop(overId)) return overId;

    // Otherwise, overId is a card ID — find which column it's in
    const targetOrder = orders.find((o) => o.id === overId);
    if (targetOrder) {
      // Handle MANUFACTURER_PAID merge
      return targetOrder.productionStatus === "MANUFACTURER_PAID"
        ? "IN_PRODUCTION"
        : targetOrder.productionStatus;
    }

    return overId; // fallback — will fail isValidDrop check later
  }

  const orders: Order[] = [
    { id: "order-1", productionStatus: "DESIGN_IN_PROGRESS" },
    { id: "order-2", productionStatus: "IN_PRODUCTION" },
    { id: "order-3", productionStatus: "SHIPPED" },
    { id: "order-4", productionStatus: "MANUFACTURER_PAID" },
    { id: "order-5", productionStatus: "CONFIRMED_INTEREST" },
  ];

  it("resolves column status directly when dropped on empty space", () => {
    expect(resolveDropTarget("IN_PRODUCTION", orders)).toBe("IN_PRODUCTION");
  });

  it("resolves card ID to its column status when dropped on a card", () => {
    // Dropped on order-2 which is in IN_PRODUCTION
    expect(resolveDropTarget("order-2", orders)).toBe("IN_PRODUCTION");
  });

  it("resolves card in SHIPPED column", () => {
    expect(resolveDropTarget("order-3", orders)).toBe("SHIPPED");
  });

  it("resolves card in DESIGN_IN_PROGRESS column", () => {
    expect(resolveDropTarget("order-1", orders)).toBe("DESIGN_IN_PROGRESS");
  });

  it("resolves card in CONFIRMED_INTEREST column", () => {
    expect(resolveDropTarget("order-5", orders)).toBe("CONFIRMED_INTEREST");
  });

  it("resolves MANUFACTURER_PAID card to IN_PRODUCTION column", () => {
    // MANUFACTURER_PAID is merged into IN_PRODUCTION column
    expect(resolveDropTarget("order-4", orders)).toBe("IN_PRODUCTION");
  });

  it("returns unknown ID as-is when order not found (will fail validation)", () => {
    expect(resolveDropTarget("nonexistent-id", orders)).toBe("nonexistent-id");
  });
});

// ─── Full Drag-Drop Flow ───────────────────────────────
// Simulates the complete drag-drop decision logic.

describe("Full drag-drop flow", () => {
  interface Order {
    id: string;
    productionStatus: string;
  }

  function simulateDragDrop(params: {
    draggedOrderId: string;
    overId: string;
    orders: Order[];
  }): { action: "update" | "noop" | "reject"; newStatus?: string } {
    const { draggedOrderId, overId, orders } = params;

    // Resolve target
    let newStatus = overId;
    if (!isValidDrop(newStatus)) {
      const targetOrder = orders.find((o) => o.id === newStatus);
      if (targetOrder) {
        newStatus = targetOrder.productionStatus === "MANUFACTURER_PAID"
          ? "IN_PRODUCTION"
          : targetOrder.productionStatus;
      }
    }

    const order = orders.find((o) => o.id === draggedOrderId);
    if (!order) return { action: "reject" };

    // Same column
    if (order.productionStatus === newStatus) return { action: "noop" };

    // Invalid target
    if (!isValidDrop(newStatus)) return { action: "reject" };

    return { action: "update", newStatus };
  }

  const orders: Order[] = [
    { id: "a", productionStatus: "DESIGN_IN_PROGRESS" },
    { id: "b", productionStatus: "IN_PRODUCTION" },
    { id: "c", productionStatus: "IN_PRODUCTION" },
    { id: "d", productionStatus: "SHIPPED" },
  ];

  it("drop on empty column space → updates status", () => {
    const result = simulateDragDrop({
      draggedOrderId: "a",
      overId: "SAMPLING",
      orders,
    });
    expect(result.action).toBe("update");
    expect(result.newStatus).toBe("SAMPLING");
  });

  it("drop on a card in another column → updates status to that column", () => {
    // Drag "a" (DESIGN_IN_PROGRESS) and drop ON "b" (IN_PRODUCTION)
    const result = simulateDragDrop({
      draggedOrderId: "a",
      overId: "b", // card ID, not column status
      orders,
    });
    expect(result.action).toBe("update");
    expect(result.newStatus).toBe("IN_PRODUCTION");
  });

  it("drop on a card in the SAME column → noop", () => {
    // Drag "b" (IN_PRODUCTION) and drop on "c" (also IN_PRODUCTION)
    const result = simulateDragDrop({
      draggedOrderId: "b",
      overId: "c",
      orders,
    });
    expect(result.action).toBe("noop");
  });

  it("drop on its own column status → noop", () => {
    const result = simulateDragDrop({
      draggedOrderId: "a",
      overId: "DESIGN_IN_PROGRESS",
      orders,
    });
    expect(result.action).toBe("noop");
  });

  it("drop on nonexistent target → reject", () => {
    const result = simulateDragDrop({
      draggedOrderId: "a",
      overId: "NONEXISTENT",
      orders,
    });
    expect(result.action).toBe("reject");
  });

  it("drag nonexistent order → reject", () => {
    const result = simulateDragDrop({
      draggedOrderId: "nonexistent",
      overId: "SAMPLING",
      orders,
    });
    expect(result.action).toBe("reject");
  });
});

// ─── isValidDrop covers all board columns ──────────────

describe("isValidDrop covers all board columns", () => {
  it("accepts all BOARD_COLUMNS statuses", () => {
    for (const col of BOARD_COLUMNS) {
      expect(isValidDrop(col.status)).toBe(true);
    }
  });

  it("rejects ON_HOLD", () => {
    expect(isValidDrop("ON_HOLD")).toBe(false);
  });

  it("rejects CANCELLED", () => {
    expect(isValidDrop("CANCELLED")).toBe(false);
  });

  it("rejects MANUFACTURER_PAID (merged into IN_PRODUCTION)", () => {
    expect(isValidDrop("MANUFACTURER_PAID")).toBe(false);
  });

  it("rejects random strings", () => {
    expect(isValidDrop("RANDOM")).toBe(false);
  });

  it("rejects card IDs (UUIDs)", () => {
    expect(isValidDrop("abc-123-def-456")).toBe(false);
  });
});
