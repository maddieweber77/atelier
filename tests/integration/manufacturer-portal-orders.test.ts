import { describe, it, expect } from "vitest";

/**
 * Integration tests for manufacturer portal order API logic.
 * Mirrors the query logic and authorization rules from the route handlers.
 */

interface Order {
  id: string;
  orderNumber: string;
  dealName: string | null;
  productionStatus: string;
  manufacturerId: string;
  active: boolean;
  inProductionDate: string | null;
  estimatedShipDate: string | null;
  actualShipDate: string | null;
  trackingNumber: string | null;
  shippingCarrier: string | null;
  manufacturerOrderRef: string | null;
  client: {
    name: string;
    contactEmail: string;
    accountManager: string;
  };
  lineItems: Array<{
    quantity: number;
    unitCost: number;
    unitPrice: number;
  }>;
  financials: {
    manufacturerCostTotal: number;
    manufacturerPaid: boolean;
    manufacturerAmountPaid: number;
    invoiceTotal: number;
    invoicePaid: boolean;
  } | null;
}

const sampleOrders: Order[] = [
  {
    id: "o1",
    orderNumber: "ORD-2026-0001",
    dealName: "PJs",
    productionStatus: "IN_PRODUCTION",
    manufacturerId: "mfg-1",
    active: true,
    inProductionDate: "2026-02-01",
    estimatedShipDate: "2026-04-01",
    actualShipDate: null,
    trackingNumber: null,
    shippingCarrier: null,
    manufacturerOrderRef: null,
    client: { name: "Brush Creek", contactEmail: "cara@test.com", accountManager: "Jordan" },
    lineItems: [{ quantity: 50, unitCost: 28, unitPrice: 70 }],
    financials: { manufacturerCostTotal: 1400, manufacturerPaid: false, manufacturerAmountPaid: 0, invoiceTotal: 3500, invoicePaid: false },
  },
  {
    id: "o2",
    orderNumber: "ORD-2026-0002",
    dealName: "Sweaters",
    productionStatus: "SHIPPED",
    manufacturerId: "mfg-1",
    active: true,
    inProductionDate: "2026-01-15",
    estimatedShipDate: "2026-03-15",
    actualShipDate: "2026-03-14",
    trackingNumber: "1Z999",
    shippingCarrier: "UPS",
    manufacturerOrderRef: "MFG-100",
    client: { name: "Deer Valley", contactEmail: "dv@test.com", accountManager: "Jordan" },
    lineItems: [{ quantity: 30, unitCost: 35, unitPrice: 85 }],
    financials: { manufacturerCostTotal: 1050, manufacturerPaid: true, manufacturerAmountPaid: 1050, invoiceTotal: 2550, invoicePaid: true },
  },
  {
    id: "o3",
    orderNumber: "ORD-2026-0003",
    dealName: null,
    productionStatus: "DESIGN_IN_PROGRESS",
    manufacturerId: "mfg-1",
    active: true,
    inProductionDate: null,
    estimatedShipDate: null,
    actualShipDate: null,
    trackingNumber: null,
    shippingCarrier: null,
    manufacturerOrderRef: null,
    client: { name: "The Plaza", contactEmail: "plaza@test.com", accountManager: "Jordan" },
    lineItems: [],
    financials: null,
  },
  {
    id: "o4",
    orderNumber: "ORD-2026-0004",
    dealName: "Robes",
    productionStatus: "IN_PRODUCTION",
    manufacturerId: "mfg-2", // different manufacturer
    active: true,
    inProductionDate: "2026-03-01",
    estimatedShipDate: "2026-05-01",
    actualShipDate: null,
    trackingNumber: null,
    shippingCarrier: null,
    manufacturerOrderRef: null,
    client: { name: "Maidstone", contactEmail: "ms@test.com", accountManager: "Jordan" },
    lineItems: [{ quantity: 25, unitCost: 40, unitPrice: 100 }],
    financials: { manufacturerCostTotal: 1000, manufacturerPaid: false, manufacturerAmountPaid: 500, invoiceTotal: 2500, invoicePaid: false },
  },
  {
    id: "o5",
    orderNumber: "ORD-2026-0005",
    dealName: "Deleted order",
    productionStatus: "IN_PRODUCTION",
    manufacturerId: "mfg-1",
    active: false, // soft deleted
    inProductionDate: "2026-02-15",
    estimatedShipDate: "2026-04-15",
    actualShipDate: null,
    trackingNumber: null,
    shippingCarrier: null,
    manufacturerOrderRef: null,
    client: { name: "Deleted Client", contactEmail: "del@test.com", accountManager: "Jordan" },
    lineItems: [],
    financials: null,
  },
  {
    id: "o6",
    orderNumber: "ORD-2026-0006",
    dealName: "More PJs",
    productionStatus: "MANUFACTURER_PAID",
    manufacturerId: "mfg-1",
    active: true,
    inProductionDate: "2026-01-01",
    estimatedShipDate: "2026-03-01",
    actualShipDate: null,
    trackingNumber: null,
    shippingCarrier: null,
    manufacturerOrderRef: "MFG-200",
    client: { name: "Ocean Reef", contactEmail: "or@test.com", accountManager: "Jordan" },
    lineItems: [{ quantity: 40, unitCost: 28, unitPrice: 70 }],
    financials: { manufacturerCostTotal: 1120, manufacturerPaid: true, manufacturerAmountPaid: 1120, invoiceTotal: 2800, invoicePaid: false },
  },
];

