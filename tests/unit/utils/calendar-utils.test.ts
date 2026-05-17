import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getDaysInMonth,
  getFirstDayOfWeek,
  buildCalendarGrid,
  toDateString,
  getMonthLabel,
  getPrevMonth,
  getNextMonth,
  groupEntriesByDate,
} from "@/lib/calendar-utils";

describe("getDaysInMonth", () => {
  it("returns 31 for January", () => {
    expect(getDaysInMonth(2026, 1)).toBe(31);
  });

  it("returns 28 for February (non-leap year)", () => {
    expect(getDaysInMonth(2025, 2)).toBe(28);
  });

  it("returns 29 for February (leap year)", () => {
    expect(getDaysInMonth(2024, 2)).toBe(29);
  });

  it("returns 30 for April", () => {
    expect(getDaysInMonth(2026, 4)).toBe(30);
  });

  it("returns 31 for December", () => {
    expect(getDaysInMonth(2026, 12)).toBe(31);
  });

  it("returns 30 for June", () => {
    expect(getDaysInMonth(2026, 6)).toBe(30);
  });
});

describe("getFirstDayOfWeek", () => {
  it("returns correct day for April 2026 (Wednesday = 3)", () => {
    expect(getFirstDayOfWeek(2026, 4)).toBe(3);
  });

  it("returns correct day for March 2026 (Sunday = 0)", () => {
    expect(getFirstDayOfWeek(2026, 3)).toBe(0);
  });

  it("returns correct day for January 2026 (Thursday = 4)", () => {
    expect(getFirstDayOfWeek(2026, 1)).toBe(4);
  });

  it("returns correct day for February 2026 (Sunday = 0)", () => {
    expect(getFirstDayOfWeek(2026, 2)).toBe(0);
  });
});

describe("toDateString", () => {
  it("formats date as YYYY-MM-DD", () => {
    expect(toDateString(new Date(2026, 3, 15))).toBe("2026-04-15");
  });

  it("zero-pads single-digit month", () => {
    expect(toDateString(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("zero-pads single-digit day", () => {
    expect(toDateString(new Date(2026, 11, 3))).toBe("2026-12-03");
  });

  it("handles December 31", () => {
    expect(toDateString(new Date(2026, 11, 31))).toBe("2026-12-31");
  });

  it("handles January 1", () => {
    expect(toDateString(new Date(2026, 0, 1))).toBe("2026-01-01");
  });
});

describe("getMonthLabel", () => {
  it("returns 'April 2026'", () => {
    expect(getMonthLabel(2026, 4)).toBe("April 2026");
  });

  it("returns 'January 2025'", () => {
    expect(getMonthLabel(2025, 1)).toBe("January 2025");
  });

  it("returns 'December 2026'", () => {
    expect(getMonthLabel(2026, 12)).toBe("December 2026");
  });
});

describe("getPrevMonth", () => {
  it("March → February (same year)", () => {
    expect(getPrevMonth(2026, 3)).toEqual({ year: 2026, month: 2 });
  });

  it("January → December (previous year)", () => {
    expect(getPrevMonth(2026, 1)).toEqual({ year: 2025, month: 12 });
  });

  it("December → November (same year)", () => {
    expect(getPrevMonth(2026, 12)).toEqual({ year: 2026, month: 11 });
  });
});

describe("getNextMonth", () => {
  it("March → April (same year)", () => {
    expect(getNextMonth(2026, 3)).toEqual({ year: 2026, month: 4 });
  });

  it("December → January (next year)", () => {
    expect(getNextMonth(2026, 12)).toEqual({ year: 2027, month: 1 });
  });

  it("January → February (same year)", () => {
    expect(getNextMonth(2026, 1)).toEqual({ year: 2026, month: 2 });
  });
});

describe("buildCalendarGrid", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 15)); // April 15, 2026
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns exactly 42 cells", () => {
    const grid = buildCalendarGrid(2026, 4);
    expect(grid).toHaveLength(42);
  });

  it("marks current-month days correctly", () => {
    const grid = buildCalendarGrid(2026, 4);
    const currentMonth = grid.filter((d) => d.isCurrentMonth);
    expect(currentMonth).toHaveLength(30); // April has 30 days
  });

  it("includes padding from previous month", () => {
    // April 2026 starts on Wednesday (day 3), so 3 days from March
    const grid = buildCalendarGrid(2026, 4);
    const prevMonth = grid.filter((d) => !d.isCurrentMonth && d.dayOfMonth >= 28);
    expect(prevMonth.length).toBeGreaterThanOrEqual(3);
    expect(grid[0].isCurrentMonth).toBe(false);
    expect(grid[0].dayOfMonth).toBe(29); // March 29
  });

  it("includes padding from next month", () => {
    const grid = buildCalendarGrid(2026, 4);
    const lastDay = grid[grid.length - 1];
    expect(lastDay.isCurrentMonth).toBe(false);
  });

  it("marks today correctly", () => {
    const grid = buildCalendarGrid(2026, 4);
    const today = grid.find((d) => d.isToday);
    expect(today).toBeDefined();
    expect(today!.dayOfMonth).toBe(15);
    expect(today!.isCurrentMonth).toBe(true);
  });

  it("no day is marked today when viewing a different month", () => {
    const grid = buildCalendarGrid(2026, 6); // June, but today is April
    const today = grid.find((d) => d.isToday);
    expect(today).toBeUndefined();
  });

  it("generates correct dateStrings for current month", () => {
    const grid = buildCalendarGrid(2026, 4);
    const april1 = grid.find((d) => d.isCurrentMonth && d.dayOfMonth === 1);
    expect(april1!.dateString).toBe("2026-04-01");
    const april30 = grid.find((d) => d.isCurrentMonth && d.dayOfMonth === 30);
    expect(april30!.dateString).toBe("2026-04-30");
  });

  it("first cell is always a Sunday (index 0 of the week)", () => {
    // March 2026 starts on Sunday, so first cell should be March 1
    const grid = buildCalendarGrid(2026, 3);
    expect(grid[0].dayOfMonth).toBe(1);
    expect(grid[0].isCurrentMonth).toBe(true);
  });

  it("handles February in a leap year", () => {
    const grid = buildCalendarGrid(2024, 2);
    const feb = grid.filter((d) => d.isCurrentMonth);
    expect(feb).toHaveLength(29);
  });

  it("handles month starting on Sunday (no prev-month padding)", () => {
    // March 2026 starts on Sunday
    const grid = buildCalendarGrid(2026, 3);
    expect(grid[0].isCurrentMonth).toBe(true);
    expect(grid[0].dayOfMonth).toBe(1);
  });
});

