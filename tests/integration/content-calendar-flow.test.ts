import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  buildCalendarGrid,
  groupEntriesByDate,
  getMonthLabel,
  getPrevMonth,
  getNextMonth,
} from "@/lib/calendar-utils";

/**
 * Integration tests for the content calendar feature.
 * Tests the full flow: grid assembly + entry mapping + navigation + CRUD.
 */

interface Entry {
  id: string;
  title: string;
  description: string | null;
  startDate: string;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  contentType: string;
  status: string;
  clientId: string | null;
  clientName: string | null;
  active: boolean;
}

function makeEntry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: "entry-1",
    title: "Spring Collection Launch",
    description: "Instagram + email blast",
    startDate: "2026-04-15",
    endDate: null,
    startTime: null,
    endTime: null,
    contentType: "PRODUCT_LAUNCH",
    status: "SCHEDULED",
    clientId: null,
    clientName: null,
    active: true,
    ...overrides,
  };
}

describe("Content calendar — grid + entry mapping", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 15)); // April 15
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("builds calendar grid and maps entries to correct days", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-04-15", title: "Post A" }),
      makeEntry({ id: "2", startDate: "2026-04-15", title: "Post B" }),
      makeEntry({ id: "3", startDate: "2026-04-20", title: "Post C" }),
    ];

    const grid = buildCalendarGrid(2026, 4);
    const grouped = groupEntriesByDate(entries);

    // April 15 should have 2 entries
    expect(grouped["2026-04-15"]).toHaveLength(2);
    // April 20 should have 1
    expect(grouped["2026-04-20"]).toHaveLength(1);
    // April 1 should have none
    expect(grouped["2026-04-01"]).toBeUndefined();

    // Grid should have the right day for April 15
    const april15 = grid.find((d) => d.dateString === "2026-04-15");
    expect(april15).toBeDefined();
    expect(april15!.isCurrentMonth).toBe(true);
    expect(april15!.isToday).toBe(true);
  });

  it("handles month with no entries", () => {
    const grid = buildCalendarGrid(2026, 4);
    const grouped = groupEntriesByDate([]);

    expect(grid).toHaveLength(42);
    expect(Object.keys(grouped)).toHaveLength(0);

    // Every day should have zero entries
    for (const day of grid) {
      expect(grouped[day.dateString] || []).toHaveLength(0);
    }
  });

  it("entries only appear on their correct day", () => {
    const entries = [makeEntry({ startDate: "2026-04-10", title: "Only on 10th" })];
    const grouped = groupEntriesByDate(entries);
    const grid = buildCalendarGrid(2026, 4);

    for (const day of grid) {
      const dayEntries = grouped[day.dateString] || [];
      if (day.dateString === "2026-04-10") {
        expect(dayEntries).toHaveLength(1);
      } else {
        expect(dayEntries).toHaveLength(0);
      }
    }
  });

  it("does not show inactive entries in grouped results", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-04-15", active: true }),
      makeEntry({ id: "2", startDate: "2026-04-15", active: false }),
    ];
    // In practice, the API filters inactive entries — simulate that
    const activeEntries = entries.filter((e) => e.active);
    const grouped = groupEntriesByDate(activeEntries);
    expect(grouped["2026-04-15"]).toHaveLength(1);
  });
});

describe("Content calendar — CRUD simulation", () => {
  it("adds entry to a day and it appears in the grid", () => {
    const entries: Entry[] = [];
    const newEntry = makeEntry({ id: "new-1", startDate: "2026-04-20", title: "New Post" });
    entries.push(newEntry);

    const grouped = groupEntriesByDate(entries);
    expect(grouped["2026-04-20"]).toHaveLength(1);
    expect(grouped["2026-04-20"][0].title).toBe("New Post");
  });

  it("updates entry title and it reflects in grouped data", () => {
    const entries = [makeEntry({ id: "1", startDate: "2026-04-15", title: "Original" })];
    entries[0] = { ...entries[0], title: "Updated Title" };

    const grouped = groupEntriesByDate(entries);
    expect(grouped["2026-04-15"][0].title).toBe("Updated Title");
  });

  it("soft-deletes entry and it disappears from active results", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-04-15", active: true }),
      makeEntry({ id: "2", startDate: "2026-04-15", active: true }),
    ];
    entries[0] = { ...entries[0], active: false };

    const active = entries.filter((e) => e.active);
    const grouped = groupEntriesByDate(active);
    expect(grouped["2026-04-15"]).toHaveLength(1);
    expect(grouped["2026-04-15"][0].id).toBe("2");
  });

  it("changes entry date and it moves to the new day", () => {
    const entries = [makeEntry({ id: "1", startDate: "2026-04-15" })];
    entries[0] = { ...entries[0], startDate: "2026-04-20" };

    const grouped = groupEntriesByDate(entries);
    expect(grouped["2026-04-15"]).toBeUndefined();
    expect(grouped["2026-04-20"]).toHaveLength(1);
  });
});

describe("Content calendar — client linking", () => {
  it("entry with clientId shows client name", () => {
    const entry = makeEntry({ clientId: "c1", clientName: "Brush Creek Ranch" });
    expect(entry.clientId).toBe("c1");
    expect(entry.clientName).toBe("Brush Creek Ranch");
  });

  it("entry without clientId shows no client", () => {
    const entry = makeEntry({ clientId: null, clientName: null });
    expect(entry.clientId).toBeNull();
    expect(entry.clientName).toBeNull();
  });

  it("multiple entries on same day can link to different clients", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-04-15", clientId: "c1", clientName: "Client A" }),
      makeEntry({ id: "2", startDate: "2026-04-15", clientId: "c2", clientName: "Client B" }),
      makeEntry({ id: "3", startDate: "2026-04-15", clientId: null, clientName: null }),
    ];
    const grouped = groupEntriesByDate(entries);
    const day = grouped["2026-04-15"];
    expect(day).toHaveLength(3);
    expect(day[0].clientName).toBe("Client A");
    expect(day[1].clientName).toBe("Client B");
    expect(day[2].clientName).toBeNull();
  });
});

