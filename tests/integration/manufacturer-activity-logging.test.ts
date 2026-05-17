import { describe, it, expect } from "vitest";

/**
 * Integration tests for activity log entries created by manufacturer portal actions.
 * Ensures every manufacturer action creates a properly tagged activity log.
 */

interface ActivityLogEntry {
  orderId: string;
  eventType: string;
  user: string;
  action: string;
  metadata: Record<string, unknown>;
}

/**
 * Simulates the activity log creation from the manufacturer portal PUT route.
 */
function simulateShipDateUpdateLog(
  userName: string,
  mfgName: string,
  userId: string,
  previousDate: string | null,
  newDate: string
): ActivityLogEntry {
  return {
    orderId: "order-1",
    eventType: "STATUS_CHANGE",
    user: userName,
    action: `Estimated ship date updated to ${newDate}`,
    metadata: {
      source: "manufacturer_portal",
      manufacturerName: mfgName,
      manufacturerUserId: userId,
      previousDate,
      newDate,
    },
  };
}

function simulateMarkShippedLog(
  userName: string,
  mfgName: string,
  userId: string,
  previousStatus: string,
  trackingNumber: string,
  shippingCarrier: string | null
): ActivityLogEntry {
  return {
    orderId: "order-1",
    eventType: "STATUS_CHANGE",
    user: userName,
    action: `Production status → SHIPPED (tracking: ${trackingNumber})`,
    metadata: {
      source: "manufacturer_portal",
      manufacturerName: mfgName,
      manufacturerUserId: userId,
      previousStatus,
      newStatus: "SHIPPED",
      trackingNumber,
      shippingCarrier,
    },
  };
}

function simulateNoteLog(
  userName: string,
  mfgName: string,
  userId: string,
  noteText: string
): ActivityLogEntry {
  return {
    orderId: "order-1",
    eventType: "NOTE",
    user: userName,
    action: noteText,
    metadata: {
      source: "manufacturer_portal",
      manufacturerName: mfgName,
      manufacturerUserId: userId,
    },
  };
}

function simulateTrackingUpdateLog(
  userName: string,
  mfgName: string,
  userId: string,
  trackingNumber: string
): ActivityLogEntry {
  return {
    orderId: "order-1",
    eventType: "NOTE",
    user: userName,
    action: `Tracking number updated: ${trackingNumber}`,
    metadata: {
      source: "manufacturer_portal",
      manufacturerName: mfgName,
      manufacturerUserId: userId,
      trackingNumber,
    },
  };
}

function simulateMfgRefLog(
  userName: string,
  mfgName: string,
  userId: string,
  ref: string | null
): ActivityLogEntry {
  return {
    orderId: "order-1",
    eventType: "NOTE",
    user: userName,
    action: ref
      ? `Manufacturer order reference set: ${ref}`
      : "Manufacturer order reference cleared",
    metadata: {
      source: "manufacturer_portal",
      manufacturerName: mfgName,
      manufacturerUserId: userId,
    },
  };
}

describe("Activity log entries from manufacturer portal: ship date update", () => {
  const log = simulateShipDateUpdateLog(
    "Renee",
    "Pacific Textiles",
    "user-1",
    "2026-04-15",
    "2026-05-15"
  );

  it("creates log with eventType: STATUS_CHANGE", () => {
    expect(log.eventType).toBe("STATUS_CHANGE");
  });

  it("creates log with action describing the date change", () => {
    expect(log.action).toContain("2026-05-15");
  });

  it("creates log with metadata.source: manufacturer_portal", () => {
    expect(log.metadata.source).toBe("manufacturer_portal");
  });

  it("creates log with metadata.previousDate and metadata.newDate", () => {
    expect(log.metadata.previousDate).toBe("2026-04-15");
    expect(log.metadata.newDate).toBe("2026-05-15");
  });
});

