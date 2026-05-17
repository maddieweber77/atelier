import { describe, it, expect } from "vitest";

/**
 * Tests for product description standardization on invoice line items.
 * Ensures all descriptions match the QB catalog exactly.
 */

const STANDARD_PRODUCTS = [
  { label: "Short Set - XS", productType: "short_sleeve_pj", size: "XS", qbItemId: "5" },
  { label: "Short Set - S", productType: "short_sleeve_pj", size: "S", qbItemId: "8" },
  { label: "Short Set - M", productType: "short_sleeve_pj", size: "M", qbItemId: "9" },
  { label: "Short Set - L", productType: "short_sleeve_pj", size: "L", qbItemId: "10" },
  { label: "Short Set - XL", productType: "short_sleeve_pj", size: "XL", qbItemId: "11" },
  { label: "Short Set - XXL", productType: "short_sleeve_pj", size: "XXL", qbItemId: "12" },
  { label: "Long Set - XS", productType: "long_sleeve_pj", size: "XS", qbItemId: "6" },
  { label: "Long Set - S", productType: "long_sleeve_pj", size: "S", qbItemId: "13" },
  { label: "Long Set - M", productType: "long_sleeve_pj", size: "M", qbItemId: "14" },
  { label: "Long Set - L", productType: "long_sleeve_pj", size: "L", qbItemId: "15" },
  { label: "Long Set - XL", productType: "long_sleeve_pj", size: "XL", qbItemId: "16" },
  { label: "Long Set - XXL", productType: "long_sleeve_pj", size: "XXL", qbItemId: "17" },
  { label: "Sweaters", productType: "sweater", size: "", qbItemId: "18" },
  { label: "Services", productType: "services", size: "", qbItemId: "1" },
];

function filterProducts(search: string) {
  if (!search.trim()) return STANDARD_PRODUCTS;
  const q = search.toLowerCase();
  return STANDARD_PRODUCTS.filter((p) => p.label.toLowerCase().includes(q));
}

function findBestMatch(freeText: string): typeof STANDARD_PRODUCTS[0] | null {
  const q = freeText.toLowerCase();
  // Exact match
  const exact = STANDARD_PRODUCTS.find((p) => p.label.toLowerCase() === q);
  if (exact) return exact;
  // Contains match
  const contains = STANDARD_PRODUCTS.find((p) => q.includes(p.label.toLowerCase()));
  if (contains) return contains;
  return null;
}

describe("Product standardization", () => {
  describe("Standard product catalog", () => {
    it("has 14 standard products", () => {
      expect(STANDARD_PRODUCTS).toHaveLength(14);
    });

    it("has 6 short sleeve sizes (XS-XXL)", () => {
      const shorts = STANDARD_PRODUCTS.filter((p) => p.productType === "short_sleeve_pj");
      expect(shorts).toHaveLength(6);
    });

    it("has 6 long sleeve sizes (XS-XXL)", () => {
      const longs = STANDARD_PRODUCTS.filter((p) => p.productType === "long_sleeve_pj");
      expect(longs).toHaveLength(6);
    });

    it("has sweaters and services", () => {
      expect(STANDARD_PRODUCTS.find((p) => p.productType === "sweater")).toBeDefined();
      expect(STANDARD_PRODUCTS.find((p) => p.productType === "services")).toBeDefined();
    });

    it("every product has a QB item ID", () => {
      for (const p of STANDARD_PRODUCTS) {
        expect(p.qbItemId).toBeTruthy();
      }
    });

    it("all labels are unique", () => {
      const labels = STANDARD_PRODUCTS.map((p) => p.label);
      expect(new Set(labels).size).toBe(labels.length);
    });
  });

  describe("Product search filtering", () => {
    it("returns all products for empty search", () => {
      expect(filterProducts("")).toHaveLength(14);
      expect(filterProducts("   ")).toHaveLength(14);
    });

    it("filters by 'short' returns 6 short sets", () => {
      expect(filterProducts("short")).toHaveLength(6);
    });

    it("filters by 'long' returns 6 long sets", () => {
      expect(filterProducts("long")).toHaveLength(6);
    });

    it("filters by size 'XS' returns short XS and long XS", () => {
      const results = filterProducts("XS");
      expect(results).toHaveLength(2);
      expect(results.map((r) => r.label)).toContain("Short Set - XS");
      expect(results.map((r) => r.label)).toContain("Long Set - XS");
    });

    it("filters by 'XXL' returns 2 results", () => {
      expect(filterProducts("XXL")).toHaveLength(2);
    });

    it("filters by 'sweater' returns 1 result", () => {
      expect(filterProducts("sweater")).toHaveLength(1);
      expect(filterProducts("sweater")[0].label).toBe("Sweaters");
    });

    it("filters by 'service' returns 1 result", () => {
      expect(filterProducts("service")).toHaveLength(1);
    });

    it("is case insensitive", () => {
      expect(filterProducts("SHORT")).toHaveLength(6);
      expect(filterProducts("Long Set")).toHaveLength(6);
    });

    it("returns empty for no match", () => {
      expect(filterProducts("polo")).toHaveLength(0);
      expect(filterProducts("xyz")).toHaveLength(0);
    });
  });

  describe("Free text to standard product matching", () => {
    it("matches exact label", () => {
      expect(findBestMatch("Short Set - M")?.label).toBe("Short Set - M");
    });

    it("matches case-insensitively", () => {
      expect(findBestMatch("short set - m")?.label).toBe("Short Set - M");
    });

    it("matches when free text contains the standard label", () => {
      expect(findBestMatch("Adult Long Set - XS pajama")?.label).toBe("Long Set - XS");
    });

    it("returns null for completely non-matching text", () => {
      expect(findBestMatch("Custom polo shirt")).toBeNull();
    });
  });

  describe("Standardized description replaces free text", () => {
    interface LineItem {
      description: string;
      productType: string;
      size: string;
      qbItemId: string | null;
    }

    function applyStandardProduct(
      item: LineItem,
      product: typeof STANDARD_PRODUCTS[0]
    ): LineItem {
      return {
        ...item,
        description: product.label,
        productType: product.productType,
        size: product.size,
        qbItemId: product.qbItemId,
      };
    }

    it("replaces free text description with standard label", () => {
      const item = { description: "Adult Long Sleeve Pajama Set - XS", productType: "long_sleeve_pj", size: "XS", qbItemId: null };
      const product = STANDARD_PRODUCTS.find((p) => p.label === "Long Set - XS")!;
      const updated = applyStandardProduct(item, product);
      expect(updated.description).toBe("Long Set - XS");
      expect(updated.qbItemId).toBe("6");
    });

    it("updates QB item ID when product changes", () => {
      const item = { description: "Short Set - M", productType: "short_sleeve_pj", size: "M", qbItemId: "9" };
      const product = STANDARD_PRODUCTS.find((p) => p.label === "Long Set - L")!;
      const updated = applyStandardProduct(item, product);
      expect(updated.description).toBe("Long Set - L");
      expect(updated.qbItemId).toBe("15");
      expect(updated.size).toBe("L");
    });
  });
});
