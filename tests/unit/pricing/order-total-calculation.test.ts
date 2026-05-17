import { describe, it, expect } from "vitest";

// Pure function tests for financial calculation logic
// These match what recalculateFinancials does in order-helpers.ts

interface LineItem {
  unitCost: number;
  unitPrice: number;
  quantity: number;
}

function calculateManufacturerCostTotal(items: LineItem[]): number {
  return items.reduce((sum, item) => sum + item.unitCost * item.quantity, 0);
}

function calculateInvoiceTotal(items: LineItem[]): number {
  return items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
}

function calculateMargin(cost: number, revenue: number): number {
  if (revenue === 0) return 0;
  return ((revenue - cost) / revenue) * 100;
}

describe("Order total calculations", () => {
  it("calculates manufacturer cost total from line items", () => {
    const items: LineItem[] = [
      { unitCost: 15, unitPrice: 45, quantity: 24 },
      { unitCost: 20, unitPrice: 55, quantity: 12 },
    ];
    expect(calculateManufacturerCostTotal(items)).toBe(15 * 24 + 20 * 12);
    expect(calculateManufacturerCostTotal(items)).toBe(600);
  });

  it("calculates invoice total from line items", () => {
    const items: LineItem[] = [
      { unitCost: 15, unitPrice: 45, quantity: 24 },
      { unitCost: 20, unitPrice: 55, quantity: 12 },
    ];
    expect(calculateInvoiceTotal(items)).toBe(45 * 24 + 55 * 12);
    expect(calculateInvoiceTotal(items)).toBe(1740);
  });

  it("handles empty line items", () => {
    expect(calculateManufacturerCostTotal([])).toBe(0);
    expect(calculateInvoiceTotal([])).toBe(0);
  });

  it("handles single line item", () => {
    const items: LineItem[] = [
      { unitCost: 10, unitPrice: 30, quantity: 100 },
    ];
    expect(calculateManufacturerCostTotal(items)).toBe(1000);
    expect(calculateInvoiceTotal(items)).toBe(3000);
  });

  it("handles fractional pricing (cents)", () => {
    const items: LineItem[] = [
      { unitCost: 12.5, unitPrice: 37.99, quantity: 6 },
    ];
    expect(calculateManufacturerCostTotal(items)).toBeCloseTo(75);
    expect(calculateInvoiceTotal(items)).toBeCloseTo(227.94);
  });

  it("calculates margin correctly", () => {
    expect(calculateMargin(600, 1740)).toBeCloseTo(65.52, 1);
  });

  it("margin is 0 when revenue is 0", () => {
    expect(calculateMargin(100, 0)).toBe(0);
  });

  it("margin is 100% when cost is 0", () => {
    expect(calculateMargin(0, 500)).toBe(100);
  });

  it("calculates totals for mixed product order", () => {
    // Real scenario: Deer Valley order with pajamas and sweaters
    const items: LineItem[] = [
      { unitCost: 15, unitPrice: 45, quantity: 6 },  // S pajama
      { unitCost: 15, unitPrice: 45, quantity: 8 },  // M pajama
      { unitCost: 15, unitPrice: 45, quantity: 6 },  // L pajama
      { unitCost: 15, unitPrice: 45, quantity: 4 },  // XL pajama
      { unitCost: 22, unitPrice: 60, quantity: 12 },  // sweater
    ];

    const cost = calculateManufacturerCostTotal(items);
    const revenue = calculateInvoiceTotal(items);

    expect(cost).toBe(15 * (6 + 8 + 6 + 4) + 22 * 12); // 360 + 264 = 624
    expect(revenue).toBe(45 * (6 + 8 + 6 + 4) + 60 * 12); // 1080 + 720 = 1800
    expect(calculateMargin(cost, revenue)).toBeCloseTo(65.33, 1);
  });
});
