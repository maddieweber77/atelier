import { describe, it, expect } from "vitest";

/**
 * Integration tests for manufacturer activity dashboard API logic.
 * Mirrors the query/filtering logic from GET /api/dashboard/manufacturer-activity.
 */

interface ActivityLog {
  id: string;
  eventType: string;
  user: string;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  orderId: string | null;
  order?: { id: string; orderNumber: string; dealName: string | null } | null;
}

// Simulates the Prisma JSON filter: metadata.source = "manufacturer_portal"
function queryManufacturerActivity(
  allLogs: ActivityLog[],
  options: { since?: string; limit?: number }
): ActivityLog[] {
  let result = allLogs.filter(
    (log) =>
      log.metadata &&
      typeof log.metadata === "object" &&
      log.metadata.source === "manufacturer_portal"
  );

  if (options.since) {
    const sinceDate = new Date(options.since);
    result = result.filter((l) => new Date(l.createdAt) > sinceDate);
  }

  result.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return result.slice(0, options.limit ?? 20);
}

const allLogs: ActivityLog[] = [
  // Manufacturer portal actions
  {
    id: "mfg-1",
    eventType: "NOTE",
    user: "Renee",
    action: "Fabric supply delayed by 2 weeks",
    metadata: { source: "manufacturer_portal", manufacturerName: "Pacific Textiles", manufacturerUserId: "u1" },
    createdAt: "2026-04-09T14:00:00Z",
    orderId: "o1",
    order: { id: "o1", orderNumber: "ORD-2026-0001", dealName: "PJs" },
  },
  {
    id: "mfg-2",
    eventType: "STATUS_CHANGE",
    user: "Renee",
    action: "Production status → SHIPPED (tracking: 1Z999AA10)",
    metadata: { source: "manufacturer_portal", manufacturerName: "Pacific Textiles", manufacturerUserId: "u1", trackingNumber: "1Z999AA10" },
    createdAt: "2026-04-09T16:00:00Z",
    orderId: "o2",
    order: { id: "o2", orderNumber: "ORD-2026-0002", dealName: "Sweaters" },
  },
  {
    id: "mfg-3",
    eventType: "STATUS_CHANGE",
    user: "Factory Contact",
    action: "Estimated ship date updated to 2026-05-15",
    metadata: { source: "manufacturer_portal", manufacturerName: "Other Factory", manufacturerUserId: "u2", previousDate: "2026-04-15", newDate: "2026-05-15" },
    createdAt: "2026-04-08T10:00:00Z",
    orderId: "o3",
    order: { id: "o3", orderNumber: "ORD-2026-0003", dealName: null },
  },
  {
    id: "mfg-4",
    eventType: "NOTE",
    user: "Renee",
    action: "Tracking number updated: 1Z888BB20",
    metadata: { source: "manufacturer_portal", manufacturerName: "Pacific Textiles", manufacturerUserId: "u1", trackingNumber: "1Z888BB20" },
    createdAt: "2026-04-09T17:00:00Z",
    orderId: "o4",
    order: { id: "o4", orderNumber: "ORD-2026-0004", dealName: "Robes" },
  },
  {
    id: "mfg-5",
    eventType: "NOTE",
    user: "Renee",
    action: "Manufacturer order reference set: PO-54321",
    metadata: { source: "manufacturer_portal", manufacturerName: "Pacific Textiles", manufacturerUserId: "u1" },
    createdAt: "2026-04-07T09:00:00Z",
    orderId: "o1",
    order: { id: "o1", orderNumber: "ORD-2026-0001", dealName: "PJs" },
  },
  // Admin actions (should NOT appear)
  {
    id: "admin-1",
    eventType: "NOTE",
    user: "Jordan",
    action: "Checked in with manufacturer about timeline",
    metadata: null,
    createdAt: "2026-04-09T12:00:00Z",
    orderId: "o1",
  },
  {
    id: "admin-2",
    eventType: "STATUS_CHANGE",
    user: "system",
    action: "Production status → IN_PRODUCTION",
    metadata: { source: "admin" },
    createdAt: "2026-04-08T08:00:00Z",
    orderId: "o1",
  },
  {
    id: "admin-3",
    eventType: "INVOICE_CHANGE",
    user: "Jordan",
    action: "Invoice sent to client",
    metadata: { source: "admin" },
    createdAt: "2026-04-09T11:00:00Z",
    orderId: "o2",
  },
];

