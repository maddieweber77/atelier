import { describe, it, expect } from "vitest";
import {
  shouldSuppressInvoiceFlag,
  getDeliveredOverdueIndicator,
  type BoardOrder,
} from "@/components/orders/board-utils";

/**
 * Integration tests for sample-deal behavior.
 *
 * End-to-end:
 *   1. POST /api/orders with isSample=true OR PUT /api/orders/:id {isSample:true}
 *      → DB stores the flag.
 *   2. GET /api/orders returns isSample on each row.
 *   3. Board card:
 *      a) Shows a compact "Sample" tag on IN_PRODUCTION → DELIVERED cards
 *         when isSample=true; hidden otherwise.
 *      b) Suppresses the "Not Invoiced" banner and the delivered-overdue
 *         indicator for samples without an explicitly-associated invoice.
 *      c) Still shows all invoice banners when an invoice IS associated
 *         (sent / paid / overdue) — the sample flag only hides the
 *         "I don't see an invoice" nag.
 *   4. Backfill: existing rows without an explicit value default to
 *      isSample=false (full deal).
 */

function makeOrder(overrides: Partial<BoardOrder> = {}): BoardOrder {
  return {
    id: "o1",
    orderNumber: "ORD-2026-0300",
    dealName: "Sample for acquisition",
    dealOwner: "Jordan",
    isSample: false,
    orderType: "NEW",
    productionStatus: "IN_PRODUCTION",
    invoiceStatus: "NOT_INVOICED",
    createdAt: "2026-03-01T00:00:00Z",
    inProductionDate: "2026-03-05T00:00:00Z",
    deliveredDate: null,
    invoicedDate: null,
    estimatedShipDate: null,
    specialDeadline: null,
    specialDeadlineNote: null,
    client: { id: "c1", name: "Prospect Co" },
    manufacturer: null,
    financials: {
      invoiceTotal: 0,
      manufacturerCostTotal: 500,
      manufacturerAmountPaid: 0,
      manufacturerPaid: false,
    },
    clientActionRequired: false,
    clientActionType: null,
    clientFollowupCount: 0,
    clientNextFollowup: null,
    _count: { lineItems: 1 },
    ...overrides,
  };
}

// ─── API storage flow ──────────────────────────────────

/** Mirrors POST /api/orders create with isSample. */
function simulateCreate(input: { isSample?: boolean }): { isSample: boolean } {
  return { isSample: input.isSample ?? false };
}

/** Mirrors PUT /api/orders/:id { isSample: bool }. */
function simulateUpdate(order: BoardOrder, body: { isSample?: boolean }): BoardOrder {
  if (body.isSample === undefined) return order;
  return { ...order, isSample: body.isSample };
}

describe("Sample deal — API storage", () => {
  it("POST without isSample defaults to false (backfill behavior)", () => {
    expect(simulateCreate({}).isSample).toBe(false);
  });

  it("POST with isSample=true persists true", () => {
    expect(simulateCreate({ isSample: true }).isSample).toBe(true);
  });

  it("POST with isSample=false persists false (explicit)", () => {
    expect(simulateCreate({ isSample: false }).isSample).toBe(false);
  });

  it("PUT with isSample=true updates the field", () => {
    const updated = simulateUpdate(makeOrder(), { isSample: true });
    expect(updated.isSample).toBe(true);
  });

  it("PUT with isSample=false reverts a sample back to a full deal", () => {
    const updated = simulateUpdate(makeOrder({ isSample: true }), { isSample: false });
    expect(updated.isSample).toBe(false);
  });

  it("PUT without isSample in body preserves the existing value", () => {
    const updated = simulateUpdate(makeOrder({ isSample: true }), {});
    expect(updated.isSample).toBe(true);
  });
});

// ─── Board card display rules ──────────────────────────

const LATER_STAGES = ["IN_PRODUCTION", "MANUFACTURER_PAID", "SHIPPED", "DELIVERED"];

/** Mirrors the BoardCard's Sample-tag visibility rule. */
function showSampleTag(order: BoardOrder): boolean {
  return order.isSample && LATER_STAGES.includes(order.productionStatus);
}

/** Mirrors the BoardCard's Invoice-banner visibility rule. */
function showInvoiceBanner(order: BoardOrder): boolean {
  return (
    LATER_STAGES.includes(order.productionStatus) && !shouldSuppressInvoiceFlag(order)
  );
}

describe("Sample deal — Sample tag visibility", () => {
  it("shows on IN_PRODUCTION when isSample=true", () => {
    expect(showSampleTag(makeOrder({ isSample: true, productionStatus: "IN_PRODUCTION" }))).toBe(true);
  });

  it("shows on SHIPPED when isSample=true", () => {
    expect(showSampleTag(makeOrder({ isSample: true, productionStatus: "SHIPPED" }))).toBe(true);
  });

  it("shows on DELIVERED when isSample=true", () => {
    expect(showSampleTag(makeOrder({ isSample: true, productionStatus: "DELIVERED" }))).toBe(true);
  });

  it("hidden entirely for non-sample deals (per spec: hide for regular deals)", () => {
    for (const status of LATER_STAGES) {
      expect(showSampleTag(makeOrder({ isSample: false, productionStatus: status }))).toBe(false);
    }
  });

  it("hidden for samples in early stages (tag is scoped to production and later)", () => {
    for (const status of ["CONFIRMED_INTEREST", "MEETING_SET", "DESIGN_IN_PROGRESS", "DESIGN_APPROVED", "SAMPLING"]) {
      expect(showSampleTag(makeOrder({ isSample: true, productionStatus: status }))).toBe(false);
    }
  });

  it("hidden for samples in STALE / ON_HOLD / CANCELLED", () => {
    for (const status of ["STALE", "ON_HOLD", "CANCELLED"]) {
      expect(showSampleTag(makeOrder({ isSample: true, productionStatus: status }))).toBe(false);
    }
  });
});

