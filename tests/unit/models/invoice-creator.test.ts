import { describe, it, expect } from "vitest";

// ─── QB Item Mapping ─────────────────────────────────────

describe("QB item mapping", () => {
  const QB_ITEMS: Record<string, Record<string, string>> = {
    short: { XS: "5", S: "8", M: "9", L: "10", XL: "11", XXL: "12" },
    long: { XS: "6", S: "13", M: "14", L: "15", XL: "16", XXL: "17" },
    sweater: { _any: "18" },
    services: { _any: "1" },
  };

  function mapToQBItem(productType: string, size: string): { itemId: string; itemName: string } | null {
    const type = productType.toLowerCase();
    let category: string | null = null;

    if (type.includes("short") || (type.includes("pajama") && !type.includes("long"))) category = "short";
    else if (type.includes("long")) category = "long";
    else if (type.includes("sweater") || type.includes("crewneck")) category = "sweater";
    else if (type.includes("label") || type.includes("service") || type.includes("fee")) category = "services";

    if (!category) return null;

    const sizeMap = QB_ITEMS[category];
    const normalizedSize = size.toUpperCase().trim();
    const itemId = sizeMap[normalizedSize] || sizeMap["_any"];

    if (!itemId) return null;

    const itemName = category === "services" ? "Services" :
      category === "sweater" ? "Sweaters" :
        `${category === "short" ? "Short" : "Long"} Set - ${normalizedSize}`;

    return { itemId, itemName };
  }

  it("maps short sleeve XS correctly", () => {
    const result = mapToQBItem("Women Short Sleeve Pajama Set", "XS");
    expect(result).toEqual({ itemId: "5", itemName: "Short Set - XS" });
  });

  it("maps short sleeve XXL correctly", () => {
    const result = mapToQBItem("Short Sleeve Set", "XXL");
    expect(result).toEqual({ itemId: "12", itemName: "Short Set - XXL" });
  });

  it("maps long sleeve M correctly", () => {
    const result = mapToQBItem("Long Sleeve Pajama Set", "M");
    expect(result).toEqual({ itemId: "14", itemName: "Long Set - M" });
  });

  it("maps sweater to single item", () => {
    const result = mapToQBItem("Embroidery Sweater", "L");
    expect(result).toEqual({ itemId: "18", itemName: "Sweaters" });
  });

  it("maps service/fee items", () => {
    const result = mapToQBItem("Private Label Fee", "");
    expect(result).toEqual({ itemId: "1", itemName: "Services" });
  });

  it("defaults pajama without long/short to short", () => {
    const result = mapToQBItem("Pajama Set", "S");
    expect(result).toEqual({ itemId: "8", itemName: "Short Set - S" });
  });

  it("returns null for unknown product type", () => {
    expect(mapToQBItem("Random Widget", "M")).toBeNull();
  });

  it("returns null for unknown size on sized items", () => {
    expect(mapToQBItem("Short Set", "XXXL")).toBeNull();
  });
});

// ─── Parsed Invoice Validation ───────────────────────────

