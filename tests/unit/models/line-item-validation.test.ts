import { describe, it, expect } from "vitest";

describe("Line item validation", () => {
  function validateLineItem(item: {
    quantity: number;
    unitCost: number;
    unitPrice: number;
    productType: string;
  }): string | null {
    if (!item.quantity || item.quantity <= 0) return "Quantity must be positive";
    if (item.unitCost < 0) return "Unit cost cannot be negative";
    if (item.unitPrice < 0) return "Unit price cannot be negative";
    if (!item.productType) return "Product type is required";
    return null;
  }

  it("accepts valid line item", () => {
    expect(validateLineItem({ quantity: 24, unitCost: 30, unitPrice: 70, productType: "PAJAMAS" })).toBeNull();
  });

  it("rejects zero quantity", () => {
    expect(validateLineItem({ quantity: 0, unitCost: 30, unitPrice: 70, productType: "PAJAMAS" })).toBe("Quantity must be positive");
  });

  it("rejects negative quantity", () => {
    expect(validateLineItem({ quantity: -5, unitCost: 30, unitPrice: 70, productType: "PAJAMAS" })).toBe("Quantity must be positive");
  });

  it("rejects negative unit cost", () => {
    expect(validateLineItem({ quantity: 10, unitCost: -1, unitPrice: 70, productType: "PAJAMAS" })).toBe("Unit cost cannot be negative");
  });

  it("rejects negative unit price", () => {
    expect(validateLineItem({ quantity: 10, unitCost: 30, unitPrice: -5, productType: "PAJAMAS" })).toBe("Unit price cannot be negative");
  });

  it("accepts zero cost (comps/samples)", () => {
    expect(validateLineItem({ quantity: 1, unitCost: 0, unitPrice: 0, productType: "PAJAMAS" })).toBeNull();
  });

  it("rejects missing product type", () => {
    expect(validateLineItem({ quantity: 10, unitCost: 30, unitPrice: 70, productType: "" })).toBe("Product type is required");
  });
});

describe("Line item margin calculation", () => {
  function lineMargin(unitCost: number, unitPrice: number): number {
    if (unitPrice === 0) return 0;
    return ((unitPrice - unitCost) / unitPrice) * 100;
  }

  it("calculates correct margin for pajamas", () => {
    // $30 cost, $70 price = 57% margin
    expect(lineMargin(30, 70)).toBeCloseTo(57.14, 1);
  });

  it("calculates correct margin for embroidery sweater", () => {
    // $35 cost, $85 price = 59% margin
    expect(lineMargin(35, 85)).toBeCloseTo(58.82, 1);
  });

  it("returns 0 for zero price", () => {
    expect(lineMargin(30, 0)).toBe(0);
  });

  it("returns 100% for zero cost", () => {
    expect(lineMargin(0, 70)).toBe(100);
  });
});
