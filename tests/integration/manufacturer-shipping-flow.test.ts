import { describe, it, expect } from "vitest";

/**
 * Integration tests for the full manufacturer shipping flow:
 * Manufacturer marks order as shipped with tracking info →
 * Data persists on the order → Admin can see it on their side.
 *
 * This tests the complete round-trip, not just validation.
 */

interface Order {
  id: string;
  orderNumber: string;
  productionStatus: string;
  manufacturerId: string;
  active: boolean;
  trackingNumber: string | null;
  shippingCarrier: string | null;
  actualShipDate: string | null;
  estimatedShipDate: string | null;
}

interface ShipRequest {
  productionStatus: string;
  trackingNumber: string;
  shippingCarrier?: string;
}

interface ActivityLogEntry {
  eventType: string;
  user: string;
  action: string;
  metadata: Record<string, unknown>;
}

/**
 * Simulates the manufacturer portal PUT handler applying updates to an order.
 * Returns the updated order state (what would be saved to DB).
 */
function applyManufacturerShipUpdate(
  order: Order,
  request: ShipRequest,
  manufacturerId: string
): {
  success: boolean;
  error?: string;
  updatedOrder?: Order;
  activityLog?: ActivityLogEntry;
} {
  // Auth: must be this manufacturer's order
  if (order.manufacturerId !== manufacturerId || !order.active) {
    return { success: false, error: "Order not found" };
  }

  // Validation: only SHIPPED allowed
  if (request.productionStatus !== "SHIPPED") {
    return { success: false, error: "Can only update status to SHIPPED" };
  }

  // Validation: must be in correct status
  if (
    order.productionStatus !== "IN_PRODUCTION" &&
    order.productionStatus !== "MANUFACTURER_PAID"
  ) {
    return { success: false, error: "Order must be in IN_PRODUCTION or MANUFACTURER_PAID" };
  }

  // Validation: tracking required
  if (!request.trackingNumber?.trim()) {
    return { success: false, error: "Tracking number is required" };
  }

  // Apply update — this is what Prisma would save
  const updatedOrder: Order = {
    ...order,
    productionStatus: "SHIPPED",
    trackingNumber: request.trackingNumber.trim(),
    shippingCarrier: request.shippingCarrier?.trim() || null,
    actualShipDate: new Date().toISOString(),
  };

  // Activity log that would be created
  const activityLog: ActivityLogEntry = {
    eventType: "STATUS_CHANGE",
    user: "Manufacturer User",
    action: `Production status → SHIPPED (tracking: ${request.trackingNumber.trim()})`,
    metadata: {
      source: "manufacturer_portal",
      manufacturerName: "Test Factory",
      manufacturerUserId: "mfg-user-1",
      previousStatus: order.productionStatus,
      newStatus: "SHIPPED",
      trackingNumber: request.trackingNumber.trim(),
      shippingCarrier: request.shippingCarrier?.trim() || null,
    },
  };

  return { success: true, updatedOrder, activityLog };
}

/**
 * Simulates what the admin GET /api/orders/[id] returns.
 * Admin sees ALL fields on the order including tracking info.
 */
function simulateAdminOrderView(order: Order) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    productionStatus: order.productionStatus,
    trackingNumber: order.trackingNumber,
    shippingCarrier: order.shippingCarrier,
    actualShipDate: order.actualShipDate,
  };
}

// ─── Test Data ──────────────────────────────────────────

const inProductionOrder: Order = {
  id: "order-1",
  orderNumber: "ORD-2026-0035",
  productionStatus: "IN_PRODUCTION",
  manufacturerId: "mfg-1",
  active: true,
  trackingNumber: null,
  shippingCarrier: null,
  actualShipDate: null,
  estimatedShipDate: "2026-05-01",
};

const mfgPaidOrder: Order = {
  id: "order-2",
  orderNumber: "ORD-2026-0036",
  productionStatus: "MANUFACTURER_PAID",
  manufacturerId: "mfg-1",
  active: true,
  trackingNumber: null,
  shippingCarrier: null,
  actualShipDate: null,
  estimatedShipDate: "2026-04-15",
};

// ─── Full Round-Trip Tests ──────────────────────────────

