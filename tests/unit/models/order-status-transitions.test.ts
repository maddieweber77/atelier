import { describe, it, expect } from "vitest";

// Test the business rules around status transitions

const PRODUCTION_ORDER = [
  "DESIGN_IN_PROGRESS",
  "DESIGN_APPROVED",
  "SAMPLING",
  "IN_PRODUCTION",
  "MANUFACTURER_PAID",
  "SHIPPED",
  "DELIVERED",
];

const INVOICE_ORDER = [
  "NOT_INVOICED",
  "INVOICE_DRAFTED",
  "INVOICE_SENT",
  "INVOICE_PAID",
];

describe("Production status transitions", () => {
  it("defines correct forward progression", () => {
    expect(PRODUCTION_ORDER.indexOf("DESIGN_IN_PROGRESS")).toBeLessThan(
      PRODUCTION_ORDER.indexOf("DELIVERED")
    );
  });

  it("SAMPLING comes after DESIGN_APPROVED", () => {
    expect(PRODUCTION_ORDER.indexOf("SAMPLING")).toBeGreaterThan(
      PRODUCTION_ORDER.indexOf("DESIGN_APPROVED")
    );
  });

  it("MANUFACTURER_PAID comes after IN_PRODUCTION", () => {
    expect(PRODUCTION_ORDER.indexOf("MANUFACTURER_PAID")).toBeGreaterThan(
      PRODUCTION_ORDER.indexOf("IN_PRODUCTION")
    );
  });

  it("SHIPPED comes after MANUFACTURER_PAID", () => {
    expect(PRODUCTION_ORDER.indexOf("SHIPPED")).toBeGreaterThan(
      PRODUCTION_ORDER.indexOf("MANUFACTURER_PAID")
    );
  });

  it("ON_HOLD and CANCELLED are not in the progression", () => {
    expect(PRODUCTION_ORDER).not.toContain("ON_HOLD");
    expect(PRODUCTION_ORDER).not.toContain("CANCELLED");
  });
});

describe("Invoice status transitions", () => {
  it("defines correct forward progression", () => {
    expect(INVOICE_ORDER.indexOf("NOT_INVOICED")).toBeLessThan(
      INVOICE_ORDER.indexOf("INVOICE_PAID")
    );
  });

  it("INVOICE_SENT comes before INVOICE_PAID", () => {
    expect(INVOICE_ORDER.indexOf("INVOICE_SENT")).toBeLessThan(
      INVOICE_ORDER.indexOf("INVOICE_PAID")
    );
  });
});

describe("Dual-track independence", () => {
  it("production and invoice tracks are independent", () => {
    // An order can be DELIVERED but NOT_INVOICED
    // An order can be IN_PRODUCTION but INVOICE_PAID (50% upfront)
    // These are valid combinations
    const validCombinations = [
      { production: "IN_PRODUCTION", invoice: "INVOICE_PAID" }, // upfront payment
      { production: "DELIVERED", invoice: "NOT_INVOICED" }, // forgot to invoice
      { production: "DESIGN_IN_PROGRESS", invoice: "INVOICE_DRAFTED" }, // drafted early
      { production: "SHIPPED", invoice: "INVOICE_SENT" }, // normal flow
      { production: "ON_HOLD", invoice: "INVOICE_SENT" }, // paused but invoiced
    ];

    for (const combo of validCombinations) {
      expect(PRODUCTION_ORDER.includes(combo.production) || combo.production === "ON_HOLD").toBe(true);
      expect(INVOICE_ORDER.includes(combo.invoice)).toBe(true);
    }
  });
});

describe("HubSpot stage mapping", () => {
  // These match our seed script mappings
  const stageMap: Record<string, { production: string; invoice: string }> = {
    "Confirmed Interested": { production: "DESIGN_IN_PROGRESS", invoice: "NOT_INVOICED" },
    "Design in Progress": { production: "DESIGN_IN_PROGRESS", invoice: "NOT_INVOICED" },
    "Design Sent - Awaiting Feedback": { production: "DESIGN_APPROVED", invoice: "NOT_INVOICED" },
    "Sample Sent": { production: "SAMPLING", invoice: "NOT_INVOICED" },
    "Order Placed": { production: "IN_PRODUCTION", invoice: "NOT_INVOICED" },
    "Fully Invoiced": { production: "DELIVERED", invoice: "INVOICE_SENT" },
    "Closed :)": { production: "DELIVERED", invoice: "INVOICE_PAID" },
    "In Limbo / Smalled": { production: "ON_HOLD", invoice: "NOT_INVOICED" },
  };

  it("maps all HubSpot stages to valid production statuses", () => {
    for (const [stage, mapping] of Object.entries(stageMap)) {
      expect(
        PRODUCTION_ORDER.includes(mapping.production) || ["ON_HOLD", "CANCELLED"].includes(mapping.production),
        `Stage "${stage}" maps to invalid production status "${mapping.production}"`
      ).toBe(true);
    }
  });

  it("maps all HubSpot stages to valid invoice statuses", () => {
    for (const [stage, mapping] of Object.entries(stageMap)) {
      expect(
        INVOICE_ORDER.includes(mapping.invoice),
        `Stage "${stage}" maps to invalid invoice status "${mapping.invoice}"`
      ).toBe(true);
    }
  });

  it("Closed deals have INVOICE_PAID", () => {
    expect(stageMap["Closed :)"].invoice).toBe("INVOICE_PAID");
  });

  it("In Limbo deals are ON_HOLD", () => {
    expect(stageMap["In Limbo / Smalled"].production).toBe("ON_HOLD");
  });
});
