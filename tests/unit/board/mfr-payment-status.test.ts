import { describe, it, expect } from "vitest";
import {
  getMfrPaymentState,
  shouldShowMfrPayment,
  amountOwedToMfr,
  BOARD_COLUMNS,
} from "@/components/orders/board-utils";

describe("getMfrPaymentState", () => {
  it("returns UNPAID when cost > 0 and nothing has been paid", () => {
    expect(
      getMfrPaymentState({
        manufacturerCostTotal: 1400,
        manufacturerAmountPaid: 0,
        manufacturerPaid: false,
      })
    ).toBe("UNPAID");
  });

  it("returns PARTIAL when some (but not all) of the cost has been paid", () => {
    expect(
      getMfrPaymentState({
        manufacturerCostTotal: 1400,
        manufacturerAmountPaid: 700,
        manufacturerPaid: false,
      })
    ).toBe("PARTIAL");
  });

  it("returns PARTIAL when exactly one cent less than total has been paid", () => {
    expect(
      getMfrPaymentState({
        manufacturerCostTotal: 1000,
        manufacturerAmountPaid: 999.99,
        manufacturerPaid: false,
      })
    ).toBe("PARTIAL");
  });

  it("returns PAID_IN_FULL when amount exactly matches cost", () => {
    expect(
      getMfrPaymentState({
        manufacturerCostTotal: 1400,
        manufacturerAmountPaid: 1400,
        manufacturerPaid: false,
      })
    ).toBe("PAID_IN_FULL");
  });

  it("returns PAID_IN_FULL when overpaid (amount > cost)", () => {
    expect(
      getMfrPaymentState({
        manufacturerCostTotal: 1400,
        manufacturerAmountPaid: 1500,
        manufacturerPaid: false,
      })
    ).toBe("PAID_IN_FULL");
  });

  it("returns PAID_IN_FULL when manufacturerPaid flag is true regardless of amount", () => {
    expect(
      getMfrPaymentState({
        manufacturerCostTotal: 1400,
        manufacturerAmountPaid: 0,
        manufacturerPaid: true,
      })
    ).toBe("PAID_IN_FULL");
  });

  it("returns NO_COST when manufacturer cost is zero", () => {
    expect(
      getMfrPaymentState({
        manufacturerCostTotal: 0,
        manufacturerAmountPaid: 0,
        manufacturerPaid: false,
      })
    ).toBe("NO_COST");
  });

  it("returns NO_COST when cost is negative (corrupt data)", () => {
    expect(
      getMfrPaymentState({
        manufacturerCostTotal: -50,
        manufacturerAmountPaid: 0,
        manufacturerPaid: false,
      })
    ).toBe("NO_COST");
  });

  it("models the half-now-half-on-ship workflow: 50% → PARTIAL, then 100% → PAID_IN_FULL", () => {
    const cost = 2000;
    const afterDeposit = getMfrPaymentState({
      manufacturerCostTotal: cost,
      manufacturerAmountPaid: 1000,
      manufacturerPaid: false,
    });
    const afterFinal = getMfrPaymentState({
      manufacturerCostTotal: cost,
      manufacturerAmountPaid: 2000,
      manufacturerPaid: true,
    });
    expect(afterDeposit).toBe("PARTIAL");
    expect(afterFinal).toBe("PAID_IN_FULL");
  });
});

describe("shouldShowMfrPayment (stage gate)", () => {
  it("shows for IN_PRODUCTION", () => {
    expect(shouldShowMfrPayment("IN_PRODUCTION")).toBe(true);
  });

  it("shows for MANUFACTURER_PAID (merged column)", () => {
    expect(shouldShowMfrPayment("MANUFACTURER_PAID")).toBe(true);
  });

  it("shows for SHIPPED", () => {
    expect(shouldShowMfrPayment("SHIPPED")).toBe(true);
  });

  it("shows for DELIVERED", () => {
    expect(shouldShowMfrPayment("DELIVERED")).toBe(true);
  });

  it("hides for early pipeline stages", () => {
    expect(shouldShowMfrPayment("CONFIRMED_INTEREST")).toBe(false);
    expect(shouldShowMfrPayment("MEETING_SET")).toBe(false);
    expect(shouldShowMfrPayment("DESIGN_IN_PROGRESS")).toBe(false);
    expect(shouldShowMfrPayment("DESIGN_APPROVED")).toBe(false);
    expect(shouldShowMfrPayment("SAMPLING")).toBe(false);
  });

  it("hides for STALE / ON_HOLD / CANCELLED", () => {
    expect(shouldShowMfrPayment("STALE")).toBe(false);
    expect(shouldShowMfrPayment("ON_HOLD")).toBe(false);
    expect(shouldShowMfrPayment("CANCELLED")).toBe(false);
  });

  it("hides for unknown / garbage values", () => {
    expect(shouldShowMfrPayment("")).toBe(false);
    expect(shouldShowMfrPayment("SOMETHING_ELSE")).toBe(false);
  });

  it("covers every BOARD_COLUMN status with a deterministic answer", () => {
    // Every known status should have a boolean answer — regression guard
    // against adding a new column but forgetting to decide whether the
    // payment tag should appear in it.
    for (const col of BOARD_COLUMNS) {
      expect(typeof shouldShowMfrPayment(col.status)).toBe("boolean");
    }
  });
});

describe("amountOwedToMfr", () => {
  it("returns the difference between cost and amount paid", () => {
    expect(
      amountOwedToMfr({ manufacturerCostTotal: 1000, manufacturerAmountPaid: 400 })
    ).toBe(600);
  });

  it("returns 0 when fully paid", () => {
    expect(
      amountOwedToMfr({ manufacturerCostTotal: 1000, manufacturerAmountPaid: 1000 })
    ).toBe(0);
  });

  it("returns 0 when overpaid (never negative)", () => {
    expect(
      amountOwedToMfr({ manufacturerCostTotal: 1000, manufacturerAmountPaid: 1200 })
    ).toBe(0);
  });

  it("returns the full cost when nothing has been paid", () => {
    expect(
      amountOwedToMfr({ manufacturerCostTotal: 1400, manufacturerAmountPaid: 0 })
    ).toBe(1400);
  });

  it("handles zero cost cleanly", () => {
    expect(
      amountOwedToMfr({ manufacturerCostTotal: 0, manufacturerAmountPaid: 0 })
    ).toBe(0);
  });
});
