import { describe, it, expect } from "vitest";
import { addBusinessDays } from "@/lib/utils";

describe("addBusinessDays", () => {
  it("adds 1 business day on a Monday → Tuesday", () => {
    // 2026-03-23 is a Monday
    const monday = new Date(2026, 2, 23);
    const result = addBusinessDays(monday, 1);
    expect(result.getDay()).toBe(2); // Tuesday
    expect(result.getDate()).toBe(24);
  });

  it("adds 5 business days on a Monday → next Monday", () => {
    const monday = new Date(2026, 2, 23);
    const result = addBusinessDays(monday, 5);
    expect(result.getDay()).toBe(1); // Monday
    expect(result.getDate()).toBe(30);
  });

  it("skips weekends: Friday + 1 → Monday", () => {
    // 2026-03-27 is a Friday
    const friday = new Date(2026, 2, 27);
    const result = addBusinessDays(friday, 1);
    expect(result.getDay()).toBe(1); // Monday
    expect(result.getDate()).toBe(30);
  });

  it("skips weekends: Friday + 3 → Wednesday", () => {
    const friday = new Date(2026, 2, 27);
    const result = addBusinessDays(friday, 3);
    expect(result.getDay()).toBe(3); // Wednesday
    expect(result.getDate()).toBe(1); // April 1
  });

  it("handles starting on Saturday: Saturday + 1 → Monday", () => {
    // 2026-03-28 is a Saturday
    const saturday = new Date(2026, 2, 28);
    const result = addBusinessDays(saturday, 1);
    expect(result.getDay()).toBe(1); // Monday
    expect(result.getDate()).toBe(30);
  });

  it("handles starting on Sunday: Sunday + 1 → Monday", () => {
    // 2026-03-29 is a Sunday
    const sunday = new Date(2026, 2, 29);
    const result = addBusinessDays(sunday, 1);
    expect(result.getDay()).toBe(1); // Monday
    expect(result.getDate()).toBe(30);
  });

  it("adds 0 business days returns same date", () => {
    const monday = new Date(2026, 2, 23);
    const result = addBusinessDays(monday, 0);
    expect(result.getDate()).toBe(23);
  });

  it("handles crossing month boundary", () => {
    // 2026-03-30 is a Monday, adding 5 → April 6 (Monday)
    const monday = new Date(2026, 2, 30);
    const result = addBusinessDays(monday, 5);
    expect(result.getMonth()).toBe(3); // April
    expect(result.getDate()).toBe(6);
  });
});
