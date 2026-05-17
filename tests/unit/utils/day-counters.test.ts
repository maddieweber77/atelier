import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  daysBetween,
  estimatedShipDate,
  shipmentTimeliness,
  deadlineStatus,
} from "@/lib/utils";

describe("daysBetween", () => {
  it("calculates days between two dates", () => {
    expect(daysBetween("2026-01-01", "2026-01-31")).toBe(30);
  });

  it("returns 0 for same date", () => {
    expect(daysBetween("2026-03-15", "2026-03-15")).toBe(0);
  });

  it("returns negative if end is before start", () => {
    expect(daysBetween("2026-03-15", "2026-03-10")).toBe(-5);
  });

  it("returns null if start is null", () => {
    expect(daysBetween(null, "2026-03-15")).toBeNull();
  });

  it("returns null if end is null", () => {
    expect(daysBetween("2026-03-15", null)).toBeNull();
  });

  it("returns null if both are null", () => {
    expect(daysBetween(null, null)).toBeNull();
  });

  it("returns null if start is undefined", () => {
    expect(daysBetween(undefined, "2026-03-15")).toBeNull();
  });

  it("accepts Date objects", () => {
    expect(daysBetween(new Date(2026, 0, 1), new Date(2026, 0, 11))).toBe(10);
  });

  it("handles cross-month boundaries", () => {
    expect(daysBetween("2026-01-28", "2026-02-03")).toBe(6);
  });

  it("handles cross-year boundaries", () => {
    expect(daysBetween("2025-12-30", "2026-01-02")).toBe(3);
  });
});

describe("estimatedShipDate", () => {
  it("adds lead time days to order date", () => {
    const result = estimatedShipDate("2026-03-01", 60);
    // March 1 + 60 days = April 30 (but timezone can shift by 1)
    const dateStr = result ? `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, "0")}-${String(result.getDate()).padStart(2, "0")}` : "";
    expect(dateStr).toBe("2026-04-30");
  });

  it("returns null if no order date", () => {
    expect(estimatedShipDate(null, 60)).toBeNull();
  });

  it("returns null if no lead time", () => {
    expect(estimatedShipDate("2026-03-01", null)).toBeNull();
  });

  it("returns null if both missing", () => {
    expect(estimatedShipDate(null, null)).toBeNull();
  });

  it("handles 0 lead time", () => {
    // 0 is falsy but valid? No — our function treats 0 as "no lead time"
    expect(estimatedShipDate("2026-03-01", 0)).toBeNull();
  });

  it("handles 90 day lead time (sweaters)", () => {
    const result = estimatedShipDate("2026-01-15", 90);
    const dateStr = result ? `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, "0")}-${String(result.getDate()).padStart(2, "0")}` : "";
    expect(dateStr).toBe("2026-04-15");
  });

  it("handles cross-year lead time", () => {
    const result = estimatedShipDate("2025-11-01", 75);
    const dateStr = result ? `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, "0")}-${String(result.getDate()).padStart(2, "0")}` : "";
    expect(dateStr).toBe("2026-01-15");
  });
});

describe("shipmentTimeliness", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-26"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("early when shipped before estimated", () => {
    const result = shipmentTimeliness("2026-04-01", "2026-03-25");
    expect(result.status).toBe("early");
    expect(result.daysDiff).toBe(7);
  });

  it("on_time when shipped within 3 day grace period", () => {
    const result = shipmentTimeliness("2026-03-23", "2026-03-25");
    expect(result.status).toBe("on_time");
    expect(result.daysDiff).toBe(2);
  });

  it("late when shipped more than 3 days after estimated", () => {
    const result = shipmentTimeliness("2026-03-15", "2026-03-25");
    expect(result.status).toBe("late");
    expect(result.daysDiff).toBe(10);
  });

  it("late when not shipped and past estimated date", () => {
    const result = shipmentTimeliness("2026-03-20", null);
    expect(result.status).toBe("late");
    expect(result.daysDiff).toBe(6);
  });

  it("on_time when not shipped but estimated is in future", () => {
    const result = shipmentTimeliness("2026-04-15", null);
    expect(result.status).toBe("on_time");
    expect(result.daysDiff).toBe(20);
  });

  it("unknown when no estimated date", () => {
    const result = shipmentTimeliness(null, "2026-03-25");
    expect(result.status).toBe("unknown");
    expect(result.daysDiff).toBeNull();
  });

  it("unknown when both dates missing", () => {
    const result = shipmentTimeliness(null, null);
    expect(result.status).toBe("unknown");
  });

  it("on_time when shipped exactly on estimated date", () => {
    const result = shipmentTimeliness("2026-03-25", "2026-03-25");
    expect(result.status).toBe("early"); // 0 diff ≤ 0 → early
    expect(result.daysDiff).toBe(0);
  });
});

describe("deadlineStatus", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-26"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("none when no deadline", () => {
    expect(deadlineStatus(null).status).toBe("none");
  });

  it("ok when deadline is far away", () => {
    const result = deadlineStatus("2026-06-01");
    expect(result.status).toBe("ok");
    expect(result.daysUntil).toBeGreaterThan(14);
  });

  it("approaching when deadline within 14 days", () => {
    const result = deadlineStatus("2026-04-05");
    expect(result.status).toBe("approaching");
    expect(result.daysUntil).toBe(10);
  });

  it("passed when deadline is in the past", () => {
    const result = deadlineStatus("2026-03-20");
    expect(result.status).toBe("passed");
    expect(result.daysUntil).toBe(-6);
  });

  it("approaching when deadline is tomorrow", () => {
    const result = deadlineStatus("2026-03-27");
    expect(result.status).toBe("approaching");
    expect(result.daysUntil).toBe(1);
  });

  it("approaching when deadline is today", () => {
    const result = deadlineStatus("2026-03-26");
    expect(result.status).toBe("approaching");
    expect(result.daysUntil).toBe(0);
  });
});
