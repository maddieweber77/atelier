import { describe, it, expect } from "vitest";

/**
 * Unit tests for manufacturer amount paid logic.
 * Tests the update flow and payment status derivation on the admin side.
 */

interface OrderFinancials {
  manufacturerCostTotal: number;
  manufacturerAmountPaid: number;
  manufacturerPaid: boolean;
}

/**
 * Simulates the admin PUT /api/orders/[id] logic for manufacturerAmountPaid.
 */
function simulateAmountPaidUpdate(
  existingFinancials: OrderFinancials | null,
  newAmountPaid: unknown
): { success: boolean; error?: string; updatedValue?: number } {
  if (newAmountPaid === undefined) {
    return { success: false, error: "No value provided" };
  }

  const amountValue = Number(newAmountPaid) || 0;

  if (existingFinancials) {
    return { success: true, updatedValue: amountValue };
  } else {
    // Creates new financials record
    return { success: true, updatedValue: amountValue };
  }
}

/**
 * Derives the display state for the "Mfr Paid" card on the admin order detail.
 */
function deriveAdminPaymentDisplay(financials: OrderFinancials): {
  amountPaid: number;
  amountOwed: number;
  isPaidInFull: boolean;
} {
  const amountPaid = financials.manufacturerAmountPaid || 0;
  const owed = financials.manufacturerCostTotal - amountPaid;
  const isPaidInFull =
    amountPaid >= financials.manufacturerCostTotal &&
    financials.manufacturerCostTotal > 0;

  return {
    amountPaid,
    amountOwed: isPaidInFull ? 0 : owed,
    isPaidInFull,
  };
}

describe("simulateAmountPaidUpdate", () => {
  const existingFinancials: OrderFinancials = {
    manufacturerCostTotal: 1400,
    manufacturerAmountPaid: 0,
    manufacturerPaid: false,
  };

  it("updates amount paid with a valid number", () => {
    const result = simulateAmountPaidUpdate(existingFinancials, 700);
    expect(result.success).toBe(true);
    expect(result.updatedValue).toBe(700);
  });

  it("updates amount paid with a string number", () => {
    const result = simulateAmountPaidUpdate(existingFinancials, "1400");
    expect(result.success).toBe(true);
    expect(result.updatedValue).toBe(1400);
  });

  it("treats non-numeric value as 0", () => {
    const result = simulateAmountPaidUpdate(existingFinancials, "abc");
    expect(result.success).toBe(true);
    expect(result.updatedValue).toBe(0);
  });

  it("treats null as 0", () => {
    const result = simulateAmountPaidUpdate(existingFinancials, null);
    expect(result.success).toBe(true);
    expect(result.updatedValue).toBe(0);
  });

  it("handles 0 explicitly", () => {
    const result = simulateAmountPaidUpdate(existingFinancials, 0);
    expect(result.success).toBe(true);
    expect(result.updatedValue).toBe(0);
  });

  it("handles decimal values", () => {
    const result = simulateAmountPaidUpdate(existingFinancials, 699.5);
    expect(result.success).toBe(true);
    expect(result.updatedValue).toBe(699.5);
  });

  it("creates financials if none exist", () => {
    const result = simulateAmountPaidUpdate(null, 500);
    expect(result.success).toBe(true);
    expect(result.updatedValue).toBe(500);
  });

  it("fails when value is undefined (no field provided)", () => {
    const result = simulateAmountPaidUpdate(existingFinancials, undefined);
    expect(result.success).toBe(false);
  });
});

describe("deriveAdminPaymentDisplay", () => {
  it("shows paid in full when amount equals cost", () => {
    const result = deriveAdminPaymentDisplay({
      manufacturerCostTotal: 1400,
      manufacturerAmountPaid: 1400,
      manufacturerPaid: false,
    });
    expect(result.isPaidInFull).toBe(true);
    expect(result.amountOwed).toBe(0);
  });

  it("shows paid in full when amount exceeds cost", () => {
    const result = deriveAdminPaymentDisplay({
      manufacturerCostTotal: 1400,
      manufacturerAmountPaid: 1500,
      manufacturerPaid: false,
    });
    expect(result.isPaidInFull).toBe(true);
    expect(result.amountOwed).toBe(0);
  });

  it("shows amount owed for partial payment", () => {
    const result = deriveAdminPaymentDisplay({
      manufacturerCostTotal: 1400,
      manufacturerAmountPaid: 700,
      manufacturerPaid: false,
    });
    expect(result.isPaidInFull).toBe(false);
    expect(result.amountOwed).toBe(700);
  });

  it("shows full amount owed when nothing paid", () => {
    const result = deriveAdminPaymentDisplay({
      manufacturerCostTotal: 1400,
      manufacturerAmountPaid: 0,
      manufacturerPaid: false,
    });
    expect(result.isPaidInFull).toBe(false);
    expect(result.amountOwed).toBe(1400);
  });

  it("handles zero cost gracefully — not paid in full", () => {
    const result = deriveAdminPaymentDisplay({
      manufacturerCostTotal: 0,
      manufacturerAmountPaid: 0,
      manufacturerPaid: false,
    });
    expect(result.isPaidInFull).toBe(false);
    expect(result.amountOwed).toBe(0);
  });

  it("handles floating point correctly: 1400.00 - 700.00 = 700.00", () => {
    const result = deriveAdminPaymentDisplay({
      manufacturerCostTotal: 1400.0,
      manufacturerAmountPaid: 700.0,
      manufacturerPaid: false,
    });
    expect(result.amountOwed).toBe(700.0);
  });
});
