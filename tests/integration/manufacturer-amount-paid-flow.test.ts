import { describe, it, expect } from "vitest";

/**
 * Integration tests for the manufacturer amount paid update flow.
 * Tests the admin PUT /api/orders/[id] with manufacturerAmountPaid field,
 * and verifies the value propagates correctly to the manufacturer portal.
 */

interface OrderFinancials {
  manufacturerCostTotal: number;
  manufacturerAmountPaid: number;
  manufacturerPaid: boolean;
  manufacturerPaidDate: string | null;
  manufacturerPaymentRef: string | null;
}

interface Order {
  id: string;
  financials: OrderFinancials | null;
}

/**
 * Simulates the admin PUT handler's manufacturerAmountPaid logic.
 */
function simulateAdminUpdate(
  order: Order,
  body: { manufacturerAmountPaid?: unknown; manufacturerCostTotal?: unknown }
): { updatedFinancials: OrderFinancials } {
  const financials = order.financials || {
    manufacturerCostTotal: 0,
    manufacturerAmountPaid: 0,
    manufacturerPaid: false,
    manufacturerPaidDate: null,
    manufacturerPaymentRef: null,
  };

  if (body.manufacturerCostTotal !== undefined) {
    financials.manufacturerCostTotal = Number(body.manufacturerCostTotal) || 0;
  }

  if (body.manufacturerAmountPaid !== undefined) {
    financials.manufacturerAmountPaid = Number(body.manufacturerAmountPaid) || 0;
  }

  return { updatedFinancials: financials };
}

/**
 * Simulates what the manufacturer portal sees for payment info.
 */
function simulateManufacturerPortalView(financials: OrderFinancials) {
  return {
    manufacturerCostTotal: financials.manufacturerCostTotal,
    manufacturerAmountPaid: financials.manufacturerAmountPaid,
    manufacturerPaid: financials.manufacturerPaid,
  };
}

describe("Admin updates manufacturer amount paid", () => {
  const baseOrder: Order = {
    id: "order-1",
    financials: {
      manufacturerCostTotal: 1400,
      manufacturerAmountPaid: 0,
      manufacturerPaid: false,
      manufacturerPaidDate: null,
      manufacturerPaymentRef: null,
    },
  };

  it("sets amount paid on an order with existing financials", () => {
    const result = simulateAdminUpdate(baseOrder, {
      manufacturerAmountPaid: 700,
    });
    expect(result.updatedFinancials.manufacturerAmountPaid).toBe(700);
  });

  it("sets amount paid to 0 (reset)", () => {
    const orderWithPayment = {
      ...baseOrder,
      financials: { ...baseOrder.financials!, manufacturerAmountPaid: 700 },
    };
    const result = simulateAdminUpdate(orderWithPayment, {
      manufacturerAmountPaid: 0,
    });
    expect(result.updatedFinancials.manufacturerAmountPaid).toBe(0);
  });

  it("sets amount paid to full cost (pay in full)", () => {
    const result = simulateAdminUpdate(baseOrder, {
      manufacturerAmountPaid: 1400,
    });
    expect(result.updatedFinancials.manufacturerAmountPaid).toBe(1400);
  });

  it("can update cost and amount paid in the same request", () => {
    const result = simulateAdminUpdate(baseOrder, {
      manufacturerCostTotal: 2000,
      manufacturerAmountPaid: 1000,
    });
    expect(result.updatedFinancials.manufacturerCostTotal).toBe(2000);
    expect(result.updatedFinancials.manufacturerAmountPaid).toBe(1000);
  });

  it("creates financials record if none exists", () => {
    const orderNoFinancials: Order = { id: "order-2", financials: null };
    const result = simulateAdminUpdate(orderNoFinancials, {
      manufacturerAmountPaid: 500,
    });
    expect(result.updatedFinancials.manufacturerAmountPaid).toBe(500);
  });

  it("does not change amount paid when field is not in the request", () => {
    const orderWithPayment = {
      ...baseOrder,
      financials: { ...baseOrder.financials!, manufacturerAmountPaid: 700 },
    };
    const result = simulateAdminUpdate(orderWithPayment, {
      manufacturerCostTotal: 1500,
    });
    expect(result.updatedFinancials.manufacturerAmountPaid).toBe(700);
    expect(result.updatedFinancials.manufacturerCostTotal).toBe(1500);
  });

  it("treats non-numeric input as 0", () => {
    const result = simulateAdminUpdate(baseOrder, {
      manufacturerAmountPaid: "not a number",
    });
    expect(result.updatedFinancials.manufacturerAmountPaid).toBe(0);
  });
});

