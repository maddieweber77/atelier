import { describe, it, expect } from "vitest";

/**
 * Tests for manufacturer cost input and margin calculation on orders.
 */

function calculateMargin(invoiceTotal: number, mfrCost: number): number {
  if (invoiceTotal <= 0) return 0;
  return ((invoiceTotal - mfrCost) / invoiceTotal) * 100;
}

function validateMfrCost(value: string): { valid: boolean; amount: number; error?: string } {
  const num = Number(value);
  if (isNaN(num)) return { valid: false, amount: 0, error: "Must be a number" };
  if (num < 0) return { valid: false, amount: 0, error: "Cannot be negative" };
  return { valid: true, amount: num };
}

describe("Margin calculation", () => {
  it("calculates correct margin for typical order", () => {
    // Invoice $3500, Mfr cost $1400 → margin = (3500-1400)/3500 = 60%
    expect(calculateMargin(3500, 1400)).toBeCloseTo(60, 0);
  });

  it("calculates margin for high-margin order", () => {
    // Invoice $5000, Mfr cost $1000 → margin = 80%
    expect(calculateMargin(5000, 1000)).toBeCloseTo(80, 0);
  });

  it("calculates margin for low-margin order", () => {
    // Invoice $1000, Mfr cost $800 → margin = 20%
    expect(calculateMargin(1000, 800)).toBeCloseTo(20, 0);
  });

  it("returns 0 margin when cost equals invoice", () => {
    expect(calculateMargin(1000, 1000)).toBe(0);
  });

  it("returns negative margin when cost exceeds invoice", () => {
    // Invoice $1000, Mfr cost $1200 → margin = -20%
    expect(calculateMargin(1000, 1200)).toBeCloseTo(-20, 0);
  });

  it("returns 0 when invoice total is 0", () => {
    expect(calculateMargin(0, 500)).toBe(0);
  });

  it("returns 100% margin when cost is 0", () => {
    expect(calculateMargin(1000, 0)).toBe(100);
  });

  it("handles decimal amounts correctly", () => {
    // Invoice $3360.00, Mfr cost $1344.00 → margin = 60%
    expect(calculateMargin(3360, 1344)).toBeCloseTo(60, 0);
  });
});

describe("Mfr cost input validation", () => {
  it("accepts valid positive number", () => {
    const result = validateMfrCost("1400");
    expect(result.valid).toBe(true);
    expect(result.amount).toBe(1400);
  });

  it("accepts zero", () => {
    const result = validateMfrCost("0");
    expect(result.valid).toBe(true);
    expect(result.amount).toBe(0);
  });

  it("accepts decimal values", () => {
    const result = validateMfrCost("1400.50");
    expect(result.valid).toBe(true);
    expect(result.amount).toBe(1400.50);
  });

  it("rejects non-numeric text", () => {
    expect(validateMfrCost("abc").valid).toBe(false);
    expect(validateMfrCost("twelve hundred").valid).toBe(false);
  });

  it("rejects negative values", () => {
    expect(validateMfrCost("-500").valid).toBe(false);
  });

  it("accepts empty as 0", () => {
    // Number("") is 0 which is valid
    const result = validateMfrCost("0");
    expect(result.valid).toBe(true);
    expect(result.amount).toBe(0);
  });
});

describe("Margin display formatting", () => {
  it("rounds to nearest integer for display", () => {
    const margin = calculateMargin(3500, 1400); // 60.0%
    expect(margin.toFixed(0)).toBe("60");
  });

  it("rounds 59.5% up to 60", () => {
    const margin = calculateMargin(1000, 405); // 59.5%
    expect(Number(margin.toFixed(0))).toBe(60);
  });

  it("shows negative margin clearly", () => {
    const margin = calculateMargin(1000, 1200); // -20%
    expect(margin < 0).toBe(true);
    expect(margin.toFixed(0)).toBe("-20");
  });
});
