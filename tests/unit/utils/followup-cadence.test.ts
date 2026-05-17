import { describe, it, expect } from "vitest";
import { getNextFollowupDate, addBusinessDays } from "@/lib/utils";

describe("getNextFollowupDate", () => {
  // Use a Monday so business days are easy to verify
  const monday = new Date(2026, 2, 23); // March 23, 2026

  it("first follow-up (count=0) is 5 business days out", () => {
    const result = getNextFollowupDate(monday, 0);
    const expected = addBusinessDays(monday, 5);
    expect(result.getTime()).toBe(expected.getTime());
  });

  it("second follow-up (count=1) is 3 business days out", () => {
    const result = getNextFollowupDate(monday, 1);
    const expected = addBusinessDays(monday, 3);
    expect(result.getTime()).toBe(expected.getTime());
  });

  it("third follow-up (count=2) is 2 business days out", () => {
    const result = getNextFollowupDate(monday, 2);
    const expected = addBusinessDays(monday, 2);
    expect(result.getTime()).toBe(expected.getTime());
  });

  it("fourth follow-up (count=3) is 2 business days out", () => {
    const result = getNextFollowupDate(monday, 3);
    const expected = addBusinessDays(monday, 2);
    expect(result.getTime()).toBe(expected.getTime());
  });

  it("tenth follow-up (count=9) is still 2 business days out", () => {
    const result = getNextFollowupDate(monday, 9);
    const expected = addBusinessDays(monday, 2);
    expect(result.getTime()).toBe(expected.getTime());
  });

  it("follow-up from Friday skips weekend", () => {
    const friday = new Date(2026, 2, 27);
    const result = getNextFollowupDate(friday, 0); // 5 business days
    expect(result.getDay()).not.toBe(0); // not Sunday
    expect(result.getDay()).not.toBe(6); // not Saturday
  });
});
