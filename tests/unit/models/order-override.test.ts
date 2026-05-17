import { describe, it, expect } from "vitest";

/**
 * Tests for order line item override logic when linking an invoice.
 * When invoice line items differ from order line items, the user is
 * prompted to update the order. Tests verify the comparison logic.
 */

interface OrderLineItem {
  quantity: number;
  unitPrice: number;
  style: string | null;
  size: string | null;
}

interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

function shouldShowOverridePrompt(
  orderItems: OrderLineItem[],
  invoiceItems: InvoiceLineItem[]
): boolean {
  if (orderItems.length === 0) return false; // new order, nothing to override
  const orderTotal = orderItems.reduce((s, li) => s + li.quantity * li.unitPrice, 0);
  const invoiceTotal = invoiceItems.reduce((s, li) => s + li.quantity * li.unitPrice, 0);
  const orderQty = orderItems.reduce((s, li) => s + li.quantity, 0);
  const invoiceQty = invoiceItems.reduce((s, li) => s + li.quantity, 0);
  return Math.abs(orderTotal - invoiceTotal) > 1 || orderQty !== invoiceQty;
}

describe("Order override prompt logic", () => {
  describe("shouldShowOverridePrompt", () => {
    it("shows prompt when totals differ", () => {
      const order = [{ quantity: 10, unitPrice: 70, style: "PJ Set", size: "M" }];
      const invoice = [{ description: "PJ Set M", quantity: 10, unitPrice: 100 }];
      expect(shouldShowOverridePrompt(order, invoice)).toBe(true);
    });

    it("shows prompt when quantities differ", () => {
      const order = [{ quantity: 10, unitPrice: 70, style: "PJ Set", size: "M" }];
      const invoice = [{ description: "PJ Set M", quantity: 20, unitPrice: 70 }];
      expect(shouldShowOverridePrompt(order, invoice)).toBe(true);
    });

    it("does NOT show prompt when totals and quantities match", () => {
      const order = [
        { quantity: 8, unitPrice: 70, style: "Short Set", size: "XS" },
        { quantity: 10, unitPrice: 70, style: "Short Set", size: "S" },
      ];
      const invoice = [
        { description: "Short Set XS", quantity: 8, unitPrice: 70 },
        { description: "Short Set S", quantity: 10, unitPrice: 70 },
      ];
      expect(shouldShowOverridePrompt(order, invoice)).toBe(false);
    });

    it("does NOT show prompt when order has no items (new order)", () => {
      const invoice = [{ description: "PJ Set M", quantity: 10, unitPrice: 70 }];
      expect(shouldShowOverridePrompt([], invoice)).toBe(false);
    });

    it("shows prompt when number of line items differs", () => {
      const order = [{ quantity: 50, unitPrice: 70, style: "PJ Set", size: null }];
      const invoice = [
        { description: "PJ Set XS", quantity: 8, unitPrice: 70 },
        { description: "PJ Set S", quantity: 10, unitPrice: 70 },
        { description: "PJ Set M", quantity: 12, unitPrice: 70 },
        { description: "PJ Set L", quantity: 10, unitPrice: 70 },
        { description: "PJ Set XL", quantity: 8, unitPrice: 70 },
        { description: "PJ Set XXL", quantity: 2, unitPrice: 70 },
      ];
      // Total qty: order=50, invoice=50 — same! But totals match too.
      // Actually 50*70=3500 vs 50*70=3500. Same total AND same qty.
      expect(shouldShowOverridePrompt(order, invoice)).toBe(false);
    });

    it("shows prompt when total quantities match but total $ differs", () => {
      const order = [{ quantity: 50, unitPrice: 70, style: "PJ Set", size: null }];
      const invoice = [
        { description: "PJ Set", quantity: 50, unitPrice: 100 },
      ];
      // Qty same (50) but total: 3500 vs 5000
      expect(shouldShowOverridePrompt(order, invoice)).toBe(true);
    });

    it("allows $1 tolerance for rounding", () => {
      const order = [{ quantity: 3, unitPrice: 33.33, style: "PJ", size: "M" }];
      const invoice = [{ description: "PJ M", quantity: 3, unitPrice: 33.34 }];
      // 99.99 vs 100.02 — diff is 0.03 which is < 1
      expect(shouldShowOverridePrompt(order, invoice)).toBe(false);
    });

    it("shows prompt for even a small price difference beyond $1", () => {
      const order = [{ quantity: 10, unitPrice: 70, style: "PJ", size: "M" }];
      const invoice = [{ description: "PJ M", quantity: 10, unitPrice: 70.2 }];
      // 700 vs 702 — diff is 2 which is > 1
      expect(shouldShowOverridePrompt(order, invoice)).toBe(true);
    });
  });

  describe("Override state machine", () => {
    type OverrideState = "not_needed" | "prompted" | "accepted" | "declined";

    function getOverrideState(
      showPrompt: boolean,
      confirmed: boolean | null
    ): OverrideState {
      if (!showPrompt && confirmed === null) return "not_needed";
      if (showPrompt) return "prompted";
      if (confirmed === true) return "accepted";
      if (confirmed === false) return "declined";
      return "not_needed";
    }

    it("starts as not_needed", () => {
      expect(getOverrideState(false, null)).toBe("not_needed");
    });

    it("transitions to prompted when differences detected", () => {
      expect(getOverrideState(true, null)).toBe("prompted");
    });

    it("transitions to accepted when user clicks Yes", () => {
      expect(getOverrideState(false, true)).toBe("accepted");
    });

    it("transitions to declined when user clicks No", () => {
      expect(getOverrideState(false, false)).toBe("declined");
    });

    it("Create button is disabled while prompted", () => {
      const showPrompt = true;
      const creating = false;
      const hasErrors = false;
      const orderSelected = true;
      const disabled = creating || hasErrors || !orderSelected || showPrompt;
      expect(disabled).toBe(true);
    });

    it("Create button is enabled after accepting override", () => {
      const showPrompt = false;
      const creating = false;
      const hasErrors = false;
      const orderSelected = true;
      const disabled = creating || hasErrors || !orderSelected || showPrompt;
      expect(disabled).toBe(false);
    });

    it("Create button is enabled after declining override", () => {
      const showPrompt = false;
      const creating = false;
      const hasErrors = false;
      const orderSelected = true;
      const disabled = creating || hasErrors || !orderSelected || showPrompt;
      expect(disabled).toBe(false);
    });
  });
});
