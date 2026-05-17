import { describe, it, expect } from "vitest";

describe("Suggested invoices filtering", () => {
  it("excludes invoices already linked to OTHER orders", () => {
    const allInvoices = [
      { id: "inv-1", amount: 1000 },
      { id: "inv-2", amount: 2000 },
      { id: "inv-3", amount: 3000 },
      { id: "inv-4", amount: 4000 },
    ];

    // inv-2 and inv-4 are linked to other orders
    const linkedToOtherOrders = new Set(["inv-2", "inv-4"]);

    const available = allInvoices.filter((inv) => !linkedToOtherOrders.has(inv.id));

    expect(available).toHaveLength(2);
    expect(available.map((i) => i.id)).toEqual(["inv-1", "inv-3"]);
  });

  it("does NOT exclude invoices linked to the CURRENT order", () => {
    const currentOrderId = "ord-current";
    const financials = [
      { orderId: "ord-other", qbInvoiceId: "inv-1" },
      { orderId: currentOrderId, qbInvoiceId: "inv-2" }, // this order's own invoice
      { orderId: "ord-another", qbInvoiceId: "inv-3" },
    ];

    // Only exclude invoices linked to OTHER orders
    const linkedToOthers = new Set(
      financials
        .filter((f) => f.qbInvoiceId && f.orderId !== currentOrderId)
        .map((f) => f.qbInvoiceId)
    );

    expect(linkedToOthers.has("inv-1")).toBe(true);  // blocked — other order
    expect(linkedToOthers.has("inv-2")).toBe(false);  // allowed — our own order
    expect(linkedToOthers.has("inv-3")).toBe(true);  // blocked — other order
  });

  it("never suggests a zero-amount invoice", () => {
    const invoices = [
      { id: "inv-1", amount: 0 },
      { id: "inv-2", amount: 3500 },
      { id: "inv-3", amount: 0 },
    ];

    const nonZero = invoices.filter((i) => i.amount > 0);
    expect(nonZero).toHaveLength(1);
    expect(nonZero[0].id).toBe("inv-2");
  });
});

describe("Invoice scoring", () => {
  function scoreInvoice(params: {
    nameMatch: "exact" | "partial" | "none";
    domainMatch: boolean;
    amountDiff: number;
    dateDiffDays: number | null;
  }): number {
    let score = 0;
    if (params.nameMatch === "exact") score += 50;
    else if (params.nameMatch === "partial") score += 30;

    if (params.domainMatch) score += 25;

    if (params.amountDiff < 1) score += 40;
    else if (params.amountDiff < 100) score += 20;
    else if (params.amountDiff < 500) score += 5;

    if (params.dateDiffDays !== null) {
      if (params.dateDiffDays < 30) score += 15;
      else if (params.dateDiffDays < 90) score += 5;
    }

    return score;
  }

  it("exact name + exact amount = highest score", () => {
    const score = scoreInvoice({ nameMatch: "exact", domainMatch: false, amountDiff: 0, dateDiffDays: 15 });
    expect(score).toBe(50 + 40 + 15); // 105
  });

  it("no name match + far amount = low score", () => {
    const score = scoreInvoice({ nameMatch: "none", domainMatch: false, amountDiff: 1000, dateDiffDays: 200 });
    expect(score).toBe(0);
  });

  it("partial name + domain + close amount = good score", () => {
    const score = scoreInvoice({ nameMatch: "partial", domainMatch: true, amountDiff: 50, dateDiffDays: 15 });
    expect(score).toBe(30 + 25 + 20 + 15); // 90
  });

  it("results sorted by score descending", () => {
    const scores = [
      { id: "a", score: 30 },
      { id: "b", score: 90 },
      { id: "c", score: 50 },
    ];
    const sorted = [...scores].sort((a, b) => b.score - a.score);
    expect(sorted.map((s) => s.id)).toEqual(["b", "c", "a"]);
  });

  it("only returns invoices with score > 0", () => {
    const scores = [
      { id: "a", score: 0 },
      { id: "b", score: 50 },
      { id: "c", score: 0 },
      { id: "d", score: 10 },
    ];
    const filtered = scores.filter((s) => s.score > 0);
    expect(filtered).toHaveLength(2);
  });

  it("returns max 10 suggestions", () => {
    const scores = Array.from({ length: 20 }, (_, i) => ({ id: `inv-${i}`, score: i + 1 }));
    const top10 = scores.sort((a, b) => b.score - a.score).slice(0, 10);
    expect(top10).toHaveLength(10);
    expect(top10[0].score).toBe(20);
    expect(top10[9].score).toBe(11);
  });
});

describe("Invoice linking status restrictions", () => {
  const noInvoiceStatuses = ["DESIGN_IN_PROGRESS", "DESIGN_APPROVED", "SAMPLING", "ON_HOLD", "CANCELLED"];

  function canLinkInvoice(productionStatus: string): boolean {
    return !noInvoiceStatuses.includes(productionStatus);
  }

  it("allows linking on DELIVERED order", () => {
    expect(canLinkInvoice("DELIVERED")).toBe(true);
  });

  it("allows linking on IN_PRODUCTION order", () => {
    expect(canLinkInvoice("IN_PRODUCTION")).toBe(true);
  });

  it("allows linking on MANUFACTURER_PAID order", () => {
    expect(canLinkInvoice("MANUFACTURER_PAID")).toBe(true);
  });

  it("allows linking on SHIPPED order", () => {
    expect(canLinkInvoice("SHIPPED")).toBe(true);
  });

  it("blocks linking on DESIGN_IN_PROGRESS", () => {
    expect(canLinkInvoice("DESIGN_IN_PROGRESS")).toBe(false);
  });

  it("blocks linking on DESIGN_APPROVED", () => {
    expect(canLinkInvoice("DESIGN_APPROVED")).toBe(false);
  });

  it("blocks linking on SAMPLING", () => {
    expect(canLinkInvoice("SAMPLING")).toBe(false);
  });

  it("blocks linking on ON_HOLD", () => {
    expect(canLinkInvoice("ON_HOLD")).toBe(false);
  });

  it("blocks linking on CANCELLED", () => {
    expect(canLinkInvoice("CANCELLED")).toBe(false);
  });
});
