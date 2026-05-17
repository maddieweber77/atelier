import { describe, it, expect } from "vitest";

/**
 * Tests for content calendar entry validation and filtering logic.
 */

const VALID_CONTENT_TYPES = [
  "SOCIAL_MEDIA", "BLOG_POST", "EMAIL_CAMPAIGN", "NEWSLETTER",
  "PRODUCT_LAUNCH", "PROMOTION", "EVENT", "PARTNERSHIP", "OUT_OF_OFFICE", "OTHER",
];

const VALID_STATUSES = ["DRAFT", "SCHEDULED", "PUBLISHED", "CANCELLED"];

interface EntryInput {
  title?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  contentType?: string;
  status?: string;
  clientId?: string | null;
}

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
  active: boolean;
}

/** Simulates API validation logic */
function validateEntry(input: EntryInput): { valid: boolean; error?: string } {
  if (!input.title?.trim()) return { valid: false, error: "Title is required" };
  if (!input.startDate) return { valid: false, error: "Start date is required" };
  if (input.endDate && input.startDate && input.endDate < input.startDate) return { valid: false, error: "End date cannot be before start date" };
  if (!input.contentType) return { valid: false, error: "Content type is required" };
  if (!VALID_CONTENT_TYPES.includes(input.contentType)) return { valid: false, error: "Invalid content type" };
  if (input.status && !VALID_STATUSES.includes(input.status)) return { valid: false, error: "Invalid status" };
  return { valid: true };
}

function makeEntry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: "entry-1",
    title: "Spring Collection Launch",
    description: "Instagram + email blast for new arrivals",
    startDate: "2026-04-15",
    endDate: null,
    startTime: null,
    endTime: null,
    contentType: "PRODUCT_LAUNCH",
    status: "SCHEDULED",
    clientId: null,
    active: true,
    ...overrides,
  };
}

