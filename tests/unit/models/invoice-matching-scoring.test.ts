import { describe, it, expect } from "vitest";
import { scoreName, isGenericDomain } from "@/lib/customer-matching";

// ─── Invoice Matching Scoring Logic ────────────────────
// Tests the scoring algorithm used in suggested-invoices to rank
// QB invoices by how likely they match an order.

describe("Invoice match scoring", () => {
  // Mirrors the scoring logic in suggested-invoices/route.ts
  function scoreInvoice(params: {
    clientName: string;
    clientDomain: string;
    orderTotal: number;
    orderDate: Date;
    invCustomer: string;
    invDomain: string;
    invAmount: number;
    invDate: Date | null;
  }): { score: number; reasons: string[] } {
    const { clientName, clientDomain, orderTotal, orderDate, invCustomer, invDomain, invAmount, invDate } = params;
    let score = 0;
    const reasons: string[] = [];

    // Name match — scored word overlap
    if (invCustomer && clientName) {
      if (invCustomer.toLowerCase() === clientName.toLowerCase()) {
        score += 50;
        reasons.push("Exact client name match");
      } else {
        const nameScore = scoreName(clientName, invCustomer);
        if (nameScore >= 0.8) {
          score += 40;
          reasons.push("Strong client name match");
        } else if (nameScore >= 0.5) {
          score += 25;
          reasons.push("Partial client name match");
        }
      }
    }

    // Email domain match — skip generic domains
    if (clientDomain && invDomain && clientDomain === invDomain && !isGenericDomain(clientDomain)) {
      score += 25;
      reasons.push("Email domain match");
    }

    // Amount match
    const amountDiff = Math.abs(invAmount - orderTotal);
    if (amountDiff < 1) {
      score += 40;
      reasons.push("Exact amount match");
    } else if (amountDiff < 100) {
      score += 20;
      reasons.push("Amount close");
    } else if (amountDiff < 500) {
      score += 5;
      reasons.push("Amount somewhat close");
    }

    // Date proximity
    if (invDate) {
      const dateDiffDays = Math.round(Math.abs(invDate.getTime() - orderDate.getTime()) / (1000 * 60 * 60 * 24));
      if (dateDiffDays < 30) {
        score += 15;
        reasons.push(`${dateDiffDays} days apart`);
      } else if (dateDiffDays < 90) {
        score += 5;
        reasons.push(`${dateDiffDays} days apart`);
      }
    }

    return { score, reasons };
  }

  // Use different amounts to avoid accidental "exact amount match" (+40) when both are 0
  // orderTotal=9999 and invAmount=1 ensures amount never matches

  // ── Name Matching ──

  it("exact name match scores 50", () => {
    const { score } = scoreInvoice({
      clientName: "Brush Creek Ranch", clientDomain: "", orderTotal: 9999, orderDate: new Date(),
      invCustomer: "Brush Creek Ranch", invDomain: "", invAmount: 1, invDate: null,
    });
    expect(score).toBe(50);
  });

  it("exact name match is case-insensitive", () => {
    const { score } = scoreInvoice({
      clientName: "brush creek ranch", clientDomain: "", orderTotal: 9999, orderDate: new Date(),
      invCustomer: "Brush Creek Ranch", invDomain: "", invAmount: 1, invDate: null,
    });
    expect(score).toBe(50);
  });

  it("strong name overlap (>= 0.8) scores 40", () => {
    const { score, reasons } = scoreInvoice({
      clientName: "Brush Creek", clientDomain: "", orderTotal: 9999, orderDate: new Date(),
      invCustomer: "Brush Creek Ranch", invDomain: "", invAmount: 1, invDate: null,
    });
    expect(score).toBe(40);
    expect(reasons).toContain("Strong client name match");
  });

  it("partial name overlap (>= 0.5) scores 25", () => {
    const nameScore = scoreName("Deer Valley", "Deer Valley Resort Spa");
    expect(nameScore).toBeGreaterThanOrEqual(0.5);
    expect(nameScore).toBeLessThan(0.8);

    const { score } = scoreInvoice({
      clientName: "Deer Valley", clientDomain: "", orderTotal: 9999, orderDate: new Date(),
      invCustomer: "Deer Valley Resort Spa", invDomain: "", invAmount: 1, invDate: null,
    });
    expect(score).toBe(25);
  });

  it("does NOT match unrelated names (single word overlap)", () => {
    const { score } = scoreInvoice({
      clientName: "Creek Hotel", clientDomain: "", orderTotal: 9999, orderDate: new Date(),
      invCustomer: "Brush Creek Ranch", invDomain: "", invAmount: 1, invDate: null,
    });
    expect(score).toBe(0);
  });

  // ── Email Domain Matching ──

  it("matching company domain scores 25", () => {
    const { score, reasons } = scoreInvoice({
      clientName: "", clientDomain: "brushcreekranch.com", orderTotal: 9999, orderDate: new Date(),
      invCustomer: "", invDomain: "brushcreekranch.com", invAmount: 1, invDate: null,
    });
    expect(score).toBe(25);
    expect(reasons).toContain("Email domain match");
  });

  it("does NOT match on gmail.com", () => {
    const { score } = scoreInvoice({
      clientName: "", clientDomain: "gmail.com", orderTotal: 9999, orderDate: new Date(),
      invCustomer: "", invDomain: "gmail.com", invAmount: 1, invDate: null,
    });
    expect(score).toBe(0);
  });

  it("does NOT match on yahoo.com", () => {
    const { score } = scoreInvoice({
      clientName: "", clientDomain: "yahoo.com", orderTotal: 9999, orderDate: new Date(),
      invCustomer: "", invDomain: "yahoo.com", invAmount: 1, invDate: null,
    });
    expect(score).toBe(0);
  });

  it("does NOT match different company domains", () => {
    const { score } = scoreInvoice({
      clientName: "", clientDomain: "brushcreekranch.com", orderTotal: 9999, orderDate: new Date(),
      invCustomer: "", invDomain: "deervalley.com", invAmount: 1, invDate: null,
    });
    expect(score).toBe(0);
  });

  // ── Amount Matching ──

  it("exact amount (< $1 diff) scores 40", () => {
    const { score } = scoreInvoice({
      clientName: "", clientDomain: "", orderTotal: 3500, orderDate: new Date(),
      invCustomer: "", invDomain: "", invAmount: 3500, invDate: null,
    });
    expect(score).toBe(40);
  });

  it("close amount (< $100 diff) scores 20", () => {
    const { score } = scoreInvoice({
      clientName: "", clientDomain: "", orderTotal: 3500, orderDate: new Date(),
      invCustomer: "", invDomain: "", invAmount: 3450, invDate: null,
    });
    expect(score).toBe(20);
  });

  it("somewhat close amount (< $500 diff) scores 5", () => {
    const { score } = scoreInvoice({
      clientName: "", clientDomain: "", orderTotal: 3500, orderDate: new Date(),
      invCustomer: "", invDomain: "", invAmount: 3100, invDate: null,
    });
    expect(score).toBe(5);
  });

  it("large amount difference scores 0", () => {
    const { score } = scoreInvoice({
      clientName: "", clientDomain: "", orderTotal: 3500, orderDate: new Date(),
      invCustomer: "", invDomain: "", invAmount: 100, invDate: null,
    });
    expect(score).toBe(0);
  });

  // ── Date Proximity ──

  it("< 30 days apart scores 15", () => {
    const orderDate = new Date("2026-03-01");
    const invDate = new Date("2026-03-15");
    const { score } = scoreInvoice({
      clientName: "", clientDomain: "", orderTotal: 9999, orderDate,
      invCustomer: "", invDomain: "", invAmount: 1, invDate,
    });
    expect(score).toBe(15);
  });

  it("< 90 days apart scores 5", () => {
    const orderDate = new Date("2026-01-01");
    const invDate = new Date("2026-03-01");
    const { score } = scoreInvoice({
      clientName: "", clientDomain: "", orderTotal: 9999, orderDate,
      invCustomer: "", invDomain: "", invAmount: 1, invDate,
    });
    expect(score).toBe(5);
  });

  it("> 90 days apart scores 0", () => {
    const orderDate = new Date("2025-01-01");
    const invDate = new Date("2026-01-01");
    const { score } = scoreInvoice({
      clientName: "", clientDomain: "", orderTotal: 9999, orderDate,
      invCustomer: "", invDomain: "", invAmount: 1, invDate,
    });
    expect(score).toBe(0);
  });

  // ── Combined Scoring ──

  it("perfect match: name + domain + amount + date = max score", () => {
    const date = new Date("2026-03-15");
    const { score } = scoreInvoice({
      clientName: "Brush Creek Ranch", clientDomain: "brushcreekranch.com", orderTotal: 3500, orderDate: date,
      invCustomer: "Brush Creek Ranch", invDomain: "brushcreekranch.com", invAmount: 3500, invDate: date,
    });
    // 50 (name) + 25 (domain) + 40 (amount) + 15 (date) = 130
    expect(score).toBe(130);
  });

  it("domain match rescues a name mismatch", () => {
    const { score, reasons } = scoreInvoice({
      clientName: "BCR Group", clientDomain: "brushcreekranch.com", orderTotal: 3500, orderDate: new Date(),
      invCustomer: "Brush Creek Ranch", invDomain: "brushcreekranch.com", invAmount: 3500, invDate: null,
    });
    expect(score).toBeGreaterThanOrEqual(65); // domain(25) + amount(40)
    expect(reasons).toContain("Email domain match");
  });

  it("zero score when nothing matches", () => {
    const { score } = scoreInvoice({
      clientName: "Xylophone Corp", clientDomain: "xylophone.com", orderTotal: 50000, orderDate: new Date("2025-01-01"),
      invCustomer: "Zebra Inc", invDomain: "zebra.com", invAmount: 100, invDate: new Date("2026-12-01"),
    });
    expect(score).toBe(0);
  });
});