describe("Parsed invoice validation", () => {
  interface ParsedLineItem {
    description: string;
    productType: string;
    size: string;
    quantity: number;
    unitPrice: number;
    confidence: "high" | "medium" | "low";
  }

  interface ParsedInvoice {
    customerName: string;
    customerEmail: string | null;
    shippingAddress: string | null;
    lineItems: ParsedLineItem[];
    notes: string | null;
    warnings: string[];
  }

  function validateInvoice(invoice: ParsedInvoice): string[] {
    const errors: string[] = [];

    if (!invoice.customerName?.trim()) errors.push("Customer name is required");
    if (invoice.lineItems.length === 0) errors.push("At least one line item is required");

    for (const item of invoice.lineItems) {
      if (item.quantity <= 0) errors.push(`Invalid quantity for ${item.description}: ${item.quantity}`);
      if (item.unitPrice < 0) errors.push(`Invalid price for ${item.description}: ${item.unitPrice}`);
      if (!item.productType) errors.push(`Missing product type for ${item.description}`);
    }

    const totalQty = invoice.lineItems.reduce((sum, i) => sum + i.quantity, 0);
    if (totalQty === 0) errors.push("Total quantity is zero");

    return errors;
  }

  it("validates a correct invoice", () => {
    const invoice: ParsedInvoice = {
      customerName: "Brush Creek Ranch",
      customerEmail: "cara@brushcreekranch.com",
      shippingAddress: "66 Brush Creek Ranch Road, Saratoga, WY 82331",
      lineItems: [
        { description: "Short Set XS", productType: "short", size: "XS", quantity: 8, unitPrice: 70, confidence: "high" },
        { description: "Short Set S", productType: "short", size: "S", quantity: 10, unitPrice: 70, confidence: "high" },
      ],
      notes: null,
      warnings: [],
    };
    expect(validateInvoice(invoice)).toEqual([]);
  });

  it("rejects missing customer name", () => {
    const errors = validateInvoice({
      customerName: "", customerEmail: null, shippingAddress: null,
      lineItems: [{ description: "PJ", productType: "short", size: "S", quantity: 10, unitPrice: 70, confidence: "high" }],
      notes: null, warnings: [],
    });
    expect(errors).toContain("Customer name is required");
  });

  it("rejects empty line items", () => {
    const errors = validateInvoice({
      customerName: "Test", customerEmail: null, shippingAddress: null,
      lineItems: [], notes: null, warnings: [],
    });
    expect(errors).toContain("At least one line item is required");
  });

  it("rejects zero quantity", () => {
    const errors = validateInvoice({
      customerName: "Test", customerEmail: null, shippingAddress: null,
      lineItems: [{ description: "PJ", productType: "short", size: "S", quantity: 0, unitPrice: 70, confidence: "high" }],
      notes: null, warnings: [],
    });
    expect(errors.some((e) => e.includes("Invalid quantity"))).toBe(true);
  });

  it("rejects negative price", () => {
    const errors = validateInvoice({
      customerName: "Test", customerEmail: null, shippingAddress: null,
      lineItems: [{ description: "PJ", productType: "short", size: "S", quantity: 5, unitPrice: -10, confidence: "high" }],
      notes: null, warnings: [],
    });
    expect(errors.some((e) => e.includes("Invalid price"))).toBe(true);
  });
});

// ─── Customer Matching ───────────────────────────────────

describe("QB customer matching", () => {
  const customers = [
    { id: "80", name: "Sam Hansen" },
    { id: "84", name: "Brush Creek Ranch" },
    { id: "42", name: "Deer Valley" },
  ];

  function findCustomer(name: string): { id: string; name: string; confidence: "exact" | "fuzzy" | "none" } {
    const lower = name.toLowerCase();

    // Exact match
    const exact = customers.find((c) => c.name.toLowerCase() === lower);
    if (exact) return { ...exact, confidence: "exact" };

    // Fuzzy match
    const fuzzy = customers.find((c) =>
      c.name.toLowerCase().includes(lower) || lower.includes(c.name.toLowerCase())
    );
    if (fuzzy) return { ...fuzzy, confidence: "fuzzy" };

    return { id: "", name: "", confidence: "none" };
  }

  it("finds exact match", () => {
    const result = findCustomer("Brush Creek Ranch");
    expect(result.confidence).toBe("exact");
    expect(result.id).toBe("84");
  });

  it("finds fuzzy match", () => {
    const result = findCustomer("Deer Valley Resort");
    expect(result.confidence).toBe("fuzzy");
    expect(result.id).toBe("42");
  });

  it("returns none for unknown customer", () => {
    const result = findCustomer("Random Company");
    expect(result.confidence).toBe("none");
  });

  it("case insensitive", () => {
    const result = findCustomer("brush creek ranch");
    expect(result.confidence).toBe("exact");
  });
});

// ─── Invoice Total Calculation ───────────────────────────

describe("Invoice total calculation", () => {
  it("calculates correct total from line items", () => {
    const items = [
      { qty: 8, price: 70 },
      { qty: 10, price: 70 },
      { qty: 12, price: 70 },
      { qty: 10, price: 70 },
      { qty: 8, price: 70 },
      { qty: 2, price: 70 },
      { qty: 1, price: 100 }, // label fee
    ];
    const total = items.reduce((sum, i) => sum + i.qty * i.price, 0);
    expect(total).toBe(3600); // 50 * 70 + 100
  });

  it("handles zero-price items", () => {
    const items = [{ qty: 50, price: 70 }, { qty: 1, price: 0 }];
    const total = items.reduce((sum, i) => sum + i.qty * i.price, 0);
    expect(total).toBe(3500);
  });
});

// ─── Flagging Uncertain Fields ───────────────────────────

