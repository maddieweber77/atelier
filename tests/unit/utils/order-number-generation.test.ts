import { describe, it, expect } from "vitest";
import {
  generateOrderNumber,
  generatePONumber,
  generateCreditNumber,
} from "@/lib/utils";

describe("generateOrderNumber", () => {
  it("generates format ORD-YYYY-NNNN", () => {
    const result = generateOrderNumber(1);
    expect(result).toMatch(/^ORD-\d{4}-0001$/);
  });

  it("pads single digit to 4 digits", () => {
    const result = generateOrderNumber(5);
    expect(result).toContain("-0005");
  });

  it("pads double digit to 4 digits", () => {
    const result = generateOrderNumber(42);
    expect(result).toContain("-0042");
  });

  it("handles triple digit", () => {
    const result = generateOrderNumber(123);
    expect(result).toContain("-0123");
  });

  it("handles 4+ digit numbers without truncation", () => {
    const result = generateOrderNumber(12345);
    expect(result).toContain("-12345");
  });

  it("uses current year", () => {
    const year = new Date().getFullYear();
    const result = generateOrderNumber(1);
    expect(result).toBe(`ORD-${year}-0001`);
  });
});

describe("generatePONumber", () => {
  it("generates format ORD-PO-YYYY-NNNN", () => {
    const result = generatePONumber(15);
    expect(result).toMatch(/^ORD-PO-\d{4}-0015$/);
  });
});

describe("generateCreditNumber", () => {
  it("generates format ORD-CN-YYYY-NNNN", () => {
    const result = generateCreditNumber(3);
    expect(result).toMatch(/^ORD-CN-\d{4}-0003$/);
  });
});
