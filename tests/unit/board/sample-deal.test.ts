import { describe, it, expect } from "vitest";
import {
  shouldSuppressInvoiceFlag,
  getDeliveredOverdueIndicator,
  type BoardOrder,
} from "@/components/orders/board-utils";

function makeOrder(overrides: Partial<BoardOrder> = {}): BoardOrder {
  return {
    id: "o1",
    orderNumber: "ORD-2026-0001",
    dealName: null,
    dealOwner: null,
    isSample: false,
    orderType: "NEW",
    productionStatus: "IN_PRODUCTION",
    invoiceStatus: "NOT_INVOICED",
    createdAt: "2026-03-01T00:00:00Z",
    inProductionDate: null,
    deliveredDate: null,
    invoicedDate: null,
    estimatedShipDate: null,
    specialDeadline: null,
    specialDeadlineNote: null,
    client: { id: "c1", name: "Test" },
    manufacturer: null,
    financials: null,
    clientActionRequired: false,
    clientActionType: null,
    clientFollowupCount: 0,
    clientNextFollowup: null,
    _count: { lineItems: 1 },
    ...overrides,
  };
}

describe("shouldSuppressInvoiceFlag", () => {
  it("suppresses for sample + NOT_INVOICED", () => {
    expect(
      shouldSuppressInvoiceFlag({ isSample: true, invoiceStatus: "NOT_INVOICED" })
    ).toBe(true);
  });

  it("suppresses for sample + INVOICE_DRAFTED", () => {
    expect(
      shouldSuppressInvoiceFlag({ isSample: true, invoiceStatus: "INVOICE_DRAFTED" })
    ).toBe(true);
  });

  it("does NOT suppress for sample + INVOICE_SENT (invoice was explicitly associated)", () => {
    expect(
      shouldSuppressInvoiceFlag({ isSample: true, invoiceStatus: "INVOICE_SENT" })
    ).toBe(false);
  });

  it("does NOT suppress for sample + INVOICE_PAID", () => {
    expect(
      shouldSuppressInvoiceFlag({ isSample: true, invoiceStatus: "INVOICE_PAID" })
    ).toBe(false);
  });

  it("does NOT suppress for sample + INVOICE_OVERDUE", () => {
    expect(
      shouldSuppressInvoiceFlag({ isSample: true, invoiceStatus: "INVOICE_OVERDUE" })
    ).toBe(false);
  });

  it("does NOT suppress for non-sample + NOT_INVOICED (normal deals still get nagged)", () => {
    expect(
      shouldSuppressInvoiceFlag({ isSample: false, invoiceStatus: "NOT_INVOICED" })
    ).toBe(false);
  });

  it("does NOT suppress for non-sample + INVOICE_DRAFTED", () => {
    expect(
      shouldSuppressInvoiceFlag({ isSample: false, invoiceStatus: "INVOICE_DRAFTED" })
    ).toBe(false);
  });
});

describe("getDeliveredOverdueIndicator honors sample rule", () => {
  it("shows overdue indicator for delivered full deal with sent-unpaid invoice", () => {
    const order = makeOrder({
      productionStatus: "DELIVERED",
      invoiceStatus: "INVOICE_SENT",
      deliveredDate: "2026-01-01T00:00:00Z",
      financials: {
        invoiceTotal: 2000,
        manufacturerCostTotal: 1000,
        manufacturerAmountPaid: 1000,
        manufacturerPaid: true,
      },
    });
    const indicator = getDeliveredOverdueIndicator(order, new Date("2026-04-01T00:00:00Z"));
    expect(indicator).not.toBeNull();
  });

  it("shows overdue indicator for delivered sample WITH an explicit invoice sent", () => {
    // Even a sample can be invoiced — if it is and goes unpaid, we still flag.
    const order = makeOrder({
      isSample: true,
      productionStatus: "DELIVERED",
      invoiceStatus: "INVOICE_SENT",
      deliveredDate: "2026-01-01T00:00:00Z",
      financials: {
        invoiceTotal: 500,
        manufacturerCostTotal: 100,
        manufacturerAmountPaid: 100,
        manufacturerPaid: true,
      },
    });
    const indicator = getDeliveredOverdueIndicator(order, new Date("2026-04-01T00:00:00Z"));
    expect(indicator).not.toBeNull();
  });

  it("hides overdue indicator for delivered sample with NOT_INVOICED — intentional no-bill", () => {
    const order = makeOrder({
      isSample: true,
      productionStatus: "DELIVERED",
      invoiceStatus: "NOT_INVOICED",
      deliveredDate: "2026-01-01T00:00:00Z",
      financials: null,
    });
    const indicator = getDeliveredOverdueIndicator(order, new Date("2026-04-01T00:00:00Z"));
    expect(indicator).toBeNull();
  });

  it("hides for sample with INVOICE_DRAFTED too", () => {
    const order = makeOrder({
      isSample: true,
      productionStatus: "DELIVERED",
      invoiceStatus: "INVOICE_DRAFTED",
      deliveredDate: "2026-01-01T00:00:00Z",
    });
    const indicator = getDeliveredOverdueIndicator(order, new Date("2026-04-01T00:00:00Z"));
    expect(indicator).toBeNull();
  });

  it("still hides for non-sample DELIVERED with voided ($0) invoice", () => {
    const order = makeOrder({
      productionStatus: "DELIVERED",
      invoiceStatus: "INVOICE_SENT",
      deliveredDate: "2026-01-01T00:00:00Z",
      financials: {
        invoiceTotal: 0,
        manufacturerCostTotal: 0,
        manufacturerAmountPaid: 0,
        manufacturerPaid: false,
      },
    });
    const indicator = getDeliveredOverdueIndicator(order, new Date("2026-04-01T00:00:00Z"));
    expect(indicator).toBeNull();
  });
});
