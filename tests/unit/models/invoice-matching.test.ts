import { describe, it, expect } from "vitest";

// ─── One invoice per order rule ─────────────────────────

describe("Invoice-to-order matching rules", () => {
  it("one invoice can only match one order", () => {
    const claimedOrderIds = new Set<string>();
    const invoices = [
      { id: "inv-1", customer: "Deer Valley", amount: 3500 },
      { id: "inv-2", customer: "Deer Valley", amount: 2000 },
    ];
    const orders = [
      { id: "ord-1", clientName: "Deer Valley", total: 3500 },
      { id: "ord-2", clientName: "Deer Valley", total: 2000 },
    ];

    function matchInvoice(inv: typeof invoices[0]) {
      const available = orders.filter((o) => !claimedOrderIds.has(o.id));
      const match = available.find((o) => Math.abs(o.total - inv.amount) < 1);
      if (match) claimedOrderIds.add(match.id);
      return match || null;
    }

    const match1 = matchInvoice(invoices[0]);
    const match2 = matchInvoice(invoices[1]);

    expect(match1?.id).toBe("ord-1");
    expect(match2?.id).toBe("ord-2");
    // They should NOT match the same order
    expect(match1?.id).not.toBe(match2?.id);
  });

  it("once an order is claimed, it cannot be matched again", () => {
    const claimedOrderIds = new Set<string>(["ord-1"]);

    const available = [{ id: "ord-1" }, { id: "ord-2" }].filter(
      (o) => !claimedOrderIds.has(o.id)
    );

    expect(available).toHaveLength(1);
    expect(available[0].id).toBe("ord-2");
  });

  it("if no order available for a client, invoice is unmatched", () => {
    const claimedOrderIds = new Set<string>(["ord-1", "ord-2"]);
    const clientOrders = [{ id: "ord-1" }, { id: "ord-2" }];

    const available = clientOrders.filter((o) => !claimedOrderIds.has(o.id));
    expect(available).toHaveLength(0);
  });

  it("larger invoices should be matched first", () => {
    const invoices = [
      { id: "inv-small", amount: 500 },
      { id: "inv-large", amount: 5000 },
      { id: "inv-medium", amount: 2000 },
    ];

    const sorted = [...invoices].sort((a, b) => b.amount - a.amount);
    expect(sorted[0].id).toBe("inv-large");
    expect(sorted[1].id).toBe("inv-medium");
    expect(sorted[2].id).toBe("inv-small");
  });
});

// ─── Amount matching ────────────────────────────────────

describe("Amount-based matching", () => {
  function findByAmount(
    orders: Array<{ id: string; total: number }>,
    invoiceAmount: number,
    tolerance = 1
  ) {
    return orders.find((o) => Math.abs(o.total - invoiceAmount) < tolerance);
  }

  it("exact amount match", () => {
    const orders = [
      { id: "ord-1", total: 3500 },
      { id: "ord-2", total: 2000 },
    ];
    expect(findByAmount(orders, 3500)?.id).toBe("ord-1");
  });

  it("near match within $1 tolerance", () => {
    const orders = [{ id: "ord-1", total: 3500.5 }];
    expect(findByAmount(orders, 3500)?.id).toBe("ord-1");
  });

  it("no match when amounts differ by more than tolerance", () => {
    const orders = [{ id: "ord-1", total: 3500 }];
    expect(findByAmount(orders, 3600)).toBeUndefined();
  });

  it("picks correct order when client has multiple orders with different amounts", () => {
    const orders = [
      { id: "ord-1", total: 1400 },
      { id: "ord-2", total: 3500 },
      { id: "ord-3", total: 7000 },
    ];
    expect(findByAmount(orders, 3500)?.id).toBe("ord-2");
  });
});

// ─── Date proximity matching ────────────────────────────

describe("Date-based matching", () => {
  function dateDiffDays(d1: Date, d2: Date): number {
    return Math.round(Math.abs(d1.getTime() - d2.getTime()) / (1000 * 60 * 60 * 24));
  }

  it("same day = 0 days diff", () => {
    expect(dateDiffDays(new Date("2026-03-01"), new Date("2026-03-01"))).toBe(0);
  });

  it("30 days apart", () => {
    expect(dateDiffDays(new Date("2026-03-01"), new Date("2026-03-31"))).toBe(30);
  });

  it("order before invoice is still positive diff", () => {
    expect(dateDiffDays(new Date("2026-01-01"), new Date("2026-03-01"))).toBe(59);
  });
});

// ─── Confidence scoring ─────────────────────────────────

