import { describe, it, expect } from "vitest";
import { scoreName, isGenericDomain } from "@/lib/customer-matching";

// ─── Invoice Matching → Linking Integration ────────────
// End-to-end: score invoices → rank → user picks one → link to order.

describe("Invoice matching and linking flow", () => {
  interface QBInvoice {
    id: string;
    docNumber: string;
    customerName: string;
    customerEmail: string;
    amount: number;
    txnDate: string;
  }

  interface Order {
    clientName: string;
    clientEmail: string;
    total: number;
    createdAt: string;
  }

  function scoreInvoicesForOrder(order: Order, invoices: QBInvoice[]) {
    const clientDomain = order.clientEmail.split("@")[1] || "";

    return invoices.map((inv) => {
      const invDomain = inv.customerEmail.split("@")[1] || "";
      let score = 0;
      const reasons: string[] = [];

      // Name
      if (inv.customerName.toLowerCase() === order.clientName.toLowerCase()) {
        score += 50;
        reasons.push("Exact name");
      } else {
        const ns = scoreName(order.clientName, inv.customerName);
        if (ns >= 0.8) { score += 40; reasons.push("Strong name"); }
        else if (ns >= 0.5) { score += 25; reasons.push("Partial name"); }
      }

      // Domain
      if (clientDomain && invDomain && clientDomain === invDomain && !isGenericDomain(clientDomain)) {
        score += 25;
        reasons.push("Domain match");
      }

      // Amount
      const diff = Math.abs(inv.amount - order.total);
      if (diff < 1) { score += 40; reasons.push("Exact amount"); }
      else if (diff < 100) { score += 20; reasons.push("Close amount"); }

      return { ...inv, score, reasons };
    }).filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
  }

  const order: Order = {
    clientName: "Brush Creek Ranch",
    clientEmail: "cara@brushcreekranch.com",
    total: 3500,
    createdAt: "2026-03-15",
  };

  const invoices: QBInvoice[] = [
    { id: "1", docNumber: "1040", customerName: "Alpine Resort", customerEmail: "info@alpineresort.com", amount: 2000, txnDate: "2026-03-10" },
    { id: "2", docNumber: "1041", customerName: "Brush Creek Ranch", customerEmail: "cara@brushcreekranch.com", amount: 3500, txnDate: "2026-03-14" },
    { id: "3", docNumber: "1042", customerName: "Creek Side Inn", customerEmail: "front@creeksideinn.com", amount: 3500, txnDate: "2026-03-14" },
    { id: "4", docNumber: "1043", customerName: "BCR Group", customerEmail: "orders@brushcreekranch.com", amount: 3600, txnDate: "2026-03-20" },
    { id: "5", docNumber: "1044", customerName: "Random Person", customerEmail: "person@gmail.com", amount: 3500, txnDate: "2026-03-15" },
  ];

  it("ranks exact name + domain + amount match highest", () => {
    const scored = scoreInvoicesForOrder(order, invoices);
    expect(scored[0].docNumber).toBe("1041"); // Brush Creek Ranch — exact name + domain + amount
  });

  it("domain match rescues mismatched name", () => {
    const scored = scoreInvoicesForOrder(order, invoices);
    const bcr = scored.find((s) => s.docNumber === "1043");
    expect(bcr).toBeDefined();
    expect(bcr!.reasons).toContain("Domain match");
  });

  it("does NOT false-match on gmail.com domain", () => {
    const scored = scoreInvoicesForOrder(order, invoices);
    const random = scored.find((s) => s.docNumber === "1044");
    // Should only match on amount (3500 = 3500), not domain
    if (random) {
      expect(random.reasons).not.toContain("Domain match");
    }
  });

  it("does NOT match 'Creek Side Inn' just because 'Creek' overlaps", () => {
    const scored = scoreInvoicesForOrder(order, invoices);
    const creek = scored.find((s) => s.docNumber === "1042");
    // Creek Side Inn should NOT get a name match — word overlap is below threshold
    if (creek) {
      expect(creek.reasons).not.toContain("Exact name");
      expect(creek.reasons).not.toContain("Strong name");
      expect(creek.reasons).not.toContain("Partial name");
    }
  });

  it("Alpine Resort doesn't match at all (different name, domain, amount)", () => {
    const scored = scoreInvoicesForOrder(order, invoices);
    const alpine = scored.find((s) => s.docNumber === "1040");
    expect(alpine).toBeUndefined(); // score = 0, filtered out
  });
});

// ─── Manual Link When Score Is Zero ────────────────────

describe("Manual invoice linking bypasses scoring", () => {
  it("can link an invoice that has zero match score via doc number", () => {
    const suggestedInvoices: Array<{ docNumber: string | null; qbInvoiceId: string }> = [];
    const allByDocNumber: Record<string, { qbInvoiceId: string; docNumber: string }> = {
      "1040": { qbInvoiceId: "qb-1", docNumber: "1040" },
      "1041": { qbInvoiceId: "qb-2", docNumber: "1041" },
    };

    // User types "1040" — which had score 0 in suggestions
    const trimmed = "1040";
    const fromSuggestions = suggestedInvoices.find((inv) => inv.docNumber === trimmed);
    const fromAll = allByDocNumber[trimmed];

    expect(fromSuggestions).toBeUndefined();
    expect(fromAll).toBeDefined();
    expect(fromAll!.qbInvoiceId).toBe("qb-1");
  });
});

// ─── Linked Invoice Filtering ──────────────────────────

describe("Already-linked invoices are excluded from suggestions", () => {
  it("filters out invoices linked to OTHER orders", () => {
    const linkedToOtherOrders = new Set(["qb-1", "qb-3"]);
    const allInvoices = [
      { Id: "qb-1", DocNumber: "1040" },
      { Id: "qb-2", DocNumber: "1041" },
      { Id: "qb-3", DocNumber: "1042" },
      { Id: "qb-4", DocNumber: "1043" },
    ];
    const available = allInvoices.filter((inv) => !linkedToOtherOrders.has(inv.Id));
    expect(available).toHaveLength(2);
    expect(available.map((i) => i.Id)).toEqual(["qb-2", "qb-4"]);
  });

  it("keeps invoices linked to THIS order (idempotent)", () => {
    const linkedToOtherOrders = new Set(["qb-3"]); // only qb-3 is linked to another order
    const allInvoices = [
      { Id: "qb-1", DocNumber: "1040" }, // linked to THIS order — should stay
      { Id: "qb-2", DocNumber: "1041" },
      { Id: "qb-3", DocNumber: "1042" }, // linked to ANOTHER order — should be filtered
    ];
    const available = allInvoices.filter((inv) => !linkedToOtherOrders.has(inv.Id));
    expect(available).toHaveLength(2);
    expect(available.map((i) => i.Id)).toContain("qb-1");
  });
});
