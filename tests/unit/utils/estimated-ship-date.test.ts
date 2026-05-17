import { describe, it, expect } from "vitest";
import { estimatedShipDate } from "@/lib/utils";

describe("estimatedShipDate", () => {
  it("returns null when orderPlacedDate is null", () => {
    expect(estimatedShipDate(null, 30)).toBeNull();
  });

  it("returns null when orderPlacedDate is undefined", () => {
    expect(estimatedShipDate(undefined, 30)).toBeNull();
  });

  it("returns null when leadTimeDays is null", () => {
    expect(estimatedShipDate("2026-01-15", null)).toBeNull();
  });

  it("returns null when leadTimeDays is 0 (falsy)", () => {
    expect(estimatedShipDate("2026-01-15", 0)).toBeNull();
  });

  it("handles date-only string (YYYY-MM-DD) — noon local parse", () => {
    const d = estimatedShipDate("2026-01-15", 30);
    expect(d).toBeInstanceOf(Date);
    expect(d!.getFullYear()).toBe(2026);
    expect(d!.getMonth()).toBe(1); // Feb (0-indexed)
    expect(d!.getDate()).toBe(14);
  });

  it("handles full ISO string from Prisma ('2026-01-15T00:00:00.000Z') without producing an invalid date", () => {
    // Regression: previously appended 'T12:00:00' to any string, making
    // '2026-01-15T00:00:00.000ZT12:00:00' — an Invalid Date whose
    // .toISOString() later crashed the order detail page.
    const d = estimatedShipDate("2026-01-15T00:00:00.000Z", 30);
    expect(d).toBeInstanceOf(Date);
    expect(isNaN(d!.getTime())).toBe(false);
    // Sanity: calling toISOString() must not throw
    expect(() => d!.toISOString()).not.toThrow();
  });

  it("handles a Date input directly", () => {
    const input = new Date("2026-01-15T10:00:00.000Z");
    const d = estimatedShipDate(input, 30);
    expect(d).toBeInstanceOf(Date);
    expect(isNaN(d!.getTime())).toBe(false);
  });

  it("returns null for an unparseable string instead of producing an Invalid Date", () => {
    expect(estimatedShipDate("not a date", 30)).toBeNull();
  });

  it("returns null for an empty string", () => {
    // Empty string is falsy so it's short-circuited earlier, but make sure
    // we don't regress the behavior.
    expect(estimatedShipDate("", 30)).toBeNull();
  });

  it("adds the lead time in days", () => {
    const d = estimatedShipDate("2026-01-01", 10);
    expect(d!.getDate()).toBe(11);
    expect(d!.getMonth()).toBe(0); // Jan
  });

  it("rolls over month boundary correctly", () => {
    const d = estimatedShipDate("2026-01-25", 10);
    expect(d!.getMonth()).toBe(1); // Feb
    expect(d!.getDate()).toBe(4);
  });

  it("never returns an Invalid Date for any combination of inputs", () => {
    const inputs: Array<[string | Date | null | undefined, number | null | undefined]> = [
      [null, 30],
      [undefined, 30],
      ["2026-01-15", null],
      ["2026-01-15", 0],
      ["2026-01-15", 30],
      ["2026-01-15T00:00:00.000Z", 30],
      [new Date("2026-01-15"), 30],
      ["garbage", 30],
      ["", 30],
    ];
    for (const [placed, lead] of inputs) {
      const d = estimatedShipDate(placed, lead);
      if (d !== null) {
        expect(isNaN(d.getTime())).toBe(false);
      }
    }
  });
});