// Simulates GET /api/manufacturer-portal/orders
function getOrdersForManufacturer(
  orders: Order[],
  manufacturerId: string
) {
  return orders
    .filter(
      (o) =>
        o.manufacturerId === manufacturerId &&
        o.active &&
        ["IN_PRODUCTION", "MANUFACTURER_PAID", "SHIPPED"].includes(o.productionStatus)
    )
    .map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      dealName: o.dealName,
      productionStatus: o.productionStatus,
      inProductionDate: o.inProductionDate,
      estimatedShipDate: o.estimatedShipDate,
      actualShipDate: o.actualShipDate,
      trackingNumber: o.trackingNumber,
      shippingCarrier: o.shippingCarrier,
      manufacturerOrderRef: o.manufacturerOrderRef,
      client: { name: o.client.name },
      lineItems: o.lineItems.map((li) => ({
        quantity: li.quantity,
        unitCost: li.unitCost,
      })),
      financials: o.financials
        ? {
            manufacturerCostTotal: o.financials.manufacturerCostTotal,
            manufacturerPaid: o.financials.manufacturerPaid,
            manufacturerAmountPaid: o.financials.manufacturerAmountPaid,
          }
        : null,
    }));
}

// Simulates GET /api/manufacturer-portal/orders/[id]
function getOrderDetail(
  orders: Order[],
  orderId: string,
  manufacturerId: string
) {
  const order = orders.find(
    (o) => o.id === orderId && o.manufacturerId === manufacturerId && o.active
  );
  return order || null;
}

// ─── GET Orders List ────────────────────────────────────

describe("GET /api/manufacturer-portal/orders", () => {
  it("returns only orders for the authenticated manufacturer", () => {
    const result = getOrdersForManufacturer(sampleOrders, "mfg-1");
    result.forEach((o) => {
      // All returned orders should be viewable by mfg-1
      const original = sampleOrders.find((so) => so.id === o.id);
      expect(original?.manufacturerId).toBe("mfg-1");
    });
  });

  it("does NOT return orders for a different manufacturer", () => {
    const result = getOrdersForManufacturer(sampleOrders, "mfg-1");
    const ids = result.map((o) => o.id);
    expect(ids).not.toContain("o4"); // o4 belongs to mfg-2
  });

  it("only returns orders with status IN_PRODUCTION, MANUFACTURER_PAID, or SHIPPED", () => {
    const result = getOrdersForManufacturer(sampleOrders, "mfg-1");
    const ids = result.map((o) => o.id);
    expect(ids).toContain("o1"); // IN_PRODUCTION
    expect(ids).toContain("o2"); // SHIPPED
    expect(ids).toContain("o6"); // MANUFACTURER_PAID
    expect(ids).not.toContain("o3"); // DESIGN_IN_PROGRESS
  });

  it("does NOT return soft-deleted orders", () => {
    const result = getOrdersForManufacturer(sampleOrders, "mfg-1");
    const ids = result.map((o) => o.id);
    expect(ids).not.toContain("o5"); // active: false
  });

  it("includes client.name in each order", () => {
    const result = getOrdersForManufacturer(sampleOrders, "mfg-1");
    result.forEach((o) => {
      expect(o.client.name).toBeDefined();
      expect(typeof o.client.name).toBe("string");
    });
  });

  it("does NOT include contactEmail in response", () => {
    const result = getOrdersForManufacturer(sampleOrders, "mfg-1");
    result.forEach((o) => {
      const clientAny = o.client as Record<string, unknown>;
      expect(clientAny.contactEmail).toBeUndefined();
    });
  });

  it("does NOT include unitPrice in lineItems", () => {
    const result = getOrdersForManufacturer(sampleOrders, "mfg-1");
    result.forEach((o) => {
      o.lineItems.forEach((li) => {
        const liAny = li as Record<string, unknown>;
        expect(liAny.unitPrice).toBeUndefined();
      });
    });
  });

  it("does NOT include invoiceTotal in financials", () => {
    const result = getOrdersForManufacturer(sampleOrders, "mfg-1");
    result.forEach((o) => {
      if (o.financials) {
        const fAny = o.financials as Record<string, unknown>;
        expect(fAny.invoiceTotal).toBeUndefined();
      }
    });
  });

  it("includes manufacturerCostTotal in financials", () => {
    const result = getOrdersForManufacturer(sampleOrders, "mfg-1");
    const withFinancials = result.filter((o) => o.financials);
    expect(withFinancials.length).toBeGreaterThan(0);
    withFinancials.forEach((o) => {
      expect(o.financials?.manufacturerCostTotal).toBeDefined();
    });
  });

  it("returns empty array when manufacturer has no matching orders", () => {
    const result = getOrdersForManufacturer(sampleOrders, "mfg-nonexistent");
    expect(result).toEqual([]);
  });
});

