import { describe, it, expect } from "vitest";
import { formatCurrency, formatDate } from "@/lib/utils";

describe("formatCurrency", () => {
  it("formats a round number", () => {
    expect(formatCurrency(1000)).toBe("$1,000.00");
  });

  it("formats cents", () => {
    expect(formatCurrency(19.99)).toBe("$19.99");
  });

  it("formats zero", () => {
    expect(formatCurrency(0)).toBe("$0.00");
  });

  it("formats large numbers with commas", () => {
    expect(formatCurrency(125000)).toBe("$125,000.00");
  });

  it("handles negative values", () => {
    expect(formatCurrency(-50)).toBe("-$50.00");
  });
});

describe("formatDate", () => {
  it("formats a Date object", () => {
    const result = formatDate(new Date(2026, 2, 25));
    expect(result).toBe("Mar 25, 2026");
  });

  it("formats a date string", () => {
    const result = formatDate("2026-03-25T00:00:00.000Z");
    expect(result).toContain("2026");
    expect(result).toContain("Mar");
  });

  it("returns dash for null", () => {
    expect(formatDate(null)).toBe("—");
  });
});