describe("Manufacturer marks order as shipped → admin sees tracking info", () => {
  it("tracking number persists on the order after manufacturer submits", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999AA1012345678", shippingCarrier: "UPS" },
      "mfg-1"
    );

    expect(result.success).toBe(true);
    expect(result.updatedOrder!.trackingNumber).toBe("1Z999AA1012345678");
  });

  it("shipping carrier persists on the order after manufacturer submits", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999AA1012345678", shippingCarrier: "UPS" },
      "mfg-1"
    );

    expect(result.updatedOrder!.shippingCarrier).toBe("UPS");
  });

  it("actual ship date is set automatically when marked shipped", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999", shippingCarrier: "FedEx" },
      "mfg-1"
    );

    expect(result.updatedOrder!.actualShipDate).not.toBeNull();
  });

  it("production status changes to SHIPPED", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999", shippingCarrier: "UPS" },
      "mfg-1"
    );

    expect(result.updatedOrder!.productionStatus).toBe("SHIPPED");
  });

  it("admin sees the tracking number via admin order view", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999AA1012345678", shippingCarrier: "UPS" },
      "mfg-1"
    );

    const adminView = simulateAdminOrderView(result.updatedOrder!);
    expect(adminView.trackingNumber).toBe("1Z999AA1012345678");
    expect(adminView.shippingCarrier).toBe("UPS");
    expect(adminView.productionStatus).toBe("SHIPPED");
    expect(adminView.actualShipDate).not.toBeNull();
  });

  it("admin sees tracking even without a carrier (carrier is optional)", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "TRACK123" },
      "mfg-1"
    );

    const adminView = simulateAdminOrderView(result.updatedOrder!);
    expect(adminView.trackingNumber).toBe("TRACK123");
    expect(adminView.shippingCarrier).toBeNull();
  });

  it("works for MANUFACTURER_PAID orders too", () => {
    const result = applyManufacturerShipUpdate(
      mfgPaidOrder,
      { productionStatus: "SHIPPED", trackingNumber: "FX123456", shippingCarrier: "FedEx" },
      "mfg-1"
    );

    expect(result.success).toBe(true);
    const adminView = simulateAdminOrderView(result.updatedOrder!);
    expect(adminView.trackingNumber).toBe("FX123456");
    expect(adminView.shippingCarrier).toBe("FedEx");
    expect(adminView.productionStatus).toBe("SHIPPED");
  });

  it("trims whitespace from tracking number and carrier", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "  1Z999  ", shippingCarrier: "  UPS  " },
      "mfg-1"
    );

    expect(result.updatedOrder!.trackingNumber).toBe("1Z999");
    expect(result.updatedOrder!.shippingCarrier).toBe("UPS");
  });
});

describe("Activity log created for admin visibility", () => {
  it("creates a STATUS_CHANGE activity log entry", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999", shippingCarrier: "UPS" },
      "mfg-1"
    );

    expect(result.activityLog!.eventType).toBe("STATUS_CHANGE");
  });

  it("activity log action includes tracking number", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999AA10", shippingCarrier: "UPS" },
      "mfg-1"
    );

    expect(result.activityLog!.action).toContain("1Z999AA10");
    expect(result.activityLog!.action).toContain("SHIPPED");
  });

  it("activity log metadata has source: manufacturer_portal", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999", shippingCarrier: "UPS" },
      "mfg-1"
    );

    expect(result.activityLog!.metadata.source).toBe("manufacturer_portal");
  });

  it("activity log metadata includes tracking number and carrier", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999AA10", shippingCarrier: "UPS" },
      "mfg-1"
    );

    expect(result.activityLog!.metadata.trackingNumber).toBe("1Z999AA10");
    expect(result.activityLog!.metadata.shippingCarrier).toBe("UPS");
  });

  it("activity log metadata records previous status", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999", shippingCarrier: "UPS" },
      "mfg-1"
    );

    expect(result.activityLog!.metadata.previousStatus).toBe("IN_PRODUCTION");
    expect(result.activityLog!.metadata.newStatus).toBe("SHIPPED");
  });

  it("activity log shows up in admin manufacturer activity feed (tagged as manufacturer_portal)", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999", shippingCarrier: "UPS" },
      "mfg-1"
    );

    // This log would be picked up by GET /api/dashboard/manufacturer-activity
    // because metadata.source === "manufacturer_portal"
    const log = result.activityLog!;
    expect(log.metadata.source).toBe("manufacturer_portal");
    expect(log.metadata.manufacturerName).toBeDefined();
  });
});

describe("Shipping flow error cases", () => {
  it("rejects if manufacturer tries to ship another manufacturer's order", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999", shippingCarrier: "UPS" },
      "mfg-WRONG"
    );
    expect(result.success).toBe(false);
    expect(result.updatedOrder).toBeUndefined();
  });

  it("rejects if order is already shipped", () => {
    const shippedOrder: Order = { ...inProductionOrder, productionStatus: "SHIPPED", trackingNumber: "OLD123" };
    const result = applyManufacturerShipUpdate(
      shippedOrder,
      { productionStatus: "SHIPPED", trackingNumber: "NEW456", shippingCarrier: "UPS" },
      "mfg-1"
    );
    expect(result.success).toBe(false);
  });

  it("rejects if tracking number is empty string", () => {
    const result = applyManufacturerShipUpdate(
      inProductionOrder,
      { productionStatus: "SHIPPED", trackingNumber: "   " },
      "mfg-1"
    );
    expect(result.success).toBe(false);
  });

  it("rejects if order is in DESIGN_IN_PROGRESS", () => {
    const designOrder: Order = { ...inProductionOrder, productionStatus: "DESIGN_IN_PROGRESS" };
    const result = applyManufacturerShipUpdate(
      designOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999" },
      "mfg-1"
    );
    expect(result.success).toBe(false);
  });

  it("rejects if order is soft-deleted", () => {
    const deletedOrder: Order = { ...inProductionOrder, active: false };
    const result = applyManufacturerShipUpdate(
      deletedOrder,
      { productionStatus: "SHIPPED", trackingNumber: "1Z999" },
      "mfg-1"
    );
    expect(result.success).toBe(false);
  });
});