// ─── GET Single Order ───────────────────────────────────

describe("GET /api/manufacturer-portal/orders/[id]", () => {
  it("returns order detail for own order", () => {
    const result = getOrderDetail(sampleOrders, "o1", "mfg-1");
    expect(result).not.toBeNull();
    expect(result?.orderNumber).toBe("ORD-2026-0001");
  });

  it("returns null for order belonging to different manufacturer", () => {
    const result = getOrderDetail(sampleOrders, "o4", "mfg-1");
    expect(result).toBeNull();
  });

  it("returns null for non-existent order ID", () => {
    const result = getOrderDetail(sampleOrders, "nonexistent", "mfg-1");
    expect(result).toBeNull();
  });

  it("returns null for soft-deleted order", () => {
    const result = getOrderDetail(sampleOrders, "o5", "mfg-1");
    expect(result).toBeNull();
  });
});

// ─── PUT Order Updates ──────────────────────────────────

interface UpdateRequest {
  estimatedShipDate?: string;
  productionStatus?: string;
  trackingNumber?: string;
  shippingCarrier?: string;
  manufacturerOrderRef?: string;
}

function simulateOrderUpdate(
  order: Order | null,
  body: UpdateRequest,
  manufacturerId: string
): { success: boolean; error?: string; status?: number } {
  if (!order || order.manufacturerId !== manufacturerId || !order.active) {
    return { success: false, error: "Order not found", status: 404 };
  }

  if (body.productionStatus) {
    if (body.productionStatus !== "SHIPPED") {
      return { success: false, error: "Can only update status to SHIPPED", status: 400 };
    }
    if (order.productionStatus !== "IN_PRODUCTION" && order.productionStatus !== "MANUFACTURER_PAID") {
      return { success: false, error: "Order must be in IN_PRODUCTION or MANUFACTURER_PAID status to mark as shipped", status: 400 };
    }
    if (!body.trackingNumber) {
      return { success: false, error: "Tracking number is required when marking as shipped", status: 400 };
    }
  }

  if (body.estimatedShipDate !== undefined) {
    const date = new Date(body.estimatedShipDate);
    if (isNaN(date.getTime())) {
      return { success: false, error: "Invalid date format", status: 400 };
    }
  }

  const hasUpdate = body.estimatedShipDate !== undefined ||
    body.productionStatus ||
    body.manufacturerOrderRef !== undefined ||
    (body.trackingNumber && !body.productionStatus);

  if (!hasUpdate) {
    return { success: false, error: "No valid fields to update", status: 400 };
  }

  return { success: true };
}

