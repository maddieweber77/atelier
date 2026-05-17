import { describe, it, expect } from "vitest";

/**
 * Tests for manufacturer activity filtering logic.
 * Mirrors the query logic in GET /api/dashboard/manufacturer-activity.
 */

interface ActivityLog {
  id: string;
  eventType: string;
  user: string;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  order: { id: string; orderNumber: string; dealName: string | null } | null;
}

function filterManufacturerActivity(
  logs: ActivityLog[],
  options: { since?: string; limit?: number } = {}
): ActivityLog[] {
  let filtered = logs.filter(
    (log) =>
      log.metadata &&
      typeof log.metadata === "object" &&
      log.metadata.source === "manufacturer_portal"
  );

  if (options.since) {
    const sinceDate = new Date(options.since);
    filtered = filtered.filter((log) => new Date(log.createdAt) > sinceDate);
  }

  // Sort newest first
  filtered.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const limit = options.limit ?? 20;
  return filtered.slice(0, limit);
}

function formatActivityForDashboard(log: ActivityLog) {
  return {
    id: log.id,
    eventType: log.eventType,
    user: log.user,
    action: log.action,
    createdAt: log.createdAt,
    orderNumber: log.order?.orderNumber || null,
    manufacturerName:
      (log.metadata?.manufacturerName as string) || null,
  };
}

const sampleLogs: ActivityLog[] = [
  {
    id: "log-1",
    eventType: "NOTE",
    user: "Renee",
    action: "Fabric delayed 2 weeks",
    metadata: {
      source: "manufacturer_portal",
      manufacturerName: "Pacific Textiles",
      manufacturerUserId: "user-1",
    },
    createdAt: "2026-04-09T10:00:00Z",
    order: { id: "o1", orderNumber: "ORD-2026-0001", dealName: "PJs" },
  },
  {
    id: "log-2",
    eventType: "STATUS_CHANGE",
    user: "Renee",
    action: "Production status → SHIPPED (tracking: 1Z999)",
    metadata: {
      source: "manufacturer_portal",
      manufacturerName: "Pacific Textiles",
      manufacturerUserId: "user-1",
      trackingNumber: "1Z999",
    },
    createdAt: "2026-04-09T14:00:00Z",
    order: { id: "o2", orderNumber: "ORD-2026-0002", dealName: "Sweaters" },
  },
  {
    id: "log-3",
    eventType: "NOTE",
    user: "Jordan",
    action: "Checked in with manufacturer",
    metadata: null, // Admin-created note — no source
    createdAt: "2026-04-09T12:00:00Z",
    order: { id: "o1", orderNumber: "ORD-2026-0001", dealName: "PJs" },
  },
  {
    id: "log-4",
    eventType: "STATUS_CHANGE",
    user: "system",
    action: "Production status → IN_PRODUCTION",
    metadata: { source: "admin" },
    createdAt: "2026-04-08T09:00:00Z",
    order: { id: "o3", orderNumber: "ORD-2026-0003", dealName: null },
  },
  {
    id: "log-5",
    eventType: "NOTE",
    user: "Factory Contact",
    action: "Estimated ship date updated to 2026-05-15",
    metadata: {
      source: "manufacturer_portal",
      manufacturerName: "Other Factory",
      manufacturerUserId: "user-2",
    },
    createdAt: "2026-04-08T16:00:00Z",
    order: { id: "o4", orderNumber: "ORD-2026-0004", dealName: "Robes" },
  },
];

describe("filterManufacturerActivity", () => {
  it("returns only activity logs with source: manufacturer_portal", () => {
    const result = filterManufacturerActivity(sampleLogs);
    expect(result).toHaveLength(3);
    result.forEach((log) => {
      expect(log.metadata?.source).toBe("manufacturer_portal");
    });
  });

  it("excludes activity logs with no metadata", () => {
    const result = filterManufacturerActivity(sampleLogs);
    const ids = result.map((l) => l.id);
    expect(ids).not.toContain("log-3");
  });

  it("excludes activity logs with different source values", () => {
    const result = filterManufacturerActivity(sampleLogs);
    const ids = result.map((l) => l.id);
    expect(ids).not.toContain("log-4");
  });

  it("excludes admin-created notes (no source field)", () => {
    const result = filterManufacturerActivity(sampleLogs);
    const ids = result.map((l) => l.id);
    expect(ids).not.toContain("log-3");
  });

  it("returns results sorted by createdAt desc (newest first)", () => {
    const result = filterManufacturerActivity(sampleLogs);
    for (let i = 1; i < result.length; i++) {
      expect(new Date(result[i - 1].createdAt).getTime()).toBeGreaterThanOrEqual(
        new Date(result[i].createdAt).getTime()
      );
    }
  });

  it("respects the limit parameter", () => {
    const result = filterManufacturerActivity(sampleLogs, { limit: 1 });
    expect(result).toHaveLength(1);
  });

  it("filters by 'since' date — only returns entries after that date", () => {
    const result = filterManufacturerActivity(sampleLogs, {
      since: "2026-04-09T00:00:00Z",
    });
    expect(result).toHaveLength(2); // log-1 and log-2
    result.forEach((log) => {
      expect(new Date(log.createdAt).getTime()).toBeGreaterThan(
        new Date("2026-04-09T00:00:00Z").getTime()
      );
    });
  });

  it("returns empty array when no manufacturer activity exists", () => {
    const adminOnlyLogs = sampleLogs.filter((l) => !l.metadata?.source || l.metadata.source !== "manufacturer_portal");
    const result = filterManufacturerActivity(adminOnlyLogs);
    expect(result).toEqual([]);
  });

  it("handles metadata that is valid object but missing source field", () => {
    const logs = [
      {
        id: "log-x",
        eventType: "NOTE",
        user: "someone",
        action: "test",
        metadata: { someField: "value" },
        createdAt: "2026-04-09T10:00:00Z",
        order: null,
      },
    ];
    const result = filterManufacturerActivity(logs);
    expect(result).toEqual([]);
  });
});

describe("formatActivityForDashboard", () => {
  it("includes order number from related order", () => {
    const formatted = formatActivityForDashboard(sampleLogs[0]);
    expect(formatted.orderNumber).toBe("ORD-2026-0001");
  });

  it("includes manufacturer name from metadata", () => {
    const formatted = formatActivityForDashboard(sampleLogs[0]);
    expect(formatted.manufacturerName).toBe("Pacific Textiles");
  });

  it("includes action text from activity log", () => {
    const formatted = formatActivityForDashboard(sampleLogs[0]);
    expect(formatted.action).toBe("Fabric delayed 2 weeks");
  });

  it("includes createdAt timestamp", () => {
    const formatted = formatActivityForDashboard(sampleLogs[0]);
    expect(formatted.createdAt).toBe("2026-04-09T10:00:00Z");
  });

  it("handles missing order relation gracefully", () => {
    const logNoOrder = { ...sampleLogs[0], order: null };
    const formatted = formatActivityForDashboard(logNoOrder);
    expect(formatted.orderNumber).toBeNull();
  });

  it("handles missing manufacturer name in metadata", () => {
    const logNoMfgName = {
      ...sampleLogs[0],
      metadata: { source: "manufacturer_portal" },
    };
    const formatted = formatActivityForDashboard(logNoMfgName);
    expect(formatted.manufacturerName).toBeNull();
  });
});
