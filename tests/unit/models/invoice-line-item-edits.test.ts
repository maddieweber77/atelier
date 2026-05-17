import { describe, it, expect } from "vitest";
import { mapToQBItem } from "@/lib/invoice-parser";

// ─── Line Item Editing → State Update ──────────────────
// When the user edits a line item in the preview, the change must
// update the React state so it flows through to the create payload.

describe("Line item field editing", () => {
  interface LineItem {
    description: string;
    productType: string;
    size: string;
    quantity: number;
    unitPrice: number;
    qbItemId: string | null;
    qbItemName: string | null;
    confidence: "high" | "medium" | "low";
  }

  // Mirrors updateLineItem() from page.tsx
  function updateLineItem(items: LineItem[], index: number, field: string, value: string | number): LineItem[] {
    return items.map((item, i) => i === index ? { ...item, [field]: value } : item);
  }

  function calcTotal(items: LineItem[]): number {
    return items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
  }

  const baseItem: LineItem = {
    description: "Short Set - M",
    productType: "short_sleeve_pj",
    size: "M",
    quantity: 10,
    unitPrice: 70,
    qbItemId: "9",
    qbItemName: "Short Set - M",
    confidence: "high",
  };

  it("editing quantity updates the item", () => {
    const items = [{ ...baseItem }];
    const updated = updateLineItem(items, 0, "quantity", 20);
    expect(updated[0].quantity).toBe(20);
    expect(updated[0].unitPrice).toBe(70); // unchanged
  });

  it("editing unitPrice updates the item", () => {
    const items = [{ ...baseItem }];
    const updated = updateLineItem(items, 0, "unitPrice", 85);
    expect(updated[0].unitPrice).toBe(85);
    expect(updated[0].quantity).toBe(10); // unchanged
  });

  it("editing description updates the item", () => {
    const items = [{ ...baseItem }];
    const updated = updateLineItem(items, 0, "description", "Custom Label Fee");
    expect(updated[0].description).toBe("Custom Label Fee");
  });

  it("total recalculates after quantity edit", () => {
    const items = [{ ...baseItem, quantity: 10, unitPrice: 70 }];
    const updated = updateLineItem(items, 0, "quantity", 20);
    expect(calcTotal(updated)).toBe(1400); // 20 * 70
  });

  it("total recalculates after price edit", () => {
    const items = [{ ...baseItem, quantity: 10, unitPrice: 70 }];
    const updated = updateLineItem(items, 0, "unitPrice", 100);
    expect(calcTotal(updated)).toBe(1000); // 10 * 100
  });

  it("only the targeted item is changed", () => {
    const items = [
      { ...baseItem, description: "Item A", quantity: 5 },
      { ...baseItem, description: "Item B", quantity: 10 },
    ];
    const updated = updateLineItem(items, 1, "quantity", 20);
    expect(updated[0].quantity).toBe(5); // unchanged
    expect(updated[1].quantity).toBe(20); // changed
  });
});

// ─── Product Selector → Full Item Update ───────────────
// When the user selects a different product from the dropdown,
// it updates description, productType, size, qbItemId, and qbItemName.

describe("Product selector updates all item fields", () => {
  const STANDARD_PRODUCTS = [
    { label: "Short Set - XS", productType: "short_sleeve_pj", size: "XS", qbItemId: "5", qbItemName: "Short Set - XS" },
    { label: "Long Set - M", productType: "long_sleeve_pj", size: "M", qbItemId: "14", qbItemName: "Long Set - M" },
    { label: "Sweaters", productType: "sweater", size: "", qbItemId: "18", qbItemName: "Sweaters" },
    { label: "Services", productType: "services", size: "", qbItemId: "1", qbItemName: "Services" },
  ];

  interface LineItem {
    description: string;
    productType: string;
    size: string;
    quantity: number;
    unitPrice: number;
    qbItemId: string | null;
    qbItemName: string | null;
    confidence: "high" | "medium" | "low";
  }

  // Mirrors the product selector onClick from page.tsx
  function selectProduct(item: LineItem, product: typeof STANDARD_PRODUCTS[0]): LineItem {
    return {
      ...item,
      description: product.label,
      productType: product.productType,
      size: product.size,
      qbItemId: product.qbItemId,
      qbItemName: product.qbItemName,
      confidence: "high",
    };
  }

  it("updates all product fields when selecting a new product", () => {
    const original: LineItem = {
      description: "Short Set - M", productType: "short_sleeve_pj", size: "M",
      quantity: 10, unitPrice: 70, qbItemId: "9", qbItemName: "Short Set - M", confidence: "medium",
    };
    const updated = selectProduct(original, STANDARD_PRODUCTS[1]); // Long Set - M
    expect(updated.description).toBe("Long Set - M");
    expect(updated.productType).toBe("long_sleeve_pj");
    expect(updated.size).toBe("M");
    expect(updated.qbItemId).toBe("14");
    expect(updated.qbItemName).toBe("Long Set - M");
    expect(updated.confidence).toBe("high");
  });

  it("preserves quantity and price when changing product", () => {
    const original: LineItem = {
      description: "Short Set - M", productType: "short_sleeve_pj", size: "M",
      quantity: 15, unitPrice: 85, qbItemId: "9", qbItemName: "Short Set - M", confidence: "medium",
    };
    const updated = selectProduct(original, STANDARD_PRODUCTS[0]); // Short Set - XS
    expect(updated.quantity).toBe(15); // preserved
    expect(updated.unitPrice).toBe(85); // preserved
  });
});

// ─── Edited Line Items → QB Invoice Payload ────────────
// The critical test: after the user edits line items in the UI,
// the create endpoint must use those edited values in the QB payload.