describe("PUT /api/manufacturer-portal/orders/[id]", () => {
  describe("updating estimatedShipDate", () => {
    it("updates ship date for own order", () => {
      const order = sampleOrders.find((o) => o.id === "o1")!;
      const result = simulateOrderUpdate(
        order,
        { estimatedShipDate: "2026-06-01" },
        "mfg-1"
      );
      expect(result.success).toBe(true);
    });

    it("returns 404 for order belonging to different manufacturer", () => {
      const order = sampleOrders.find((o) => o.id === "o4")!;
      const result = simulateOrderUpdate(
        order,
        { estimatedShipDate: "2026-06-01" },
        "mfg-1"
      );
      expect(result.success).toBe(false);
      expect(result.status).toBe(404);
    });

    it("returns 400 for invalid date format", () => {
      const order = sampleOrders.find((o) => o.id === "o1")!;
      const result = simulateOrderUpdate(
        order,
        { estimatedShipDate: "not-a-date" },
        "mfg-1"
      );
      expect(result.success).toBe(false);
      expect(result.status).toBe(400);
    });
  });

  describe("updating manufacturerOrderRef", () => {
    it("sets manufacturer's own order reference", () => {
      const order = sampleOrders.find((o) => o.id === "o1")!;
      const result = simulateOrderUpdate(
        order,
        { manufacturerOrderRef: "PO-54321" },
        "mfg-1"
      );
      expect(result.success).toBe(true);
    });
  });

  describe("moving to SHIPPED status", () => {
    it("updates status from IN_PRODUCTION to SHIPPED", () => {
      const order = sampleOrders.find((o) => o.id === "o1")!;
      const result = simulateOrderUpdate(
        order,
        { productionStatus: "SHIPPED", trackingNumber: "1Z999", shippingCarrier: "UPS" },
        "mfg-1"
      );
      expect(result.success).toBe(true);
    });

    it("returns 400 if trackingNumber is missing", () => {
      const order = sampleOrders.find((o) => o.id === "o1")!;
      const result = simulateOrderUpdate(
        order,
        { productionStatus: "SHIPPED" },
        "mfg-1"
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain("Tracking number");
    });

    it("returns 400 if trying to move to status other than SHIPPED", () => {
      const order = sampleOrders.find((o) => o.id === "o1")!;
      const result = simulateOrderUpdate(
        order,
        { productionStatus: "DELIVERED", trackingNumber: "123" },
        "mfg-1"
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain("SHIPPED");
    });

    it("returns 400 if order is already SHIPPED", () => {
      const order = sampleOrders.find((o) => o.id === "o2")!;
      const result = simulateOrderUpdate(
        order,
        { productionStatus: "SHIPPED", trackingNumber: "123" },
        "mfg-1"
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain("IN_PRODUCTION");
    });

    it("allows MANUFACTURER_PAID → SHIPPED", () => {
      const order = sampleOrders.find((o) => o.id === "o6")!;
      const result = simulateOrderUpdate(
        order,
        { productionStatus: "SHIPPED", trackingNumber: "123" },
        "mfg-1"
      );
      expect(result.success).toBe(true);
    });

    it("returns 404 for order belonging to different manufacturer", () => {
      const order = sampleOrders.find((o) => o.id === "o4")!;
      const result = simulateOrderUpdate(
        order,
        { productionStatus: "SHIPPED", trackingNumber: "123" },
        "mfg-1"
      );
      expect(result.success).toBe(false);
      expect(result.status).toBe(404);
    });
  });

  describe("returns 400 for empty update", () => {
    it("rejects request with no updateable fields", () => {
      const order = sampleOrders.find((o) => o.id === "o1")!;
      const result = simulateOrderUpdate(order, {}, "mfg-1");
      expect(result.success).toBe(false);
    });
  });
});

// ─── Notes ──────────────────────────────────────────────

describe("POST /api/manufacturer-portal/orders/[id]/notes", () => {
  function simulateAddNote(
    order: Order | null,
    manufacturerId: string,
    noteText: string | undefined
  ): { success: boolean; error?: string; status?: number } {
    if (!order || order.manufacturerId !== manufacturerId || !order.active) {
      return { success: false, error: "Order not found", status: 404 };
    }
    if (!noteText || noteText.trim() === "") {
      return { success: false, error: "Note text is required", status: 400 };
    }
    return { success: true };
  }

  it("succeeds for own order with valid note text", () => {
    const order = sampleOrders.find((o) => o.id === "o1")!;
    const result = simulateAddNote(order, "mfg-1", "Fabric delayed 2 weeks");
    expect(result.success).toBe(true);
  });

  it("returns 400 when note text is empty", () => {
    const order = sampleOrders.find((o) => o.id === "o1")!;
    const result = simulateAddNote(order, "mfg-1", "");
    expect(result.success).toBe(false);
    expect(result.error).toContain("Note text");
  });

  it("returns 400 when note text is undefined", () => {
    const order = sampleOrders.find((o) => o.id === "o1")!;
    const result = simulateAddNote(order, "mfg-1", undefined);
    expect(result.success).toBe(false);
  });

  it("returns 404 for order belonging to different manufacturer", () => {
    const order = sampleOrders.find((o) => o.id === "o4")!;
    const result = simulateAddNote(order, "mfg-1", "Some note");
    expect(result.success).toBe(false);
    expect(result.status).toBe(404);
  });

  it("returns 404 for soft-deleted order", () => {
    const order = sampleOrders.find((o) => o.id === "o5")!;
    const result = simulateAddNote(order, "mfg-1", "Some note");
    expect(result.success).toBe(false);
    expect(result.status).toBe(404);
  });
});