describe("groupEntriesByDate — single-day entries", () => {
  it("groups single-day entries by startDate", () => {
    const entries = [
      { startDate: "2026-04-15T00:00:00Z", endDate: null, title: "A" },
      { startDate: "2026-04-15T00:00:00Z", endDate: null, title: "B" },
      { startDate: "2026-04-20T00:00:00Z", endDate: null, title: "C" },
    ];
    const groups = groupEntriesByDate(entries);
    expect(Object.keys(groups)).toHaveLength(2);
    expect(groups["2026-04-15"]).toHaveLength(2);
    expect(groups["2026-04-20"]).toHaveLength(1);
  });

  it("returns empty object for empty array", () => {
    expect(groupEntriesByDate([])).toEqual({});
  });

  it("handles single entry", () => {
    const groups = groupEntriesByDate([{ startDate: "2026-04-01", endDate: null }]);
    expect(groups["2026-04-01"]).toHaveLength(1);
  });

  it("normalizes ISO datetime strings to date-only keys", () => {
    const entries = [
      { startDate: "2026-04-15T12:30:00.000Z", endDate: null },
      { startDate: "2026-04-15T00:00:00.000Z", endDate: null },
    ];
    const groups = groupEntriesByDate(entries);
    expect(groups["2026-04-15"]).toHaveLength(2);
  });
});

describe("groupEntriesByDate — multi-day entries", () => {
  it("spreads a 3-day entry across all 3 days", () => {
    const entries = [
      { startDate: "2026-04-10", endDate: "2026-04-12", title: "3-day event" },
    ];
    const groups = groupEntriesByDate(entries);
    expect(groups["2026-04-10"]).toHaveLength(1);
    expect(groups["2026-04-11"]).toHaveLength(1);
    expect(groups["2026-04-12"]).toHaveLength(1);
    expect(groups["2026-04-09"]).toBeUndefined();
    expect(groups["2026-04-13"]).toBeUndefined();
  });

  it("handles multi-day entry crossing month boundary", () => {
    const entries = [
      { startDate: "2026-03-30", endDate: "2026-04-02", title: "Cross-month" },
    ];
    const groups = groupEntriesByDate(entries);
    expect(groups["2026-03-30"]).toHaveLength(1);
    expect(groups["2026-03-31"]).toHaveLength(1);
    expect(groups["2026-04-01"]).toHaveLength(1);
    expect(groups["2026-04-02"]).toHaveLength(1);
  });

  it("handles single-day event when endDate equals startDate", () => {
    const entries = [
      { startDate: "2026-04-15", endDate: "2026-04-15", title: "Same day" },
    ];
    const groups = groupEntriesByDate(entries);
    expect(groups["2026-04-15"]).toHaveLength(1);
    expect(Object.keys(groups)).toHaveLength(1);
  });

  it("mixes single-day and multi-day entries", () => {
    const entries = [
      { startDate: "2026-04-10", endDate: "2026-04-12", title: "Multi" },
      { startDate: "2026-04-11", endDate: null, title: "Single" },
    ];
    const groups = groupEntriesByDate(entries);
    expect(groups["2026-04-10"]).toHaveLength(1); // Multi only
    expect(groups["2026-04-11"]).toHaveLength(2); // Multi + Single
    expect(groups["2026-04-12"]).toHaveLength(1); // Multi only
  });

  it("handles week-long event (7 days)", () => {
    const entries = [
      { startDate: "2026-04-06", endDate: "2026-04-12", title: "Full week" },
    ];
    const groups = groupEntriesByDate(entries);
    expect(Object.keys(groups)).toHaveLength(7);
    for (let d = 6; d <= 12; d++) {
      expect(groups[`2026-04-${String(d).padStart(2, "0")}`]).toHaveLength(1);
    }
  });

  it("handles null endDate as single-day", () => {
    const entries = [
      { startDate: "2026-04-15", endDate: null, title: "No end" },
    ];
    const groups = groupEntriesByDate(entries);
    expect(Object.keys(groups)).toHaveLength(1);
    expect(groups["2026-04-15"]).toHaveLength(1);
  });
});