describe("Match confidence scoring", () => {
  function scoreConfidence(params: {
    matchMethod: string;
    amountDiff: number | null;
    dateDiffDays: number | null;
  }): "high" | "medium" | "low" {
    if (params.matchMethod === "order number") return "high";
    if (params.amountDiff !== null && params.amountDiff < 1) return "high";
    if (
      params.amountDiff !== null &&
      params.amountDiff < 50 &&
      params.dateDiffDays !== null &&
      params.dateDiffDays < 60
    ) return "medium";
    return "low";
  }

  it("order number match = high confidence", () => {
    expect(scoreConfidence({ matchMethod: "order number", amountDiff: 500, dateDiffDays: 200 })).toBe("high");
  });

  it("exact amount match = high confidence", () => {
    expect(scoreConfidence({ matchMethod: "fuzzy name", amountDiff: 0, dateDiffDays: 100 })).toBe("high");
  });

  it("close amount + close date = medium", () => {
    expect(scoreConfidence({ matchMethod: "fuzzy name", amountDiff: 25, dateDiffDays: 30 })).toBe("medium");
  });

  it("far amount = low confidence", () => {
    expect(scoreConfidence({ matchMethod: "fuzzy name", amountDiff: 500, dateDiffDays: 10 })).toBe("low");
  });

  it("close amount but far date = low confidence", () => {
    expect(scoreConfidence({ matchMethod: "fuzzy name", amountDiff: 25, dateDiffDays: 120 })).toBe("low");
  });

  it("null values = low confidence", () => {
    expect(scoreConfidence({ matchMethod: "fuzzy name", amountDiff: null, dateDiffDays: null })).toBe("low");
  });
});

// ─── Duplicate prevention ───────────────────────────────

describe("Duplicate prevention", () => {
  it("order with existing QB invoice ID should not be matched to a different invoice", () => {
    const order = { id: "ord-1", qbInvoiceId: "inv-existing" };
    const newInvoiceId = "inv-new";

    const shouldMatch = !order.qbInvoiceId || order.qbInvoiceId === newInvoiceId;
    expect(shouldMatch).toBe(false);
  });

  it("order with same QB invoice ID can be re-matched (idempotent)", () => {
    const order = { id: "ord-1", qbInvoiceId: "inv-1" };
    const newInvoiceId = "inv-1";

    const shouldMatch = !order.qbInvoiceId || order.qbInvoiceId === newInvoiceId;
    expect(shouldMatch).toBe(true);
  });

  it("order with no QB invoice ID can be matched", () => {
    const order = { id: "ord-1", qbInvoiceId: null };
    const newInvoiceId = "inv-1";

    const shouldMatch = !order.qbInvoiceId || order.qbInvoiceId === newInvoiceId;
    expect(shouldMatch).toBe(true);
  });
});

// ─── Client name matching ───────────────────────────────

describe("Client name matching strategies", () => {
  function fuzzyMatch(qbName: string, clientName: string): boolean {
    const a = qbName.toLowerCase();
    const b = clientName.toLowerCase();
    return a.includes(b) || b.includes(a);
  }

  it("exact match", () => {
    expect(fuzzyMatch("Deer Valley Resort", "Deer Valley Resort")).toBe(true);
  });

  it("QB name contains client name", () => {
    expect(fuzzyMatch("Deer Valley Resort LLC", "Deer Valley Resort")).toBe(true);
  });

  it("client name contains QB name", () => {
    expect(fuzzyMatch("Deer Valley", "Deer Valley Resort")).toBe(true);
  });

  it("no match for different names", () => {
    expect(fuzzyMatch("Hotel Wailea", "Deer Valley")).toBe(false);
  });

  it("case insensitive", () => {
    expect(fuzzyMatch("DEER VALLEY", "deer valley")).toBe(true);
  });
});

// ─── Email domain matching ──────────────────────────────

describe("Email domain matching", () => {
  function extractDomain(email: string | null): string | null {
    if (!email) return null;
    const domain = email.split("@")[1]?.toLowerCase();
    if (!domain) return null;
    const generic = ["gmail.com", "yahoo.com", "hotmail.com", "icloud.com", "me.com", "outlook.com"];
    return generic.includes(domain) ? null : domain;
  }

  it("extracts corporate domain", () => {
    expect(extractDomain("lbutler@deervalley.com")).toBe("deervalley.com");
  });

  it("ignores gmail", () => {
    expect(extractDomain("person@gmail.com")).toBeNull();
  });

  it("ignores icloud", () => {
    expect(extractDomain("person@icloud.com")).toBeNull();
  });

  it("handles null email", () => {
    expect(extractDomain(null)).toBeNull();
  });

  it("handles missing domain", () => {
    expect(extractDomain("nodomain")).toBeNull();
  });
});