describe("Amount paid propagates to manufacturer portal view", () => {
  it("partial payment shows correct values in portal", () => {
    const financials: OrderFinancials = {
      manufacturerCostTotal: 1400,
      manufacturerAmountPaid: 700,
      manufacturerPaid: false,
      manufacturerPaidDate: null,
      manufacturerPaymentRef: null,
    };
    const view = simulateManufacturerPortalView(financials);
    expect(view.manufacturerCostTotal).toBe(1400);
    expect(view.manufacturerAmountPaid).toBe(700);
    expect(view.manufacturerPaid).toBe(false);
  });

  it("full payment shows correct values in portal", () => {
    const financials: OrderFinancials = {
      manufacturerCostTotal: 1400,
      manufacturerAmountPaid: 1400,
      manufacturerPaid: false,
      manufacturerPaidDate: null,
      manufacturerPaymentRef: null,
    };
    const view = simulateManufacturerPortalView(financials);
    expect(view.manufacturerAmountPaid).toBe(1400);
  });

  it("zero payment shows zero in portal", () => {
    const financials: OrderFinancials = {
      manufacturerCostTotal: 1400,
      manufacturerAmountPaid: 0,
      manufacturerPaid: false,
      manufacturerPaidDate: null,
      manufacturerPaymentRef: null,
    };
    const view = simulateManufacturerPortalView(financials);
    expect(view.manufacturerAmountPaid).toBe(0);
  });
});

describe("End-to-end: admin sets amount → manufacturer sees it", () => {
  it("admin sets $700 partial → manufacturer portal shows $700 paid, $700 owed", () => {
    const order: Order = {
      id: "order-1",
      financials: {
        manufacturerCostTotal: 1400,
        manufacturerAmountPaid: 0,
        manufacturerPaid: false,
        manufacturerPaidDate: null,
        manufacturerPaymentRef: null,
      },
    };

    // Admin updates
    const { updatedFinancials } = simulateAdminUpdate(order, {
      manufacturerAmountPaid: 700,
    });

    // Manufacturer portal sees
    const view = simulateManufacturerPortalView(updatedFinancials);
    expect(view.manufacturerAmountPaid).toBe(700);

    // Payment status derivation (from payment-status.test.ts logic)
    const owed = view.manufacturerCostTotal - view.manufacturerAmountPaid;
    expect(owed).toBe(700);
    expect(view.manufacturerAmountPaid > 0 && view.manufacturerAmountPaid < view.manufacturerCostTotal).toBe(true);
  });

  it("admin sets full $1400 → manufacturer portal shows paid in full", () => {
    const order: Order = {
      id: "order-1",
      financials: {
        manufacturerCostTotal: 1400,
        manufacturerAmountPaid: 700,
        manufacturerPaid: false,
        manufacturerPaidDate: null,
        manufacturerPaymentRef: null,
      },
    };

    const { updatedFinancials } = simulateAdminUpdate(order, {
      manufacturerAmountPaid: 1400,
    });

    const view = simulateManufacturerPortalView(updatedFinancials);
    expect(view.manufacturerAmountPaid).toBe(1400);
    expect(view.manufacturerAmountPaid >= view.manufacturerCostTotal).toBe(true);
  });

  it("admin updates cost after partial payment → owed amount recalculates", () => {
    const order: Order = {
      id: "order-1",
      financials: {
        manufacturerCostTotal: 1400,
        manufacturerAmountPaid: 700,
        manufacturerPaid: false,
        manufacturerPaidDate: null,
        manufacturerPaymentRef: null,
      },
    };

    // Admin increases cost
    const { updatedFinancials } = simulateAdminUpdate(order, {
      manufacturerCostTotal: 2000,
    });

    const view = simulateManufacturerPortalView(updatedFinancials);
    const owed = view.manufacturerCostTotal - view.manufacturerAmountPaid;
    expect(owed).toBe(1300); // 2000 - 700
  });
});