describe("Uncertainty flagging", () => {
  interface FieldFlag {
    field: string;
    value: unknown;
    reason: string;
    severity: "error" | "warning" | "info";
  }

  function flagUncertainFields(parsed: {
    customerName: string;
    customerMatch: "exact" | "fuzzy" | "none";
    lineItems: Array<{ productType: string; size: string; quantity: number; unitPrice: number; qbItemId: string | null }>;
  }): FieldFlag[] {
    const flags: FieldFlag[] = [];

    if (parsed.customerMatch === "none") {
      flags.push({ field: "customerName", value: parsed.customerName, reason: "Customer not found in QuickBooks — will create new", severity: "warning" });
    } else if (parsed.customerMatch === "fuzzy") {
      flags.push({ field: "customerName", value: parsed.customerName, reason: "Fuzzy match — verify this is correct", severity: "info" });
    }

    for (const item of parsed.lineItems) {
      if (!item.qbItemId) {
        flags.push({ field: "lineItem", value: `${item.productType} ${item.size}`, reason: "No matching QB item — will use generic Services", severity: "warning" });
      }
      if (item.unitPrice === 0) {
        flags.push({ field: "unitPrice", value: item.unitPrice, reason: "Price is $0 — is this intentional?", severity: "warning" });
      }
      if (item.unitPrice !== 70 && item.unitPrice !== 80 && item.unitPrice !== 85 && item.unitPrice !== 100 && item.unitPrice !== 50) {
        flags.push({ field: "unitPrice", value: item.unitPrice, reason: `Non-standard price $${item.unitPrice} — standard is $70 (PJs), $80-85 (sweaters)`, severity: "info" });
      }
    }

    return flags;
  }

  it("flags unknown customer", () => {
    const flags = flagUncertainFields({
      customerName: "Unknown Corp", customerMatch: "none",
      lineItems: [{ productType: "short", size: "S", quantity: 10, unitPrice: 70, qbItemId: "8" }],
    });
    expect(flags.some((f) => f.field === "customerName" && f.severity === "warning")).toBe(true);
  });

  it("flags fuzzy customer match", () => {
    const flags = flagUncertainFields({
      customerName: "Deer Valley Resort", customerMatch: "fuzzy",
      lineItems: [{ productType: "short", size: "S", quantity: 10, unitPrice: 70, qbItemId: "8" }],
    });
    expect(flags.some((f) => f.field === "customerName" && f.severity === "info")).toBe(true);
  });

  it("flags unmapped QB item", () => {
    const flags = flagUncertainFields({
      customerName: "Test", customerMatch: "exact",
      lineItems: [{ productType: "unknown", size: "M", quantity: 5, unitPrice: 70, qbItemId: null }],
    });
    expect(flags.some((f) => f.field === "lineItem")).toBe(true);
  });

  it("flags $0 price", () => {
    const flags = flagUncertainFields({
      customerName: "Test", customerMatch: "exact",
      lineItems: [{ productType: "short", size: "S", quantity: 10, unitPrice: 0, qbItemId: "8" }],
    });
    expect(flags.some((f) => f.field === "unitPrice" && f.reason.includes("$0"))).toBe(true);
  });

  it("flags non-standard price", () => {
    const flags = flagUncertainFields({
      customerName: "Test", customerMatch: "exact",
      lineItems: [{ productType: "short", size: "S", quantity: 10, unitPrice: 55, qbItemId: "8" }],
    });
    expect(flags.some((f) => f.reason.includes("Non-standard"))).toBe(true);
  });

  it("no flags for perfect input", () => {
    const flags = flagUncertainFields({
      customerName: "Test", customerMatch: "exact",
      lineItems: [{ productType: "short", size: "S", quantity: 10, unitPrice: 70, qbItemId: "8" }],
    });
    expect(flags).toHaveLength(0);
  });
});

// ─── QB Invoice Payload: BillAddr + ShipAddr ────────────
// When a shipping address is provided, the QB invoice payload must include
// BOTH BillAddr and ShipAddr so QB doesn't fall back to the customer record's
// stored billing address (which may belong to a different customer).

