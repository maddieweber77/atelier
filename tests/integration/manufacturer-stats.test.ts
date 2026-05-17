import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Tests for manufacturer dashboard stats calculation logic.
 * Mirrors the logic in GET /api/manufacturers?stats=true
 */

interface Order {
  id: string;
  orderNumber: string;
  productionStatus: string;
  orderPlacedDate: string | null;
  createdAt: string;
  clientName: string;
  lineItems: Array<{ quantity: number }>;
  financials: { manufacturerCostTotal: number; manufacturerPaid: boolean } | null;
}

function calculateStats(orders: Order[]) {
  const inProduction = orders.filter((o) =>
    ["IN_PRODUCTION", "MANUFACTURER_PAID"].includes(o.productionStatus)
  );
  const shipped = orders.filter((o) => o.productionStatus === "SHIPPED");
  const delivered = orders.filter((o) => o.productionStatus === "DELIVERED");

  const totalUnits = inProduction.reduce(
    (sum, o) => sum + o.lineItems.reduce((s, li) => s + li.quantity, 0),
    0
  );

  const unpaidCost = orders
    .filter((o) => o.financials && !o.financials.manufacturerPaid)
    .reduce((sum, o) => sum + (o.financials?.manufacturerCostTotal || 0), 0);

  return {
    inProduction: inProduction.length,
    shipped: shipped.length,
    delivered: delivered.length,
    totalOrders: orders.length,
    totalUnitsInProduction: totalUnits,
    unpaidManufacturerCost: unpaidCost,
  };
}

function calculateDaysInProduction(
  orderPlacedDate: string | null,
  createdAt: string,
  now: Date
): number {
  const start = orderPlacedDate ? new Date(orderPlacedDate) : new Date(createdAt);
  return Math.floor((now.getTime() - start.getTime()) / 86400000);
}

describe("Manufacturer dashboard stats", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-26"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const sampleOrders: Order[] = [
    {
      id: "1", orderNumber: "ORD-2026-0001", productionStatus: "IN_PRODUCTION",
      orderPlacedDate: "2026-01-15", createdAt: "2026-01-15T00:00:00Z",
      clientName: "Brush Creek", lineItems: [{ quantity: 50 }],
      financials: { manufacturerCostTotal: 1400, manufacturerPaid: false },
    },
    {
      id: "2", orderNumber: "ORD-2026-0002", productionStatus: "IN_PRODUCTION",
      orderPlacedDate: "2026-02-01", createdAt: "2026-02-01T00:00:00Z",
      clientName: "Deer Valley", lineItems: [{ quantity: 24 }, { quantity: 6 }],
      financials: { manufacturerCostTotal: 840, manufacturerPaid: false },
    },
    {
      id: "3", orderNumber: "ORD-2026-0003", productionStatus: "SHIPPED",
      orderPlacedDate: "2025-12-01", createdAt: "2025-12-01T00:00:00Z",
      clientName: "Gasparilla", lineItems: [{ quantity: 100 }],
      financials: { manufacturerCostTotal: 2800, manufacturerPaid: true },
    },
    {
      id: "4", orderNumber: "ORD-2026-0004", productionStatus: "DELIVERED",
      orderPlacedDate: "2025-10-15", createdAt: "2025-10-15T00:00:00Z",
      clientName: "Eldorado", lineItems: [{ quantity: 48 }],
      financials: { manufacturerCostTotal: 1344, manufacturerPaid: true },
    },
    {
      id: "5", orderNumber: "ORD-2026-0005", productionStatus: "MANUFACTURER_PAID",
      orderPlacedDate: "2026-02-15", createdAt: "2026-02-15T00:00:00Z",
      clientName: "Ritz HMB", lineItems: [{ quantity: 36 }],
      financials: { manufacturerCostTotal: 1008, manufacturerPaid: true },
    },
  ];

  describe("calculateStats", () => {
    it("counts in-production orders (IN_PRODUCTION + MANUFACTURER_PAID)", () => {
      const stats = calculateStats(sampleOrders);
      expect(stats.inProduction).toBe(3); // orders 1, 2, 5
    });

    it("counts shipped orders", () => {
      const stats = calculateStats(sampleOrders);
      expect(stats.shipped).toBe(1);
    });

    it("counts delivered orders", () => {
      const stats = calculateStats(sampleOrders);
      expect(stats.delivered).toBe(1);
    });

    it("sums units only for in-production orders", () => {
      const stats = calculateStats(sampleOrders);
      // Order 1: 50, Order 2: 24+6=30, Order 5: 36 = 116
      expect(stats.totalUnitsInProduction).toBe(116);
    });

    it("sums unpaid manufacturer costs across all orders", () => {
      const stats = calculateStats(sampleOrders);
      // Order 1: 1400 (unpaid), Order 2: 840 (unpaid) = 2240
      expect(stats.unpaidManufacturerCost).toBe(2240);
    });

    it("returns total order count", () => {
      const stats = calculateStats(sampleOrders);
      expect(stats.totalOrders).toBe(5);
    });

    it("handles empty orders", () => {
      const stats = calculateStats([]);
      expect(stats.inProduction).toBe(0);
      expect(stats.totalUnitsInProduction).toBe(0);
      expect(stats.unpaidManufacturerCost).toBe(0);
    });

    it("handles orders with null financials", () => {
      const orders = [{ ...sampleOrders[0], financials: null }];
      const stats = calculateStats(orders);
      expect(stats.unpaidManufacturerCost).toBe(0);
    });
  });

  describe("calculateDaysInProduction", () => {
    it("uses orderPlacedDate when available", () => {
      const days = calculateDaysInProduction("2026-01-15", "2026-01-10T00:00:00Z", new Date());
      // Jan 15 to Mar 26 = 70 days
      expect(days).toBe(70);
    });

    it("falls back to createdAt when no orderPlacedDate", () => {
      const days = calculateDaysInProduction(null, "2026-03-01T00:00:00Z", new Date());
      // Mar 1 to Mar 26 = 25 days
      expect(days).toBe(25);
    });

    it("returns 0 for today", () => {
      const days = calculateDaysInProduction("2026-03-26", "2026-03-26T00:00:00Z", new Date());
      expect(days).toBe(0);
    });

    it("flags orders over 90 days as very old", () => {
      const days = calculateDaysInProduction("2025-12-01", "2025-12-01T00:00:00Z", new Date());
      // Dec 1 to Mar 26 = 115 days
      expect(days).toBeGreaterThan(90);
    });
  });
});
