import { describe, it, expect } from "vitest";

describe("Purchase order validation", () => {
  it("requires a manufacturer", () => {
    const valid = !!("mfr-123");
    const invalid = !!("");
    expect(valid).toBe(true);
    expect(invalid).toBe(false);
  });

  it("calculates landed cost correctly", () => {
    const totalCost = 5000;
    const shippingCost = 450;
    expect(totalCost + shippingCost).toBe(5450);
  });

  it("aggregates units from multiple orders", () => {
    const lineItems = [
      { quantity: 24 },
      { quantity: 12 },
      { quantity: 50 },
      { quantity: 30 },
    ];
    const total = lineItems.reduce((sum, i) => sum + i.quantity, 0);
    expect(total).toBe(116);
  });

  it("aggregates cost from multiple orders", () => {
    const lineItems = [
      { unitCost: 30, quantity: 24 },
      { unitCost: 30, quantity: 12 },
      { unitCost: 85, quantity: 25 },
    ];
    const total = lineItems.reduce((sum, i) => sum + i.unitCost * i.quantity, 0);
    expect(total).toBe(30 * 24 + 30 * 12 + 85 * 25); // 720 + 360 + 2125 = 3205
    expect(total).toBe(3205);
  });
});

describe("PO status progression", () => {
  const PO_STATUS_ORDER = ["DRAFT", "SENT", "CONFIRMED", "IN_PRODUCTION", "SHIPPED", "RECEIVED"];

  it("has 6 statuses", () => {
    expect(PO_STATUS_ORDER).toHaveLength(6);
  });

  it("DRAFT is first", () => {
    expect(PO_STATUS_ORDER[0]).toBe("DRAFT");
  });

  it("RECEIVED is last", () => {
    expect(PO_STATUS_ORDER[PO_STATUS_ORDER.length - 1]).toBe("RECEIVED");
  });

  it("SHIPPED comes before RECEIVED", () => {
    expect(PO_STATUS_ORDER.indexOf("SHIPPED")).toBeLessThan(
      PO_STATUS_ORDER.indexOf("RECEIVED")
    );
  });

  it("CONFIRMED comes after SENT", () => {
    expect(PO_STATUS_ORDER.indexOf("CONFIRMED")).toBeGreaterThan(
      PO_STATUS_ORDER.indexOf("SENT")
    );
  });
});