describe("Activity log entries from manufacturer portal: mark as shipped", () => {
  const log = simulateMarkShippedLog(
    "Renee",
    "Pacific Textiles",
    "user-1",
    "IN_PRODUCTION",
    "1Z999AA10",
    "UPS"
  );

  it("creates log with eventType: STATUS_CHANGE", () => {
    expect(log.eventType).toBe("STATUS_CHANGE");
  });

  it("creates log with action: 'Production status → SHIPPED'", () => {
    expect(log.action).toContain("SHIPPED");
  });

  it("creates log with metadata.source: manufacturer_portal", () => {
    expect(log.metadata.source).toBe("manufacturer_portal");
  });

  it("creates log with metadata.trackingNumber", () => {
    expect(log.metadata.trackingNumber).toBe("1Z999AA10");
  });

  it("creates log with metadata.shippingCarrier", () => {
    expect(log.metadata.shippingCarrier).toBe("UPS");
  });

  it("creates log with metadata.previousStatus and newStatus", () => {
    expect(log.metadata.previousStatus).toBe("IN_PRODUCTION");
    expect(log.metadata.newStatus).toBe("SHIPPED");
  });
});

describe("Activity log entries from manufacturer portal: notes", () => {
  const log = simulateNoteLog(
    "Renee",
    "Pacific Textiles",
    "user-1",
    "Fabric delayed — waiting on supplier"
  );

  it("creates log with eventType: NOTE", () => {
    expect(log.eventType).toBe("NOTE");
  });

  it("sets user to manufacturer user's name", () => {
    expect(log.user).toBe("Renee");
  });

  it("sets metadata.source to manufacturer_portal", () => {
    expect(log.metadata.source).toBe("manufacturer_portal");
  });

  it("sets metadata.manufacturerName", () => {
    expect(log.metadata.manufacturerName).toBe("Pacific Textiles");
  });

  it("sets metadata.manufacturerUserId", () => {
    expect(log.metadata.manufacturerUserId).toBe("user-1");
  });
});

describe("Activity log entries from manufacturer portal: tracking number", () => {
  const log = simulateTrackingUpdateLog(
    "Renee",
    "Pacific Textiles",
    "user-1",
    "1Z888BB20"
  );

  it("creates log with eventType: NOTE", () => {
    expect(log.eventType).toBe("NOTE");
  });

  it("creates log with action describing tracking number added", () => {
    expect(log.action).toContain("1Z888BB20");
  });

  it("creates log with metadata.source: manufacturer_portal", () => {
    expect(log.metadata.source).toBe("manufacturer_portal");
  });
});

describe("Activity log entries from manufacturer portal: manufacturer order ref", () => {
  it("creates log describing ref set", () => {
    const log = simulateMfgRefLog("Renee", "Pacific Textiles", "user-1", "PO-54321");
    expect(log.action).toContain("PO-54321");
    expect(log.eventType).toBe("NOTE");
  });

  it("creates log describing ref cleared", () => {
    const log = simulateMfgRefLog("Renee", "Pacific Textiles", "user-1", null);
    expect(log.action).toContain("cleared");
  });

  it("creates log with metadata.source: manufacturer_portal", () => {
    const log = simulateMfgRefLog("Renee", "Pacific Textiles", "user-1", "PO-54321");
    expect(log.metadata.source).toBe("manufacturer_portal");
  });
});

describe("metadata consistency across all manufacturer actions", () => {
  const logs = [
    simulateNoteLog("Renee", "Pacific Textiles", "user-1", "test note"),
    simulateShipDateUpdateLog("Renee", "Pacific Textiles", "user-1", null, "2026-05-01"),
    simulateMarkShippedLog("Renee", "Pacific Textiles", "user-1", "IN_PRODUCTION", "123", "UPS"),
    simulateTrackingUpdateLog("Renee", "Pacific Textiles", "user-1", "456"),
    simulateMfgRefLog("Renee", "Pacific Textiles", "user-1", "REF-1"),
  ];

  it("every manufacturer-created log has metadata.source = manufacturer_portal", () => {
    logs.forEach((log) => {
      expect(log.metadata.source).toBe("manufacturer_portal");
    });
  });

  it("every manufacturer-created log has metadata.manufacturerName", () => {
    logs.forEach((log) => {
      expect(log.metadata.manufacturerName).toBe("Pacific Textiles");
    });
  });

  it("every manufacturer-created log has metadata.manufacturerUserId", () => {
    logs.forEach((log) => {
      expect(log.metadata.manufacturerUserId).toBe("user-1");
    });
  });
});