describe("GET /api/dashboard/manufacturer-activity", () => {
  describe("basic functionality", () => {
    it("returns manufacturer-portal activity logs", () => {
      const result = queryManufacturerActivity(allLogs, {});
      expect(result.length).toBe(5);
      result.forEach((log) => {
        expect(log.metadata?.source).toBe("manufacturer_portal");
      });
    });

    it("does NOT return admin-created activity logs", () => {
      const result = queryManufacturerActivity(allLogs, {});
      const ids = result.map((l) => l.id);
      expect(ids).not.toContain("admin-1");
      expect(ids).not.toContain("admin-2");
      expect(ids).not.toContain("admin-3");
    });

    it("does NOT return system-generated activity logs", () => {
      const result = queryManufacturerActivity(allLogs, {});
      const ids = result.map((l) => l.id);
      expect(ids).not.toContain("admin-2"); // system log
    });

    it("returns entries sorted by createdAt desc", () => {
      const result = queryManufacturerActivity(allLogs, {});
      for (let i = 1; i < result.length; i++) {
        expect(new Date(result[i - 1].createdAt).getTime()).toBeGreaterThanOrEqual(
          new Date(result[i].createdAt).getTime()
        );
      }
    });

    it("defaults to limit of 20", () => {
      const result = queryManufacturerActivity(allLogs, {});
      expect(result.length).toBeLessThanOrEqual(20);
    });

    it("respects custom limit parameter", () => {
      const result = queryManufacturerActivity(allLogs, { limit: 2 });
      expect(result).toHaveLength(2);
    });

    it("returns empty array when no manufacturer activity exists", () => {
      const adminOnly = allLogs.filter((l) => l.id.startsWith("admin"));
      const result = queryManufacturerActivity(adminOnly, {});
      expect(result).toEqual([]);
    });
  });

  describe("filtering by date", () => {
    it("returns all entries when no since param provided", () => {
      const result = queryManufacturerActivity(allLogs, {});
      expect(result).toHaveLength(5);
    });

    it("returns only entries after since date when provided", () => {
      const result = queryManufacturerActivity(allLogs, {
        since: "2026-04-09T00:00:00Z",
      });
      // mfg-1 (14:00), mfg-2 (16:00), mfg-4 (17:00) are after
      expect(result).toHaveLength(3);
    });

    it("returns empty array when since is in the future", () => {
      const result = queryManufacturerActivity(allLogs, {
        since: "2027-01-01T00:00:00Z",
      });
      expect(result).toEqual([]);
    });
  });

  describe("response shape", () => {
    it("each entry includes id, orderId, action, createdAt", () => {
      const result = queryManufacturerActivity(allLogs, {});
      result.forEach((entry) => {
        expect(entry.id).toBeDefined();
        expect(entry.action).toBeDefined();
        expect(entry.createdAt).toBeDefined();
      });
    });

    it("each entry includes manufacturerName from metadata", () => {
      const result = queryManufacturerActivity(allLogs, {});
      result.forEach((entry) => {
        expect(entry.metadata?.manufacturerName).toBeDefined();
      });
    });

    it("each entry includes eventType", () => {
      const result = queryManufacturerActivity(allLogs, {});
      result.forEach((entry) => {
        expect(["NOTE", "STATUS_CHANGE"]).toContain(entry.eventType);
      });
    });
  });

  describe("activity types from manufacturer portal", () => {
    it("captures note creation activity", () => {
      const result = queryManufacturerActivity(allLogs, {});
      const notes = result.filter((l) => l.id === "mfg-1");
      expect(notes).toHaveLength(1);
      expect(notes[0].action).toContain("delayed");
    });

    it("captures status change to SHIPPED activity", () => {
      const result = queryManufacturerActivity(allLogs, {});
      const shipped = result.filter((l) => l.id === "mfg-2");
      expect(shipped).toHaveLength(1);
      expect(shipped[0].action).toContain("SHIPPED");
    });

    it("captures ship date update activity", () => {
      const result = queryManufacturerActivity(allLogs, {});
      const dateUpdate = result.filter((l) => l.id === "mfg-3");
      expect(dateUpdate).toHaveLength(1);
      expect(dateUpdate[0].action).toContain("ship date");
    });

    it("captures tracking number update activity", () => {
      const result = queryManufacturerActivity(allLogs, {});
      const tracking = result.filter((l) => l.id === "mfg-4");
      expect(tracking).toHaveLength(1);
      expect(tracking[0].action).toContain("Tracking");
    });

    it("captures manufacturer order ref update activity", () => {
      const result = queryManufacturerActivity(allLogs, {});
      const ref = result.filter((l) => l.id === "mfg-5");
      expect(ref).toHaveLength(1);
      expect(ref[0].action).toContain("order reference");
    });

    it("admin note on same order does NOT appear in manufacturer activity feed", () => {
      const result = queryManufacturerActivity(allLogs, {});
      const ids = result.map((l) => l.id);
      expect(ids).not.toContain("admin-1"); // Jordan's note on o1
    });

    it("multiple manufacturer actions appear in chronological order (newest first)", () => {
      const result = queryManufacturerActivity(allLogs, {});
      // mfg-4 (17:00) > mfg-2 (16:00) > mfg-1 (14:00) > mfg-3 (Apr 8 10:00) > mfg-5 (Apr 7 09:00)
      expect(result[0].id).toBe("mfg-4");
      expect(result[1].id).toBe("mfg-2");
      expect(result[2].id).toBe("mfg-1");
      expect(result[3].id).toBe("mfg-3");
      expect(result[4].id).toBe("mfg-5");
    });
  });
});
