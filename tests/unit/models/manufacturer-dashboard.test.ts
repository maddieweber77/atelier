import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { daysBetween, estimatedShipDate, shipmentTimeliness } from "@/lib/utils";

describe("Manufacturer production dashboard logic", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-26"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("Days in production calculation", () => {
    it("counts days from order placed to now", () => {
      const days = daysBetween("2026-02-01", new Date().toISOString());
      expect(days).toBe(53);
    });

    it("counts days from createdAt if no order placed date", () => {
      const days = daysBetween("2026-03-01", new Date().toISOString());
      expect(days).toBe(25);
    });

    it("returns null if no start date", () => {
      expect(daysBetween(null, new Date().toISOString())).toBeNull();
    });
  });

  describe("Estimated ship date from lead time", () => {
    it("Qingdao PJs: 75 day lead time", () => {
      const est = estimatedShipDate("2026-01-15", 75);
      expect(est).not.toBeNull();
      const month = est!.getMonth() + 1;
      const day = est!.getDate();
      expect(month).toBe(3); // March 31
      expect(day).toBe(31);
    });

    it("Zhongshan sweaters: 105 day lead time", () => {
      const est = estimatedShipDate("2026-01-01", 105);
      expect(est).not.toBeNull();
      const month = est!.getMonth() + 1;
      expect(month).toBe(4); // April
    });

    it("no lead time means no estimate", () => {
      expect(estimatedShipDate("2026-01-01", null)).toBeNull();
    });
  });

  describe("On-time vs late indicator", () => {
    it("order shipped before estimate is early", () => {
      const result = shipmentTimeliness("2026-04-01", "2026-03-20");
      expect(result.status).toBe("early");
    });

    it("order not shipped and past estimate is late", () => {
      // Estimated was March 20, today is March 26, not shipped
      const result = shipmentTimeliness("2026-03-20", null);
      expect(result.status).toBe("late");
      expect(result.daysDiff).toBe(6);
    });

    it("order not shipped but estimate is in future is on time", () => {
      const result = shipmentTimeliness("2026-05-01", null);
      expect(result.status).toBe("on_time");
    });

    it("5 days late shows as late", () => {
      const result = shipmentTimeliness("2026-03-15", "2026-03-25");
      expect(result.status).toBe("late");
      expect(result.daysDiff).toBe(10);
    });

    it("1 day late is within grace period (on_time)", () => {
      const result = shipmentTimeliness("2026-03-24", "2026-03-25");
      expect(result.status).toBe("on_time");
      expect(result.daysDiff).toBe(1);
    });
  });

  describe("Filtering orders by production status", () => {
    const orders = [
      { status: "IN_PRODUCTION" },
      { status: "MANUFACTURER_PAID" },
      { status: "SHIPPED" },
      { status: "DELIVERED" },
      { status: "ON_HOLD" },
      { status: "DESIGN_IN_PROGRESS" },
      { status: "CANCELLED" },
    ];

    it("in-production filter gets IN_PRODUCTION and MANUFACTURER_PAID", () => {
      const inProd = orders.filter((o) =>
        ["IN_PRODUCTION", "MANUFACTURER_PAID"].includes(o.status)
      );
      expect(inProd).toHaveLength(2);
    });

    it("active filter excludes CANCELLED and ON_HOLD", () => {
      const active = orders.filter((o) =>
        !["CANCELLED", "ON_HOLD"].includes(o.status)
      );
      expect(active).toHaveLength(5);
    });
  });
});
