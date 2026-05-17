import { describe, it, expect } from "vitest";

// Pure logic test for pricing resolution strategy
// This mirrors what resolvePrice() does without hitting the DB

interface ProductPricing {
  baseCost: number;
  basePrice: number;
}

interface ClientPricingOverride {
  customPrice: number;
  customCost: number | null;
}

function resolveUnitPrice(
  product: ProductPricing | null,
  clientOverride: ClientPricingOverride | null,
  manualPrice: number | null
): number {
  // Manual override wins
  if (manualPrice !== null) return manualPrice;
  // Client-specific pricing next
  if (clientOverride) return clientOverride.customPrice;
  // Product base price last
  if (product) return product.basePrice;
  return 0;
}

function resolveUnitCost(
  product: ProductPricing | null,
  clientOverride: ClientPricingOverride | null,
  manualCost: number | null
): number {
  if (manualCost !== null) return manualCost;
  if (clientOverride?.customCost !== null && clientOverride?.customCost !== undefined) {
    return clientOverride.customCost;
  }
  if (product) return product.baseCost;
  return 0;
}

describe("Pricing resolution", () => {
  const product: ProductPricing = { baseCost: 15, basePrice: 45 };
  const clientOverride: ClientPricingOverride = {
    customPrice: 40,
    customCost: 12,
  };

  describe("resolveUnitPrice", () => {
    it("uses product base price when no overrides", () => {
      expect(resolveUnitPrice(product, null, null)).toBe(45);
    });

    it("uses client override when it exists", () => {
      expect(resolveUnitPrice(product, clientOverride, null)).toBe(40);
    });

    it("uses manual override when provided", () => {
      expect(resolveUnitPrice(product, clientOverride, 35)).toBe(35);
    });

    it("returns 0 when no product and no overrides", () => {
      expect(resolveUnitPrice(null, null, null)).toBe(0);
    });

    it("client override takes precedence over product base", () => {
      const cheaperOverride = { customPrice: 30, customCost: null };
      expect(resolveUnitPrice(product, cheaperOverride, null)).toBe(30);
    });

    it("manual override takes precedence over everything", () => {
      expect(resolveUnitPrice(product, clientOverride, 99)).toBe(99);
    });
  });

  describe("resolveUnitCost", () => {
    it("uses product base cost when no overrides", () => {
      expect(resolveUnitCost(product, null, null)).toBe(15);
    });

    it("uses client override cost when it exists", () => {
      expect(resolveUnitCost(product, clientOverride, null)).toBe(12);
    });

    it("falls back to product cost when client override cost is null", () => {
      const priceOnlyOverride = { customPrice: 40, customCost: null };
      expect(resolveUnitCost(product, priceOnlyOverride, null)).toBe(15);
    });

    it("uses manual cost when provided", () => {
      expect(resolveUnitCost(product, clientOverride, 10)).toBe(10);
    });

    it("returns 0 when no product and no overrides", () => {
      expect(resolveUnitCost(null, null, null)).toBe(0);
    });
  });
});