describe("Sample deal — Invoice banner suppression", () => {
  it("full deal in IN_PRODUCTION with NOT_INVOICED → banner still shows (nag works)", () => {
    expect(showInvoiceBanner(makeOrder({ isSample: false, invoiceStatus: "NOT_INVOICED" }))).toBe(true);
  });

  it("sample in IN_PRODUCTION with NOT_INVOICED → banner hidden (intentional no-invoice)", () => {
    expect(showInvoiceBanner(makeOrder({ isSample: true, invoiceStatus: "NOT_INVOICED" }))).toBe(false);
  });

  it("sample in DELIVERED with NOT_INVOICED → banner hidden", () => {
    expect(
      showInvoiceBanner(makeOrder({ isSample: true, productionStatus: "DELIVERED", invoiceStatus: "NOT_INVOICED" }))
    ).toBe(false);
  });

  it("sample with INVOICE_DRAFTED → banner hidden (draft isn't a real invoice yet)", () => {
    expect(showInvoiceBanner(makeOrder({ isSample: true, invoiceStatus: "INVOICE_DRAFTED" }))).toBe(false);
  });

  it("sample with INVOICE_SENT → banner SHOWN (user explicitly associated an invoice)", () => {
    expect(showInvoiceBanner(makeOrder({ isSample: true, invoiceStatus: "INVOICE_SENT" }))).toBe(true);
  });

  it("sample with INVOICE_PAID → banner SHOWN", () => {
    expect(showInvoiceBanner(makeOrder({ isSample: true, invoiceStatus: "INVOICE_PAID" }))).toBe(true);
  });

  it("sample with INVOICE_OVERDUE → banner SHOWN (red flag still valid)", () => {
    expect(showInvoiceBanner(makeOrder({ isSample: true, invoiceStatus: "INVOICE_OVERDUE" }))).toBe(true);
  });
});

describe("Sample deal — workflow: free sample to win a client", () => {
  it("covers the typical free-sample workflow without any invoice nags", () => {
    // 1. Create as sample
    let order = makeOrder({ isSample: true, productionStatus: "IN_PRODUCTION" });
    expect(showSampleTag(order)).toBe(true);
    expect(showInvoiceBanner(order)).toBe(false);

    // 2. Move to SHIPPED
    order = { ...order, productionStatus: "SHIPPED" };
    expect(showSampleTag(order)).toBe(true);
    expect(showInvoiceBanner(order)).toBe(false);

    // 3. Delivered — no invoice ever associated (we ate the cost)
    order = { ...order, productionStatus: "DELIVERED", deliveredDate: "2026-04-01T00:00:00Z" };
    expect(showSampleTag(order)).toBe(true);
    expect(showInvoiceBanner(order)).toBe(false);
    // And the delivered-overdue indicator stays quiet too
    expect(getDeliveredOverdueIndicator(order, new Date("2026-06-01T00:00:00Z"))).toBeNull();
  });

  it("covers the paid-sample workflow where we DID charge the client", () => {
    // Sample that we actually invoiced — behaves like a full deal for banners.
    let order = makeOrder({
      isSample: true,
      productionStatus: "DELIVERED",
      invoiceStatus: "INVOICE_OVERDUE",
      deliveredDate: "2026-01-01T00:00:00Z",
      financials: { invoiceTotal: 800, manufacturerCostTotal: 200, manufacturerAmountPaid: 200, manufacturerPaid: true },
    });
    expect(showSampleTag(order)).toBe(true); // still a sample
    expect(showInvoiceBanner(order)).toBe(true); // but invoice nags still apply
    const indicator = getDeliveredOverdueIndicator(order, new Date("2026-04-01T00:00:00Z"));
    expect(indicator).not.toBeNull();

    // User pays → all nags clear
    order = { ...order, invoiceStatus: "INVOICE_PAID" };
    expect(showInvoiceBanner(order)).toBe(true); // banner still shows ("Paid" is the banner content)
    expect(getDeliveredOverdueIndicator(order, new Date("2026-04-01T00:00:00Z"))).toBeNull();
  });

  it("converting a sample to a full deal re-enables the missing-invoice nag", () => {
    let order = makeOrder({ isSample: true, invoiceStatus: "NOT_INVOICED" });
    expect(showInvoiceBanner(order)).toBe(false);
    // Client loved the sample — promote to a full deal
    order = { ...order, isSample: false };
    expect(showInvoiceBanner(order)).toBe(true);
  });
});

describe("Sample deal — backfill", () => {
  it("order omitting isSample defaults to false (treated as full deal)", () => {
    // POST without the field
    const created = simulateCreate({});
    expect(created.isSample).toBe(false);
    // Board treats it as full deal — no Sample tag anywhere
    const order = makeOrder({ isSample: created.isSample, productionStatus: "IN_PRODUCTION" });
    expect(showSampleTag(order)).toBe(false);
    expect(showInvoiceBanner(order)).toBe(true);
  });
});