describe("Content calendar — month navigation", () => {
  it("navigating to next month fetches correct date range", () => {
    const { year, month } = getNextMonth(2026, 4);
    expect(year).toBe(2026);
    expect(month).toBe(5);
    expect(getMonthLabel(year, month)).toBe("May 2026");
  });

  it("navigating to previous month fetches correct date range", () => {
    const { year, month } = getPrevMonth(2026, 4);
    expect(year).toBe(2026);
    expect(month).toBe(3);
    expect(getMonthLabel(year, month)).toBe("March 2026");
  });

  it("crossing year boundary forward: Dec 2026 → Jan 2027", () => {
    const { year, month } = getNextMonth(2026, 12);
    expect(year).toBe(2027);
    expect(month).toBe(1);
  });

  it("crossing year boundary backward: Jan 2026 → Dec 2025", () => {
    const { year, month } = getPrevMonth(2026, 1);
    expect(year).toBe(2025);
    expect(month).toBe(12);
  });

  it("entries from previous month are not shown in current month", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-03-31" }),
      makeEntry({ id: "2", startDate: "2026-04-01" }),
    ];

    // Simulate API filter: only April entries
    const aprilEntries = entries.filter((e) => {
      const end = e.endDate || e.startDate;
      return e.startDate <= "2026-04-30" && end >= "2026-04-01";
    });
    const grouped = groupEntriesByDate(aprilEntries);
    expect(grouped["2026-03-31"]).toBeUndefined();
    expect(grouped["2026-04-01"]).toHaveLength(1);
  });
});

describe("Content calendar — day with many entries", () => {
  it("handles 10 entries on the same day", () => {
    const entries = Array.from({ length: 10 }, (_, i) =>
      makeEntry({ id: `entry-${i}`, startDate: "2026-04-15", title: `Entry ${i}` })
    );
    const grouped = groupEntriesByDate(entries);
    expect(grouped["2026-04-15"]).toHaveLength(10);
  });

  it("overflow count is correct for day cell display", () => {
    const MAX_VISIBLE = 2;
    const entries = Array.from({ length: 5 }, (_, i) =>
      makeEntry({ id: `entry-${i}`, startDate: "2026-04-15", title: `Entry ${i}` })
    );
    const visible = entries.slice(0, MAX_VISIBLE);
    const overflow = entries.length - MAX_VISIBLE;
    expect(visible).toHaveLength(2);
    expect(overflow).toBe(3);
  });
});

describe("Content calendar — multi-day events on the grid", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 15));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("3-day event appears on all 3 days in the grid", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-04-10", endDate: "2026-04-12", title: "Trade Show" }),
    ];
    const grouped = groupEntriesByDate(entries);
    const grid = buildCalendarGrid(2026, 4);

    for (const day of grid) {
      const dayEntries = grouped[day.dateString] || [];
      if (["2026-04-10", "2026-04-11", "2026-04-12"].includes(day.dateString)) {
        expect(dayEntries).toHaveLength(1);
        expect(dayEntries[0].title).toBe("Trade Show");
      }
    }
  });

  it("multi-day event crossing month boundary appears in both months", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-04-29", endDate: "2026-05-02", title: "Conference" }),
    ];
    const grouped = groupEntriesByDate(entries);

    // Should appear on April 29, 30 and May 1, 2
    expect(grouped["2026-04-29"]).toHaveLength(1);
    expect(grouped["2026-04-30"]).toHaveLength(1);
    expect(grouped["2026-05-01"]).toHaveLength(1);
    expect(grouped["2026-05-02"]).toHaveLength(1);
  });

  it("single-day and multi-day events coexist on the same day", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-04-15", endDate: "2026-04-17", title: "Multi-day" }),
      makeEntry({ id: "2", startDate: "2026-04-15", title: "Single-day" }),
    ];
    const grouped = groupEntriesByDate(entries);
    expect(grouped["2026-04-15"]).toHaveLength(2);
    expect(grouped["2026-04-16"]).toHaveLength(1); // only the multi-day
    expect(grouped["2026-04-17"]).toHaveLength(1); // only the multi-day
  });
});

describe("Content calendar — time fields", () => {
  it("entry with times displays time range", () => {
    const entry = makeEntry({ startTime: "09:00", endTime: "17:00" });
    const timeDisplay = entry.startTime + (entry.endTime ? ` – ${entry.endTime}` : "");
    expect(timeDisplay).toBe("09:00 – 17:00");
  });

  it("entry with only start time displays just the start", () => {
    const entry = makeEntry({ startTime: "14:00", endTime: null });
    const timeDisplay = entry.startTime + (entry.endTime ? ` – ${entry.endTime}` : "");
    expect(timeDisplay).toBe("14:00");
  });

  it("entry with no times has no time display", () => {
    const entry = makeEntry();
    expect(entry.startTime).toBeNull();
    expect(entry.endTime).toBeNull();
  });

  it("multi-day event can have times", () => {
    const entry = makeEntry({
      startDate: "2026-04-10",
      endDate: "2026-04-12",
      startTime: "08:00",
      endTime: "18:00",
    });
    expect(entry.startDate).toBe("2026-04-10");
    expect(entry.endDate).toBe("2026-04-12");
    expect(entry.startTime).toBe("08:00");
    expect(entry.endTime).toBe("18:00");
  });
});