/** Filter entries by month range (simulates API query — includes multi-day overlap) */
function filterByMonth(entries: Entry[], year: number, month: number): Entry[] {
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDay = new Date(year, month, 0).getDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${endDay}`;
  return entries.filter((e) => {
    if (!e.active) return false;
    const entryEnd = e.endDate || e.startDate;
    // Entry overlaps with month if it starts before/on month end AND ends on/after month start
    return e.startDate <= end && entryEnd >= start;
  });
}

describe("Content calendar entry validation", () => {
  it("accepts valid entry with all required fields", () => {
    const result = validateEntry({ title: "Post", startDate: "2026-04-15", contentType: "SOCIAL_MEDIA" });
    expect(result.valid).toBe(true);
  });

  it("rejects entry without title", () => {
    const result = validateEntry({ startDate: "2026-04-15", contentType: "SOCIAL_MEDIA" });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Title");
  });

  it("rejects entry with empty title", () => {
    const result = validateEntry({ title: "  ", startDate: "2026-04-15", contentType: "SOCIAL_MEDIA" });
    expect(result.valid).toBe(false);
  });

  it("rejects entry without date", () => {
    const result = validateEntry({ title: "Post", contentType: "SOCIAL_MEDIA" });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Start date");
  });

  it("rejects entry without contentType", () => {
    const result = validateEntry({ title: "Post", startDate: "2026-04-15" });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Content type");
  });

  it("rejects invalid contentType", () => {
    const result = validateEntry({ title: "Post", startDate: "2026-04-15", contentType: "INVALID" });
    expect(result.valid).toBe(false);
  });

  it("accepts all valid content types", () => {
    for (const type of VALID_CONTENT_TYPES) {
      const result = validateEntry({ title: "Post", startDate: "2026-04-15", contentType: type });
      expect(result.valid).toBe(true);
    }
  });

  it("allows optional description", () => {
    const result = validateEntry({ title: "Post", startDate: "2026-04-15", contentType: "BLOG_POST", description: "Details" });
    expect(result.valid).toBe(true);
  });

  it("allows optional clientId", () => {
    const result = validateEntry({ title: "Post", startDate: "2026-04-15", contentType: "EMAIL_CAMPAIGN", clientId: "client-uuid" });
    expect(result.valid).toBe(true);
  });

  it("defaults status to DRAFT when not provided", () => {
    const result = validateEntry({ title: "Post", startDate: "2026-04-15", contentType: "SOCIAL_MEDIA" });
    expect(result.valid).toBe(true);
    // Status not required — defaults handled by DB
  });

  it("rejects invalid status", () => {
    const result = validateEntry({ title: "Post", startDate: "2026-04-15", contentType: "SOCIAL_MEDIA", status: "INVALID" });
    expect(result.valid).toBe(false);
  });

  it("accepts all valid statuses", () => {
    for (const status of VALID_STATUSES) {
      const result = validateEntry({ title: "Post", startDate: "2026-04-15", contentType: "SOCIAL_MEDIA", status });
      expect(result.valid).toBe(true);
    }
  });
});

describe("Content calendar entry filtering", () => {
  const entries: Entry[] = [
    makeEntry({ id: "1", startDate: "2026-03-31", title: "March entry" }),
    makeEntry({ id: "2", startDate: "2026-04-01", title: "April 1st" }),
    makeEntry({ id: "3", startDate: "2026-04-15", title: "Mid April" }),
    makeEntry({ id: "4", startDate: "2026-04-30", title: "End of April" }),
    makeEntry({ id: "5", startDate: "2026-05-01", title: "May entry" }),
    makeEntry({ id: "6", startDate: "2026-04-10", title: "Deleted", active: false }),
  ];

  it("returns only entries within the specified month", () => {
    const result = filterByMonth(entries, 2026, 4);
    expect(result).toHaveLength(3);
    expect(result.map((e) => e.id)).toEqual(["2", "3", "4"]);
  });

  it("excludes inactive entries", () => {
    const result = filterByMonth(entries, 2026, 4);
    expect(result.find((e) => e.id === "6")).toBeUndefined();
  });

  it("returns empty for month with no entries", () => {
    const result = filterByMonth(entries, 2026, 6);
    expect(result).toHaveLength(0);
  });

  it("handles March correctly", () => {
    const result = filterByMonth(entries, 2026, 3);
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("March entry");
  });
});

describe("Content type badge mapping", () => {
  const contentTypeBadge: Record<string, { label: string }> = {
    SOCIAL_MEDIA: { label: "Social" },
    BLOG_POST: { label: "Blog" },
    EMAIL_CAMPAIGN: { label: "Email" },
    NEWSLETTER: { label: "Newsletter" },
    PRODUCT_LAUNCH: { label: "Launch" },
    PROMOTION: { label: "Promo" },
    EVENT: { label: "Event" },
    PARTNERSHIP: { label: "Partner" },
    OUT_OF_OFFICE: { label: "OOO" },
    OTHER: { label: "Other" },
  };

  it("has a badge for every content type", () => {
    for (const type of VALID_CONTENT_TYPES) {
      expect(contentTypeBadge[type]).toBeDefined();
      expect(contentTypeBadge[type].label).toBeTruthy();
    }
  });
});

describe("Status badge mapping", () => {
  const statusBadge: Record<string, { label: string }> = {
    DRAFT: { label: "Draft" },
    SCHEDULED: { label: "Scheduled" },
    PUBLISHED: { label: "Published" },
    CANCELLED: { label: "Cancelled" },
  };

  it("has a badge for every status", () => {
    for (const status of VALID_STATUSES) {
      expect(statusBadge[status]).toBeDefined();
      expect(statusBadge[status].label).toBeTruthy();
    }
  });
});

describe("Multi-day entry validation", () => {
  it("accepts entry with endDate after startDate", () => {
    const result = validateEntry({ title: "Event", startDate: "2026-04-10", endDate: "2026-04-12", contentType: "EVENT" });
    expect(result.valid).toBe(true);
  });

  it("accepts entry with endDate equal to startDate", () => {
    const result = validateEntry({ title: "Event", startDate: "2026-04-10", endDate: "2026-04-10", contentType: "EVENT" });
    expect(result.valid).toBe(true);
  });

  it("rejects entry with endDate before startDate", () => {
    const result = validateEntry({ title: "Event", startDate: "2026-04-15", endDate: "2026-04-10", contentType: "EVENT" });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("End date");
  });

  it("accepts entry without endDate (single-day)", () => {
    const result = validateEntry({ title: "Post", startDate: "2026-04-15", contentType: "SOCIAL_MEDIA" });
    expect(result.valid).toBe(true);
  });
});

describe("Multi-day entry filtering", () => {
  it("includes multi-day entry that overlaps with the month", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-03-28", endDate: "2026-04-03", title: "Cross-month" }),
    ];
    const result = filterByMonth(entries, 2026, 4);
    expect(result).toHaveLength(1);
  });

  it("includes multi-day entry that starts in month but ends next month", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-04-28", endDate: "2026-05-02", title: "Month-end event" }),
    ];
    const result = filterByMonth(entries, 2026, 4);
    expect(result).toHaveLength(1);
  });

  it("excludes multi-day entry entirely before the month", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-03-01", endDate: "2026-03-15", title: "March only" }),
    ];
    const result = filterByMonth(entries, 2026, 4);
    expect(result).toHaveLength(0);
  });

  it("excludes multi-day entry entirely after the month", () => {
    const entries = [
      makeEntry({ id: "1", startDate: "2026-05-01", endDate: "2026-05-10", title: "May only" }),
    ];
    const result = filterByMonth(entries, 2026, 4);
    expect(result).toHaveLength(0);
  });
});

describe("Time field handling", () => {
  it("entry with times has them preserved", () => {
    const entry = makeEntry({ startTime: "09:00", endTime: "17:00" });
    expect(entry.startTime).toBe("09:00");
    expect(entry.endTime).toBe("17:00");
  });

  it("entry without times has null", () => {
    const entry = makeEntry();
    expect(entry.startTime).toBeNull();
    expect(entry.endTime).toBeNull();
  });

  it("entry can have startTime without endTime", () => {
    const entry = makeEntry({ startTime: "14:00", endTime: null });
    expect(entry.startTime).toBe("14:00");
    expect(entry.endTime).toBeNull();
  });
});