// ─── Manual Invoice Number Search ──────────────────────
// The manual search must find invoices even if their match score is 0.

describe("Manual invoice number lookup", () => {
  function findByDocNumber(params: {
    input: string;
    suggestedInvoices: Array<{ docNumber: string | null; qbInvoiceId: string }>;
    allByDocNumber: Record<string, { qbInvoiceId: string; docNumber: string }>;
  }): string | null {
    const trimmed = params.input.trim();

    // First check suggestions
    const fromSuggestions = params.suggestedInvoices.find((inv) => inv.docNumber === trimmed);
    if (fromSuggestions) return fromSuggestions.qbInvoiceId;

    // Then check ALL available invoices
    const fromAll = params.allByDocNumber[trimmed];
    if (fromAll) return fromAll.qbInvoiceId;

    return null;
  }

  it("finds invoice in suggestions", () => {
    const result = findByDocNumber({
      input: "1042",
      suggestedInvoices: [{ docNumber: "1042", qbInvoiceId: "qb-123" }],
      allByDocNumber: { "1042": { qbInvoiceId: "qb-123", docNumber: "1042" } },
    });
    expect(result).toBe("qb-123");
  });

  it("finds invoice NOT in suggestions (score was 0) via allByDocNumber", () => {
    const result = findByDocNumber({
      input: "1042",
      suggestedInvoices: [], // not in suggestions
      allByDocNumber: { "1042": { qbInvoiceId: "qb-456", docNumber: "1042" } },
    });
    expect(result).toBe("qb-456");
  });

  it("returns null when invoice doesn't exist at all", () => {
    const result = findByDocNumber({
      input: "9999",
      suggestedInvoices: [],
      allByDocNumber: {},
    });
    expect(result).toBeNull();
  });

  it("trims whitespace from input", () => {
    const result = findByDocNumber({
      input: "  1042  ",
      suggestedInvoices: [],
      allByDocNumber: { "1042": { qbInvoiceId: "qb-123", docNumber: "1042" } },
    });
    expect(result).toBe("qb-123");
  });

  it("exact match only — no partial matching", () => {
    const result = findByDocNumber({
      input: "104",
      suggestedInvoices: [],
      allByDocNumber: { "1042": { qbInvoiceId: "qb-123", docNumber: "1042" } },
    });
    expect(result).toBeNull();
  });
});

