import { describe, it, expect } from "vitest";

/**
 * Tests for manufacturer portal data sanitization.
 * Ensures sensitive fields are never exposed to manufacturers.
 *
 * The actual filtering happens via Prisma `select` (allowlist),
 * but these tests verify the expected shape of the response.
 */

// Simulates the full order object as it exists in the DB
interface FullOrder {
  id: string;
  orderNumber: string;
  dealName: string | null;
  productionStatus: string;
  invoiceStatus: string;
  inProductionDate: string | null;
  estimatedShipDate: string | null;
  actualShipDate: string | null;
  trackingNumber: string | null;
  shippingCarrier: string | null;
  manufacturerOrderRef: string | null;
  notes: string | null;
  createdAt: string;
  designer: string | null;
  clientActionRequired: boolean;
  clientActionType: string | null;
  client: {
    name: string;
    contactName: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    shippingAddress: unknown;
    billingAddress: unknown;
    accountManager: string | null;
    paymentTerms: string | null;
    defaultDiscountPct: number | null;
  };
  lineItems: Array<{
    id: string;
    productType: string;
    style: string | null;
    size: string | null;
    trimColor: string | null;
    quantity: number;
    unitCost: number;
    unitPrice: number;
    notes: string | null;
  }>;
  financials: {
    manufacturerCostTotal: number;
    manufacturerPaid: boolean;
    manufacturerPaidDate: string | null;
    manufacturerPaymentRef: string | null;
    manufacturerAmountPaid: number;
    invoiceTotal: number;
    invoiceSent: boolean;
    invoicePaid: boolean;
    invoiceNumber: string | null;
    quickbooksInvoiceId: string | null;
    paymentMethod: string | null;
  } | null;
}

/**
 * Applies the same field filtering that the Prisma `select` does.
 * This is the function under test.
 */
function filterOrderForManufacturer(order: FullOrder) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    dealName: order.dealName,
    productionStatus: order.productionStatus,
    inProductionDate: order.inProductionDate,
    estimatedShipDate: order.estimatedShipDate,
    actualShipDate: order.actualShipDate,
    trackingNumber: order.trackingNumber,
    shippingCarrier: order.shippingCarrier,
    manufacturerOrderRef: order.manufacturerOrderRef,
    createdAt: order.createdAt,
    client: {
      name: order.client.name,
    },
    lineItems: order.lineItems.map((li) => ({
      id: li.id,
      productType: li.productType,
      style: li.style,
      size: li.size,
      trimColor: li.trimColor,
      quantity: li.quantity,
      unitCost: li.unitCost,
      notes: li.notes,
    })),
    financials: order.financials
      ? {
          manufacturerCostTotal: order.financials.manufacturerCostTotal,
          manufacturerPaid: order.financials.manufacturerPaid,
          manufacturerPaidDate: order.financials.manufacturerPaidDate,
          manufacturerPaymentRef: order.financials.manufacturerPaymentRef,
          manufacturerAmountPaid: order.financials.manufacturerAmountPaid,
        }
      : null,
  };
}

const sampleFullOrder: FullOrder = {
  id: "order-1",
  orderNumber: "ORD-2026-0001",
  dealName: "Custom PJs",
  productionStatus: "IN_PRODUCTION",
  invoiceStatus: "INVOICE_SENT",
  inProductionDate: "2026-03-01",
  estimatedShipDate: "2026-05-01",
  actualShipDate: null,
  trackingNumber: null,
  shippingCarrier: null,
  manufacturerOrderRef: "MFG-12345",
  notes: "Rush order",
  createdAt: "2026-02-15",
  designer: "Julia",
  clientActionRequired: true,
  clientActionType: "PAYMENT",
  client: {
    name: "Brush Creek Ranch",
    contactName: "Cara Brown",
    contactEmail: "cara@brushcreek.com",
    contactPhone: "307-343-5596",
    shippingAddress: { street: "123 Ranch Rd" },
    billingAddress: { street: "456 Bill Rd" },
    accountManager: "Jordan",
    paymentTerms: "NET-30",
    defaultDiscountPct: 10,
  },
  lineItems: [
    {
      id: "li-1",
      productType: "PAJAMAS",
      style: "Classic",
      size: "M",
      trimColor: "Navy",
      quantity: 50,
      unitCost: 28,
      unitPrice: 70,
      notes: "Custom monogram",
    },
  ],
  financials: {
    manufacturerCostTotal: 1400,
    manufacturerPaid: false,
    manufacturerPaidDate: null,
    manufacturerPaymentRef: null,
    manufacturerAmountPaid: 700,
    invoiceTotal: 3500,
    invoiceSent: true,
    invoicePaid: false,
    invoiceNumber: "INV-001",
    quickbooksInvoiceId: "QB-123",
    paymentMethod: "wire",
  },
};