describe("Edited line items flow through to QB invoice payload", () => {
  // Mirrors the QB line building logic from create/route.ts
  function buildQBLines(items: Array<{
    productType: string;
    size: string;
    description: string;
    quantity: number;
    unitPrice: number;
  }>) {
    return items.map((item, i) => {
      const qbItem = mapToQBItem(item.productType, item.size);
      return {
        LineNum: i + 1,
        Amount: item.quantity * item.unitPrice,
        DetailType: "SalesItemLineDetail",
        Description: item.description,
        SalesItemLineDetail: {
          ...(qbItem
            ? { ItemRef: { value: qbItem.id, name: qbItem.name } }
            : { ItemRef: { value: "1", name: "Services" } }),
          Qty: item.quantity,
          UnitPrice: item.unitPrice,
        },
      };
    });
  }

  it("edited quantity appears in QB payload Amount and Qty", () => {
    const lines = buildQBLines([{
      productType: "short_sleeve_pj", size: "M", description: "Short Set - M",
      quantity: 25, unitPrice: 70,
    }]);
    expect(lines[0].Amount).toBe(1750); // 25 * 70
    expect(lines[0].SalesItemLineDetail.Qty).toBe(25);
  });

  it("edited price appears in QB payload Amount and UnitPrice", () => {
    const lines = buildQBLines([{
      productType: "short_sleeve_pj", size: "M", description: "Short Set - M",
      quantity: 10, unitPrice: 100,
    }]);
    expect(lines[0].Amount).toBe(1000); // 10 * 100
    expect(lines[0].SalesItemLineDetail.UnitPrice).toBe(100);
  });

  it("edited description appears in QB payload", () => {
    const lines = buildQBLines([{
      productType: "short_sleeve_pj", size: "M", description: "Custom Short Set - M (rush order)",
      quantity: 10, unitPrice: 70,
    }]);
    expect(lines[0].Description).toBe("Custom Short Set - M (rush order)");
  });

  it("changed product type maps to correct QB item", () => {
    // User changes from Short Set to Sweater via product selector
    const lines = buildQBLines([{
      productType: "sweater", size: "L", description: "Sweaters",
      quantity: 5, unitPrice: 85,
    }]);
    expect(lines[0].SalesItemLineDetail.ItemRef).toEqual({ value: "18", name: "Sweaters" });
    expect(lines[0].Amount).toBe(425); // 5 * 85
  });

  it("added line item appears in QB payload", () => {
    // User adds a new line item via + Add Item button
    const lines = buildQBLines([
      { productType: "short_sleeve_pj", size: "S", description: "Short Set - S", quantity: 10, unitPrice: 70 },
      { productType: "short_sleeve_pj", size: "M", description: "Short Set - M", quantity: 1, unitPrice: 70 },
    ]);
    expect(lines).toHaveLength(2);
    expect(lines[0].LineNum).toBe(1);
    expect(lines[1].LineNum).toBe(2);
  });

  it("removed line item is absent from QB payload", () => {
    const items = [
      { productType: "short_sleeve_pj", size: "S", description: "Short Set - S", quantity: 10, unitPrice: 70 },
      { productType: "short_sleeve_pj", size: "M", description: "Short Set - M", quantity: 5, unitPrice: 70 },
    ];
    // User removes first item
    const remaining = items.filter((_, i) => i !== 0);
    const lines = buildQBLines(remaining);
    expect(lines).toHaveLength(1);
    expect(lines[0].Description).toBe("Short Set - M");
  });

  it("full edit scenario: change qty, price, and product on different items", () => {
    const items = [
      { productType: "short_sleeve_pj", size: "XS", description: "Short Set - XS", quantity: 8, unitPrice: 70 },
      { productType: "short_sleeve_pj", size: "S", description: "Short Set - S", quantity: 10, unitPrice: 70 },
      { productType: "services", size: "", description: "Private Label Fee", quantity: 1, unitPrice: 100 },
    ];

    // User edits:
    // - Item 0: change qty from 8 to 12
    // - Item 1: change price from 70 to 75
    // - Item 2: unchanged
    items[0].quantity = 12;
    items[1].unitPrice = 75;

    const lines = buildQBLines(items);
    expect(lines[0].Amount).toBe(840); // 12 * 70
    expect(lines[0].SalesItemLineDetail.Qty).toBe(12);
    expect(lines[1].Amount).toBe(750); // 10 * 75
    expect(lines[1].SalesItemLineDetail.UnitPrice).toBe(75);
    expect(lines[2].Amount).toBe(100); // unchanged
  });
});

// ─── Total Recalculation After Edits ───────────────────

describe("Total recalculates correctly after all edit types", () => {
  function calcTotal(items: Array<{ quantity: number; unitPrice: number }>): number {
    return items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
  }

  it("total updates after quantity change", () => {
    const items = [{ quantity: 10, unitPrice: 70 }, { quantity: 5, unitPrice: 100 }];
    expect(calcTotal(items)).toBe(1200);
    items[0].quantity = 20;
    expect(calcTotal(items)).toBe(1900);
  });

  it("total updates after price change", () => {
    const items = [{ quantity: 10, unitPrice: 70 }];
    items[0].unitPrice = 85;
    expect(calcTotal(items)).toBe(850);
  });

  it("total updates after removing an item", () => {
    const items = [{ quantity: 10, unitPrice: 70 }, { quantity: 5, unitPrice: 100 }];
    const remaining = items.filter((_, i) => i !== 1);
    expect(calcTotal(remaining)).toBe(700);
  });

  it("total updates after adding an item", () => {
    const items = [{ quantity: 10, unitPrice: 70 }];
    items.push({ quantity: 1, unitPrice: 100 });
    expect(calcTotal(items)).toBe(800);
  });

  it("total is 0 after removing all items", () => {
    expect(calcTotal([])).toBe(0);
  });
});
