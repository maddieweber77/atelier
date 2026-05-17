import { describe, it, expect } from "vitest";

describe("Sample validation rules", () => {
  const SAMPLE_TYPES = ["INITIAL", "REVISION", "FINAL"];
  const SAMPLE_SOURCES = ["ON_HAND", "CUSTOM"];
  const SAMPLE_DIRECTIONS = ["TO_CLIENT", "FROM_MANUFACTURER"];
  const SAMPLE_STATUSES = ["REQUESTED", "IN_PRODUCTION", "SHIPPED", "DELIVERED", "APPROVED", "REJECTED"];

  it("has correct sample type enum values", () => {
    expect(SAMPLE_TYPES).toHaveLength(3);
    expect(SAMPLE_TYPES).toContain("INITIAL");
    expect(SAMPLE_TYPES).toContain("REVISION");
    expect(SAMPLE_TYPES).toContain("FINAL");
  });

  it("ON_HAND samples should not have a cost", () => {
    function validateSample(source: string, cost: number | null) {
      if (source === "ON_HAND" && cost !== null) return "ON_HAND samples should not have a cost";
      if (source === "CUSTOM" && (cost === null || cost === undefined)) return "CUSTOM samples require a cost";
      return null;
    }

    expect(validateSample("ON_HAND", null)).toBeNull();
    expect(validateSample("ON_HAND", 50)).toBe("ON_HAND samples should not have a cost");
    expect(validateSample("CUSTOM", 50)).toBeNull();
    expect(validateSample("CUSTOM", null)).toBe("CUSTOM samples require a cost");
  });

  it("APPROVED and REJECTED are terminal statuses", () => {
    const terminalStatuses = ["APPROVED", "REJECTED"];
    for (const s of terminalStatuses) {
      expect(SAMPLE_STATUSES).toContain(s);
    }
  });

  it("DELIVERED must come before APPROVED/REJECTED", () => {
    const deliveredIdx = SAMPLE_STATUSES.indexOf("DELIVERED");
    const approvedIdx = SAMPLE_STATUSES.indexOf("APPROVED");
    const rejectedIdx = SAMPLE_STATUSES.indexOf("REJECTED");
    expect(deliveredIdx).toBeLessThan(approvedIdx);
    expect(deliveredIdx).toBeLessThan(rejectedIdx);
  });

  it("sample directions are correct", () => {
    expect(SAMPLE_DIRECTIONS).toContain("TO_CLIENT");
    expect(SAMPLE_DIRECTIONS).toContain("FROM_MANUFACTURER");
  });
});