// ─── allByDocNumber Construction ───────────────────────
// Tests that the doc number lookup is built correctly from available invoices.

describe("allByDocNumber construction", () => {
  function buildDocNumberLookup(invoices: Array<{ Id: string; DocNumber?: string }>) {
    const lookup: Record<string, { qbInvoiceId: string; docNumber: string }> = {};
    for (const inv of invoices) {
      if (inv.DocNumber) {
        lookup[inv.DocNumber] = { qbInvoiceId: inv.Id, docNumber: inv.DocNumber };
      }
    }
    return lookup;
  }

  it("builds lookup from invoices with doc numbers", () => {
    const lookup = buildDocNumberLookup([
      { Id: "1", DocNumber: "1042" },
      { Id: "2", DocNumber: "1043" },
    ]);
    expect(lookup["1042"]).toEqual({ qbInvoiceId: "1", docNumber: "1042" });
    expect(lookup["1043"]).toEqual({ qbInvoiceId: "2", docNumber: "1043" });
  });

  it("skips invoices without doc numbers", () => {
    const lookup = buildDocNumberLookup([
      { Id: "1", DocNumber: "1042" },
      { Id: "2" }, // no DocNumber
    ]);
    expect(Object.keys(lookup)).toHaveLength(1);
  });

  it("returns empty object for empty list", () => {
    expect(buildDocNumberLookup([])).toEqual({});
  });
});
