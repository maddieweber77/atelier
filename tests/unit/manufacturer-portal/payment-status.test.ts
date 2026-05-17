import { describe, it, expect } from "vitest";

/**
 * Tests for payment status derivation logic.
 * This pure function determines what badge to show manufacturers.
 */

type PaymentStatus = "PAID_IN_FULL" | "PARTIALLY_PAID" | "UNPAID";

interface PaymentInfo {
  manufacturerCostTotal: number;
  manufacturerPaid: boolean;
  manufacturerAmountPaid: number;
}

function derivePaymentStatus(
  financials: PaymentInfo | null
): { status: PaymentStatus; amountOwed: number } {
  if (!financials) {
    return { status: "UNPAID", amountOwed: 0 };
  }

  const { manufacturerCostTotal, manufacturerPaid, manufacturerAmountPaid } =
    financials;

  if (manufacturerPaid || manufacturerAmountPaid >= manufacturerCostTotal) {
    return { status: "PAID_IN_FULL", amountOwed: 0 };
  }

  if (manufacturerAmountPaid > 0) {
    return {
      status: "PARTIALLY_PAID",
      amountOwed: manufacturerCostTotal - manufacturerAmountPaid,
    };
  }

  return { status: "UNPAID", amountOwed: manufacturerCostTotal };
}

describe("derivePaymentStatus", () => {
  it("returns PAID_IN_FULL when manufacturerPaid is true", () => {
    const result = derivePaymentStatus({
      manufacturerCostTotal: 1400,
      manufacturerPaid: true,
      manufacturerAmountPaid: 1400,
    });
    expect(result.status).toBe("PAID_IN_FULL");
    expect(result.amountOwed).toBe(0);
  });

  it("returns PAID_IN_FULL when amountPaid >= costTotal", () => {
    const result = derivePaymentStatus({
      manufacturerCostTotal: 1400,
      manufacturerPaid: false,
      manufacturerAmountPaid: 1400,
    });
    expect(result.status).toBe("PAID_IN_FULL");
    expect(result.amountOwed).toBe(0);
  });

  it("returns PAID_IN_FULL when amountPaid exceeds costTotal (overpayment)", () => {
    const result = derivePaymentStatus({
      manufacturerCostTotal: 1400,
      manufacturerPaid: false,
      manufacturerAmountPaid: 1500,
    });
    expect(result.status).toBe("PAID_IN_FULL");
    expect(result.amountOwed).toBe(0);
  });

  it("returns PARTIALLY_PAID when amountPaid > 0 and < costTotal", () => {
    const result = derivePaymentStatus({
      manufacturerCostTotal: 1400,
      manufacturerPaid: false,
      manufacturerAmountPaid: 700,
    });
    expect(result.status).toBe("PARTIALLY_PAID");
    expect(result.amountOwed).toBe(700);
  });

  it("returns UNPAID when amountPaid is 0 and manufacturerPaid is false", () => {
    const result = derivePaymentStatus({
      manufacturerCostTotal: 1400,
      manufacturerPaid: false,
      manufacturerAmountPaid: 0,
    });
    expect(result.status).toBe("UNPAID");
    expect(result.amountOwed).toBe(1400);
  });

  it("returns UNPAID when financials is null", () => {
    const result = derivePaymentStatus(null);
    expect(result.status).toBe("UNPAID");
    expect(result.amountOwed).toBe(0);
  });

  it("handles costTotal of 0 gracefully", () => {
    const result = derivePaymentStatus({
      manufacturerCostTotal: 0,
      manufacturerPaid: false,
      manufacturerAmountPaid: 0,
    });
    // 0 >= 0 is true, so this is "paid in full"
    expect(result.status).toBe("PAID_IN_FULL");
    expect(result.amountOwed).toBe(0);
  });

  it("returns correct amountOwed for partial payment", () => {
    const result = derivePaymentStatus({
      manufacturerCostTotal: 2000,
      manufacturerPaid: false,
      manufacturerAmountPaid: 1250,
    });
    expect(result.amountOwed).toBe(750);
  });

  it("handles floating point edge case: 1400.00 - 700.00 = 700.00", () => {
    const result = derivePaymentStatus({
      manufacturerCostTotal: 1400.0,
      manufacturerPaid: false,
      manufacturerAmountPaid: 700.0,
    });
    expect(result.amountOwed).toBe(700.0);
  });

  it("returns PAID_IN_FULL when manufacturerPaid is true even with 0 amountPaid", () => {
    // Edge case: someone marked it paid but didn't update the amount
    const result = derivePaymentStatus({
      manufacturerCostTotal: 1400,
      manufacturerPaid: true,
      manufacturerAmountPaid: 0,
    });
    expect(result.status).toBe("PAID_IN_FULL");
    expect(result.amountOwed).toBe(0);
  });
});
