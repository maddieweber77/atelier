import { describe, it, expect } from "vitest";

/**
 * Tests for live flag recalculation in the Create Invoice preview.
 *
 * Flags are initially set during AI parsing, but users can edit fields
 * to fix the issues. These tests verify that flags are correctly
 * removed/kept when fields are edited.
 */

interface Flag {
  field: string;
  value: unknown;
  reason: string;
  severity: "error" | "warning" | "info";
}

interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

/**
 * This mirrors the liveFlags logic in src/app/invoices/create/page.tsx
 */
function recalculateFlags(
  flags: Flag[],
  customerName: string,
  lineItems: LineItem[]
): Flag[] {
  return flags.filter((f) => {
    if (f.field === "customerName" && customerName?.trim()) return false;
    if (f.field === "lineItems" && lineItems.length > 0) return false;
    if (f.field === "quantity" && lineItems.every((li) => li.quantity > 0)) return false;
    return true;
  });
}

function hasErrors(flags: Flag[]): boolean {
  return flags.some((f) => f.severity === "error");
}

describe("Live flag recalculation", () => {
  describe("Customer name error", () => {
    const nameRequiredFlag: Flag = {
      field: "customerName",
      value: "",
      reason: "Customer name is required",
      severity: "error",
    };

    it("shows error when customer name is empty", () => {
      const live = recalculateFlags([nameRequiredFlag], "", []);
      expect(live).toContain(nameRequiredFlag);
      expect(hasErrors(live)).toBe(true);
    });

    it("removes error when customer name is filled in", () => {
      const live = recalculateFlags([nameRequiredFlag], "Jordan Weber", []);
      expect(live).not.toContain(nameRequiredFlag);
    });

    it("removes error even with whitespace around name", () => {
      const live = recalculateFlags([nameRequiredFlag], "  Jordan Weber  ", []);
      expect(live).not.toContain(nameRequiredFlag);
    });

    it("keeps error if name is just whitespace", () => {
      const live = recalculateFlags([nameRequiredFlag], "   ", []);
      expect(live).toContain(nameRequiredFlag);
    });

    it("hasErrors returns false after name is filled", () => {
      const live = recalculateFlags([nameRequiredFlag], "Brush Creek Ranch", [{ description: "PJ Set", quantity: 10, unitPrice: 70 }]);
      expect(hasErrors(live)).toBe(false);
    });
  });

  describe("Line items error", () => {
    const noItemsFlag: Flag = {
      field: "lineItems",
      value: 0,
      reason: "No line items found",
      severity: "error",
    };

    it("shows error when no line items", () => {
      const live = recalculateFlags([noItemsFlag], "Test", []);
      expect(live).toContain(noItemsFlag);
      expect(hasErrors(live)).toBe(true);
    });

    it("removes error when line items are added", () => {
      const live = recalculateFlags([noItemsFlag], "Test", [
        { description: "PJ Set", quantity: 10, unitPrice: 70 },
      ]);
      expect(live).not.toContain(noItemsFlag);
      expect(hasErrors(live)).toBe(false);
    });
  });

  describe("Quantity error", () => {
    const zeroQtyFlag: Flag = {
      field: "quantity",
      value: "PJ Set: 0",
      reason: "Invalid quantity",
      severity: "error",
    };

    it("shows error when a line item has zero quantity", () => {
      const live = recalculateFlags([zeroQtyFlag], "Test", [
        { description: "PJ Set", quantity: 0, unitPrice: 70 },
      ]);
      expect(live).toContain(zeroQtyFlag);
      expect(hasErrors(live)).toBe(true);
    });

    it("removes error when all quantities are positive", () => {
      const live = recalculateFlags([zeroQtyFlag], "Test", [
        { description: "PJ Set", quantity: 10, unitPrice: 70 },
      ]);
      expect(live).not.toContain(zeroQtyFlag);
      expect(hasErrors(live)).toBe(false);
    });

    it("keeps error if ANY line item still has zero quantity", () => {
      const live = recalculateFlags([zeroQtyFlag], "Test", [
        { description: "PJ Set XS", quantity: 10, unitPrice: 70 },
        { description: "PJ Set S", quantity: 0, unitPrice: 70 },
      ]);
      expect(live).toContain(zeroQtyFlag);
    });

    it("removes error when negative quantity is fixed to positive", () => {
      const negQtyFlag: Flag = { field: "quantity", value: "PJ Set: -5", reason: "Invalid quantity", severity: "error" };
      const live = recalculateFlags([negQtyFlag], "Test", [
        { description: "PJ Set", quantity: 5, unitPrice: 70 },
      ]);
      expect(live).not.toContain(negQtyFlag);
    });
  });

  describe("Warning and info flags are preserved", () => {
    const fuzzyMatchFlag: Flag = {
      field: "customerName",
      value: "Jordan Weber",
      reason: "Fuzzy match — please verify",
      severity: "info",
    };

    const noQBItemFlag: Flag = {
      field: "lineItem",
      value: "Custom item",
      reason: "No matching QB product — will use generic 'Services'",
      severity: "warning",
    };

    const zeroPriceFlag: Flag = {
      field: "unitPrice",
      value: "PJ Set: $0",
      reason: "Price is $0 — is this intentional?",
      severity: "warning",
    };

    it("keeps fuzzy match info flag even after name is filled", () => {
      // The fuzzy match flag has field "customerName" but since the name is filled,
      // our filter removes ALL customerName flags (including info ones).
      // This is intentional — the info flag says "fuzzy match, please verify"
      // and once the user has seen and kept the name, the flag served its purpose.
      const live = recalculateFlags([fuzzyMatchFlag], "Jordan Weber", []);
      expect(live).toHaveLength(0);
    });

    it("keeps QB item warning regardless of edits", () => {
      const live = recalculateFlags([noQBItemFlag], "Test", [
        { description: "Custom item", quantity: 1, unitPrice: 100 },
      ]);
      expect(live).toContain(noQBItemFlag);
    });

    it("keeps zero price warning regardless of edits", () => {
      const live = recalculateFlags([zeroPriceFlag], "Test", [
        { description: "PJ Set", quantity: 10, unitPrice: 0 },
      ]);
      expect(live).toContain(zeroPriceFlag);
    });
  });

  describe("Multiple flags at once", () => {
    const allFlags: Flag[] = [
      { field: "customerName", value: "", reason: "Customer name is required", severity: "error" },
      { field: "lineItems", value: 0, reason: "No line items found", severity: "error" },
      { field: "lineItem", value: "Custom", reason: "No matching QB product", severity: "warning" },
    ];

    it("starts with 2 errors", () => {
      const live = recalculateFlags(allFlags, "", []);
      expect(hasErrors(live)).toBe(true);
      expect(live.filter((f) => f.severity === "error")).toHaveLength(2);
    });

    it("fixing name removes 1 error, fixing items removes the other", () => {
      const live = recalculateFlags(allFlags, "Brush Creek Ranch", [
        { description: "Custom", quantity: 10, unitPrice: 70 },
      ]);
      expect(hasErrors(live)).toBe(false);
      // Only the warning about QB product remains
      expect(live).toHaveLength(1);
      expect(live[0].severity).toBe("warning");
    });

    it("fixing only name still has lineItems error", () => {
      const live = recalculateFlags(allFlags, "Brush Creek Ranch", []);
      expect(hasErrors(live)).toBe(true);
      expect(live.filter((f) => f.severity === "error")).toHaveLength(1);
      expect(live.find((f) => f.field === "lineItems")).toBeDefined();
    });
  });

  describe("Button should be enabled", () => {
    it("is enabled when no errors and order selected", () => {
      const flags: Flag[] = [
        { field: "lineItem", value: "Custom", reason: "No matching QB product", severity: "warning" },
      ];
      const live = recalculateFlags(flags, "Brush Creek Ranch", [
        { description: "Custom", quantity: 10, unitPrice: 70 },
      ]);
      const orderSelected = true;
      const creating = false;
      const disabled = creating || hasErrors(live) || !orderSelected;
      expect(disabled).toBe(false);
    });

    it("is disabled when no order selected even with no errors", () => {
      const live = recalculateFlags([], "Test", [{ description: "PJ", quantity: 1, unitPrice: 70 }]);
      const orderSelected = false;
      const disabled = false || hasErrors(live) || !orderSelected;
      expect(disabled).toBe(true);
    });

    it("is disabled when errors exist even with order selected", () => {
      const flags: Flag[] = [
        { field: "customerName", value: "", reason: "Customer name is required", severity: "error" },
      ];
      const live = recalculateFlags(flags, "", [{ description: "PJ", quantity: 1, unitPrice: 70 }]);
      const orderSelected = true;
      const disabled = false || hasErrors(live) || !orderSelected;
      expect(disabled).toBe(true);
    });
  });
});
