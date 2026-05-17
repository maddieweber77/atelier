import { describe, it, expect } from "vitest";
import { searchInvoices, type SearchableInvoice } from "@/lib/invoice-search";

function makeInvoice(overrides: Partial<SearchableInvoice> = {}): SearchableInvoice {
  return {
    qbInvoiceId: "qb-1",
    docNumber: "1001",
    customerName: "Brush Creek Ranch",
    customerEmail: "orders@brushcreekranch.com",
    amount: 5000,
    balance: 0,
    isPaid: true,
    txnDate: "2026-03-01",
    dueDate: "2026-03-31",
    emailStatus: "SENT",
    shipAddr: null,
    qbLineItems: [],
    memo: null,
    createdTime: null,
    lastUpdated: null,
    ...overrides,
  };
}

const sampleInvoices: SearchableInvoice[] = [
  makeInvoice({ qbInvoiceId: "1", docNumber: "1001", customerName: "Brush Creek Ranch", customerEmail: "orders@brushcreekranch.com" }),
  makeInvoice({ qbInvoiceId: "2", docNumber: "1002", customerName: "Deer Valley Resort", customerEmail: "purchasing@deervalley.com" }),
  makeInvoice({ qbInvoiceId: "3", docNumber: "1003", customerName: "Gasparilla Inn", customerEmail: "info@gasparillainn.com" }),
  makeInvoice({ qbInvoiceId: "4", docNumber: "1004", customerName: "The Greenbrier", customerEmail: "jane@gmail.com" }),
  makeInvoice({ qbInvoiceId: "5", docNumber: "1005", customerName: "Sea Island Resort", customerEmail: null }),
  makeInvoice({ qbInvoiceId: "6", docNumber: null, customerName: null, customerEmail: null }),
];

describe("searchInvoices", () => {
  describe("customer name matching", () => {
    it("matches by full customer name", () => {
      const results = searchInvoices(sampleInvoices, "Brush Creek Ranch");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("1");
    });

    it("matches by partial customer name", () => {
      const results = searchInvoices(sampleInvoices, "brush");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("1");
    });

    it("matches case-insensitively", () => {
      const results = searchInvoices(sampleInvoices, "DEER VALLEY");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("2");
    });

    it("matches single word in name", () => {
      const results = searchInvoices(sampleInvoices, "gasparilla");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("3");
    });

    it("matches 'resort' across multiple invoices", () => {
      const results = searchInvoices(sampleInvoices, "resort");
      expect(results).toHaveLength(2); // Deer Valley Resort + Sea Island Resort
      const ids = results.map((r) => r.qbInvoiceId);
      expect(ids).toContain("2");
      expect(ids).toContain("5");
    });
  });

  describe("email matching", () => {
    it("matches by full email address", () => {
      const results = searchInvoices(sampleInvoices, "orders@brushcreekranch.com");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("1");
    });

    it("matches by email username part", () => {
      const results = searchInvoices(sampleInvoices, "purchasing@");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("2");
    });

    it("matches by email address substring", () => {
      const results = searchInvoices(sampleInvoices, "jane@gmail");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("4");
    });
  });

  describe("domain matching", () => {
    it("matches by email domain", () => {
      const results = searchInvoices(sampleInvoices, "brushcreekranch.com");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("1");
    });

    it("matches by partial domain", () => {
      const results = searchInvoices(sampleInvoices, "deervalley");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("2");
    });

    it("matches domain even without full domain suffix", () => {
      const results = searchInvoices(sampleInvoices, "gasparillainn");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("3");
    });
  });

  describe("invoice number matching", () => {
    it("matches by exact invoice number", () => {
      const results = searchInvoices(sampleInvoices, "1001");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("1");
    });

    it("matches by partial invoice number", () => {
      const results = searchInvoices(sampleInvoices, "100");
      expect(results).toHaveLength(5); // 1001-1005
    });
  });

  describe("edge cases", () => {
    it("returns empty array for empty query", () => {
      expect(searchInvoices(sampleInvoices, "")).toEqual([]);
    });

    it("returns empty array for whitespace-only query", () => {
      expect(searchInvoices(sampleInvoices, "   ")).toEqual([]);
    });

    it("returns empty array when no matches", () => {
      expect(searchInvoices(sampleInvoices, "xyznomatch")).toEqual([]);
    });

    it("handles empty invoice list", () => {
      expect(searchInvoices([], "brush")).toEqual([]);
    });

    it("handles invoices with null name, email, and docNumber", () => {
      const results = searchInvoices(sampleInvoices, "anything");
      // Invoice 6 has all nulls — should not crash, just not match
      expect(results.find((r) => r.qbInvoiceId === "6")).toBeUndefined();
    });

    it("handles invoice with null email gracefully", () => {
      // Sea Island has null email — searching for its name should still work
      const results = searchInvoices(sampleInvoices, "sea island");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("5");
    });

    it("trims whitespace from query", () => {
      const results = searchInvoices(sampleInvoices, "  brush  ");
      expect(results).toHaveLength(1);
    });
  });

  describe("multi-field matching (same invoice matches on multiple fields)", () => {
    it("name and domain both match — invoice appears once", () => {
      // Searching "brushcreek" matches both name ("Brush Creek Ranch") and domain ("brushcreekranch.com")
      const results = searchInvoices(sampleInvoices, "brushcreek");
      expect(results).toHaveLength(1);
      expect(results[0].qbInvoiceId).toBe("1");
    });
  });
});

describe("Invoice search integration scenarios", () => {
  it("finds invoice by company domain when name doesn't match exactly", () => {
    const invoices = [
      makeInvoice({ qbInvoiceId: "1", customerName: "BCR Properties LLC", customerEmail: "ap@brushcreekranch.com" }),
    ];
    // Name is different but domain matches
    const results = searchInvoices(invoices, "brushcreek");
    expect(results).toHaveLength(1);
  });

  it("finds invoice by contact name when email is generic", () => {
    const invoices = [
      makeInvoice({ qbInvoiceId: "1", customerName: "Jane Smith - Deer Valley", customerEmail: "jane@gmail.com" }),
    ];
    const results = searchInvoices(invoices, "deer valley");
    expect(results).toHaveLength(1);
  });

  it("search results don't include duplicates", () => {
    const invoices = [
      makeInvoice({ qbInvoiceId: "1", customerName: "Test Corp", customerEmail: "test@testcorp.com" }),
    ];
    // "test" matches both name and email — should only appear once
    const results = searchInvoices(invoices, "test");
    expect(results).toHaveLength(1);
  });

  it("handles large invoice lists efficiently", () => {
    const manyInvoices = Array.from({ length: 500 }, (_, i) =>
      makeInvoice({ qbInvoiceId: `inv-${i}`, customerName: `Customer ${i}`, docNumber: `${2000 + i}` })
    );
    const start = performance.now();
    const results = searchInvoices(manyInvoices, "Customer 42");
    const elapsed = performance.now() - start;
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(elapsed).toBeLessThan(100); // Should be well under 100ms
  });
});