describe("QB invoice address payload", () => {
  function buildAddressFields(shippingAddress: { line1: string; city: string; state: string; zip: string } | null) {
    if (!shippingAddress) return {};
    const addr = {
      Line1: shippingAddress.line1 || "",
      City: shippingAddress.city || "",
      CountrySubDivisionCode: shippingAddress.state || "",
      PostalCode: shippingAddress.zip || "",
    };
    return { BillAddr: addr, ShipAddr: { ...addr } };
  }

  it("includes both BillAddr and ShipAddr when address is provided", () => {
    const fields = buildAddressFields({ line1: "123 Main St", city: "Charlotte", state: "NC", zip: "28202" });
    expect(fields.BillAddr).toBeDefined();
    expect(fields.ShipAddr).toBeDefined();
  });

  it("sets BillAddr equal to ShipAddr", () => {
    const fields = buildAddressFields({ line1: "123 Main St", city: "Charlotte", state: "NC", zip: "28202" });
    expect(fields.BillAddr).toEqual(fields.ShipAddr);
  });

  it("maps line1 to Line1", () => {
    const fields = buildAddressFields({ line1: "456 Oak Ave", city: "Raleigh", state: "NC", zip: "27601" });
    expect(fields.BillAddr!.Line1).toBe("456 Oak Ave");
    expect(fields.ShipAddr!.Line1).toBe("456 Oak Ave");
  });

  it("maps state to CountrySubDivisionCode", () => {
    const fields = buildAddressFields({ line1: "", city: "", state: "WY", zip: "" });
    expect(fields.BillAddr!.CountrySubDivisionCode).toBe("WY");
  });

  it("returns empty object when address is null", () => {
    const fields = buildAddressFields(null);
    expect(fields).toEqual({});
  });

  it("defaults missing fields to empty string", () => {
    const fields = buildAddressFields({ line1: "", city: "", state: "", zip: "" });
    expect(fields.BillAddr).toEqual({ Line1: "", City: "", CountrySubDivisionCode: "", PostalCode: "" });
  });

  it("handles partial address (only line1)", () => {
    const fields = buildAddressFields({ line1: "PO Box 42", city: "", state: "", zip: "" });
    expect(fields.BillAddr!.Line1).toBe("PO Box 42");
    expect(fields.BillAddr!.City).toBe("");
  });
});

// ─── Text Extraction Patterns ────────────────────────────

describe("Size/quantity extraction from text", () => {
  function extractSizeQty(text: string): Array<{ size: string; qty: number }> {
    const results: Array<{ size: string; qty: number }> = [];
    const patterns = [
      /(?:(\d+)\s*[-–—]\s*(XS|S|M|L|XL|XXL))/gi,        // "8 - XS" or "8-XS"
      /(?:(XS|S|M|L|XL|XXL)\s*[-–—:]\s*(\d+))/gi,        // "XS - 8" or "XS: 8"
      /(?:(XS|S|M|L|XL|XXL)\s*[:(]\s*(\d+))/gi,          // "XS(8)" or "XS: 8"
    ];

    // Try "Size - Qty" pattern (like "XS- 8")
    const pattern1 = /(XS|XXL|XL|S|M|L)\s*[-–—:]\s*(\d+)/gi;
    let match;
    while ((match = pattern1.exec(text)) !== null) {
      results.push({ size: match[1].toUpperCase(), qty: parseInt(match[2], 10) });
    }

    if (results.length > 0) return results;

    // Try "Qty x Size" pattern (like "8 XS")
    const pattern2 = /(\d+)\s*[x×]?\s*(XS|XXL|XL|S|M|L)\b/gi;
    while ((match = pattern2.exec(text)) !== null) {
      results.push({ size: match[2].toUpperCase(), qty: parseInt(match[1], 10) });
    }

    return results;
  }

  it("extracts 'XS- 8' format", () => {
    const result = extractSizeQty("XS- 8\nS- 10\nM- 12");
    expect(result).toEqual([
      { size: "XS", qty: 8 },
      { size: "S", qty: 10 },
      { size: "M", qty: 12 },
    ]);
  });

  it("extracts 'XS: 8' format", () => {
    const result = extractSizeQty("XS: 8, S: 10, M: 12");
    expect(result).toEqual([
      { size: "XS", qty: 8 },
      { size: "S", qty: 10 },
      { size: "M", qty: 12 },
    ]);
  });

  it("extracts full size breakdown", () => {
    const text = "XS- 8\nS- 10\nM- 12\nL- 10\nXL- 8\nXXL- 2";
    const result = extractSizeQty(text);
    expect(result).toHaveLength(6);
    expect(result.reduce((s, r) => s + r.qty, 0)).toBe(50);
  });

  it("handles no matches", () => {
    expect(extractSizeQty("just some random text")).toEqual([]);
  });
});
