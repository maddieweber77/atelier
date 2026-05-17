import { describe, it, expect } from "vitest";

/**
 * Unit tests for implied per-unit cost calculation.
 * manufacturerCostTotal / totalUnits = implied cost per unit.
 */

function calculateImpliedUnitCost(
  manufacturerCostTotal: number,
  totalUnits: number
): number | null {
  if (totalUnits <= 0) return null;
  return manufacturerCostTotal / totalUnits;
}

describe("calculateImpliedUnitCost", () => {
  it("calculates correctly for even division", () => {
    expect(calculateImpliedUnitCost(1400, 50)).toBe(28);
  });

  it("calculates correctly for uneven division", () => {
    const result = calculateImpliedUnitCost(1000, 30);
    expect(result).toBeCloseTo(33.33, 2);
  });

  it("returns null when total units is 0", () => {
    expect(calculateImpliedUnitCost(1400, 0)).toBeNull();
  });

  it("returns null when total units is negative", () => {
    expect(calculateImpliedUnitCost(1400, -5)).toBeNull();
  });

  it("returns 0 when cost is 0", () => {
    expect(calculateImpliedUnitCost(0, 50)).toBe(0);
  });

  it("handles large orders correctly", () => {
    expect(calculateImpliedUnitCost(28000, 1000)).toBe(28);
  });

  it("handles single unit correctly", () => {
    expect(calculateImpliedUnitCost(70, 1)).toBe(70);
  });

  it("handles decimal costs correctly", () => {
    const result = calculateImpliedUnitCost(1399.5, 50);
    expect(result).toBeCloseTo(27.99, 2);
  });
});