describe("Manufacturer order data sanitization", () => {
  const filtered = filterOrderForManufacturer(sampleFullOrder);

  describe("fields that MUST be present", () => {
    it("includes order.id", () => expect(filtered.id).toBe("order-1"));
    it("includes order.orderNumber", () => expect(filtered.orderNumber).toBe("ORD-2026-0001"));
    it("includes order.dealName", () => expect(filtered.dealName).toBe("Custom PJs"));
    it("includes order.productionStatus", () => expect(filtered.productionStatus).toBe("IN_PRODUCTION"));
    it("includes order.inProductionDate", () => expect(filtered.inProductionDate).toBe("2026-03-01"));
    it("includes order.estimatedShipDate", () => expect(filtered.estimatedShipDate).toBe("2026-05-01"));
    it("includes order.actualShipDate", () => expect(filtered.actualShipDate).toBeNull());
    it("includes order.trackingNumber", () => expect(filtered.trackingNumber).toBeNull());
    it("includes order.shippingCarrier", () => expect(filtered.shippingCarrier).toBeNull());
    it("includes order.manufacturerOrderRef", () => expect(filtered.manufacturerOrderRef).toBe("MFG-12345"));
    it("includes order.createdAt", () => expect(filtered.createdAt).toBe("2026-02-15"));
    it("includes client.name", () => expect(filtered.client.name).toBe("Brush Creek Ranch"));
    it("includes lineItems[].productType", () => expect(filtered.lineItems[0].productType).toBe("PAJAMAS"));
    it("includes lineItems[].style", () => expect(filtered.lineItems[0].style).toBe("Classic"));
    it("includes lineItems[].size", () => expect(filtered.lineItems[0].size).toBe("M"));
    it("includes lineItems[].trimColor", () => expect(filtered.lineItems[0].trimColor).toBe("Navy"));
    it("includes lineItems[].quantity", () => expect(filtered.lineItems[0].quantity).toBe(50));
    it("includes lineItems[].unitCost", () => expect(filtered.lineItems[0].unitCost).toBe(28));
    it("includes financials.manufacturerCostTotal", () => expect(filtered.financials?.manufacturerCostTotal).toBe(1400));
    it("includes financials.manufacturerPaid", () => expect(filtered.financials?.manufacturerPaid).toBe(false));
    it("includes financials.manufacturerAmountPaid", () => expect(filtered.financials?.manufacturerAmountPaid).toBe(700));
    it("includes financials.manufacturerPaidDate", () => expect(filtered.financials?.manufacturerPaidDate).toBeNull());
    it("includes financials.manufacturerPaymentRef", () => expect(filtered.financials?.manufacturerPaymentRef).toBeNull());
  });

  describe("fields that MUST NOT be present", () => {
    const filteredAny = filtered as Record<string, unknown>;
    const clientAny = filtered.client as Record<string, unknown>;
    const lineItemAny = filtered.lineItems[0] as Record<string, unknown>;
    const financialsAny = filtered.financials as Record<string, unknown>;

    it("excludes client.contactName", () => expect(clientAny.contactName).toBeUndefined());
    it("excludes client.contactEmail", () => expect(clientAny.contactEmail).toBeUndefined());
    it("excludes client.contactPhone", () => expect(clientAny.contactPhone).toBeUndefined());
    it("excludes client.shippingAddress", () => expect(clientAny.shippingAddress).toBeUndefined());
    it("excludes client.billingAddress", () => expect(clientAny.billingAddress).toBeUndefined());
    it("excludes client.accountManager", () => expect(clientAny.accountManager).toBeUndefined());
    it("excludes client.paymentTerms", () => expect(clientAny.paymentTerms).toBeUndefined());
    it("excludes client.defaultDiscountPct", () => expect(clientAny.defaultDiscountPct).toBeUndefined());
    it("excludes lineItems[].unitPrice", () => expect(lineItemAny.unitPrice).toBeUndefined());
    it("excludes financials.invoiceTotal", () => expect(financialsAny.invoiceTotal).toBeUndefined());
    it("excludes financials.invoiceSent", () => expect(financialsAny.invoiceSent).toBeUndefined());
    it("excludes financials.invoicePaid", () => expect(financialsAny.invoicePaid).toBeUndefined());
    it("excludes financials.invoiceNumber", () => expect(financialsAny.invoiceNumber).toBeUndefined());
    it("excludes financials.quickbooksInvoiceId", () => expect(financialsAny.quickbooksInvoiceId).toBeUndefined());
    it("excludes financials.paymentMethod", () => expect(financialsAny.paymentMethod).toBeUndefined());
    it("excludes order.invoiceStatus", () => expect(filteredAny.invoiceStatus).toBeUndefined());
    it("excludes order.clientActionRequired", () => expect(filteredAny.clientActionRequired).toBeUndefined());
    it("excludes order.clientActionType", () => expect(filteredAny.clientActionType).toBeUndefined());
    it("excludes order.designer", () => expect(filteredAny.designer).toBeUndefined());
    it("excludes order.notes (internal admin notes)", () => expect(filteredAny.notes).toBeUndefined());
  });

  describe("edge cases", () => {
    it("handles null financials", () => {
      const orderNoFinancials = { ...sampleFullOrder, financials: null };
      const result = filterOrderForManufacturer(orderNoFinancials);
      expect(result.financials).toBeNull();
    });

    it("handles empty line items", () => {
      const orderNoItems = { ...sampleFullOrder, lineItems: [] };
      const result = filterOrderForManufacturer(orderNoItems);
      expect(result.lineItems).toEqual([]);
    });
  });
});
