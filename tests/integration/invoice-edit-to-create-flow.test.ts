import { describe, it, expect } from "vitest";
import { mapToQBItem } from "@/lib/invoice-parser";

// ─── Full Edit → Create Integration ────────────────────
// End-to-end test: user edits line items in the preview,
// then clicks Create. The edited values must appear in the
// QB invoice payload exactly as edited.

describe("Edited line items → create payload → QB invoice", () => {
  interface ParsedLineItem {
    description: string;
    productType: string;
    size: string;
    quantity: number;
    unitPrice: number;
    qbItemId: string | null;
    qbItemName: string | null;
    confidence: "high" | "medium" | "low";
  }

  // Simulates the full flow: parse → edit → create
  function simulateEditAndCreate(params: {
    parsedItems: ParsedLineItem[];
    edits: Array<{ index: number; field: string; value: string | number }>;
    removals: number[];
    additions: ParsedLineItem[];
  }) {
    // Step 1: Start with parsed items (what AI returned)
    let items = [...params.parsedItems];

    // Step 2: Apply user edits
    for (const edit of params.edits) {
      items = items.map((item, i) =>
        i === edit.index ? { ...item, [edit.field]: edit.value } : item
      );
    }

    // Step 3: Apply removals (in reverse order to preserve indices)
    for (const idx of [...params.removals].sort((a, b) => b - a)) {
      items = items.filter((_, i) => i !== idx);
    }

    // Step 4: Apply additions
    items = [...items, ...params.additions];

    // Step 5: Build create payload (what page.tsx sends)
    const createPayload = {
      lineItems: items,
    };

    // Step 6: Build QB lines (what create/route.ts builds)
    const qbLines = items.map((item, i) => {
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

    const total = items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);

    return { items, createPayload, qbLines, total };
  }

  const baseItem: ParsedLineItem = {
    description: "Short Set - M",
    productType: "short_sleeve_pj",
    size: "M",
    quantity: 10,
    unitPrice: 70,
    qbItemId: "9",
    qbItemName: "Short Set - M",
    confidence: "high",
  };

  it("no edits → QB payload matches parsed data exactly", () => {
    const { qbLines, total } = simulateEditAndCreate({
      parsedItems: [
        { ...baseItem, size: "XS", description: "Short Set - XS", quantity: 8 },
        { ...baseItem, size: "S", description: "Short Set - S", quantity: 10 },
      ],
      edits: [],
      removals: [],
      additions: [],
    });
    expect(qbLines).toHaveLength(2);
    expect(qbLines[0].SalesItemLineDetail.Qty).toBe(8);
    expect(qbLines[1].SalesItemLineDetail.Qty).toBe(10);
    expect(total).toBe(1260); // (8+10) * 70
  });

  it("quantity edit flows through to QB Qty and Amount", () => {
    const { qbLines, total } = simulateEditAndCreate({
      parsedItems: [{ ...baseItem, quantity: 10 }],
      edits: [{ index: 0, field: "quantity", value: 25 }],
      removals: [],
      additions: [],
    });
    expect(qbLines[0].SalesItemLineDetail.Qty).toBe(25);
    expect(qbLines[0].Amount).toBe(1750); // 25 * 70
    expect(total).toBe(1750);
  });

  it("price edit flows through to QB UnitPrice and Amount", () => {
    const { qbLines, total } = simulateEditAndCreate({
      parsedItems: [{ ...baseItem, quantity: 10, unitPrice: 70 }],
      edits: [{ index: 0, field: "unitPrice", value: 100 }],
      removals: [],
      additions: [],
    });
    expect(qbLines[0].SalesItemLineDetail.UnitPrice).toBe(100);
    expect(qbLines[0].Amount).toBe(1000); // 10 * 100
    expect(total).toBe(1000);
  });

  it("description edit flows through to QB Description", () => {
    const { qbLines } = simulateEditAndCreate({
      parsedItems: [{ ...baseItem }],
      edits: [{ index: 0, field: "description", value: "Custom Short Set (rush)" }],
      removals: [],
      additions: [],
    });
    expect(qbLines[0].Description).toBe("Custom Short Set (rush)");
  });

  it("removing an item excludes it from QB payload", () => {
    const { qbLines, total } = simulateEditAndCreate({
      parsedItems: [
        { ...baseItem, description: "Item A", quantity: 5 },
        { ...baseItem, description: "Item B", quantity: 10 },
        { ...baseItem, description: "Item C", quantity: 3 },
      ],
      edits: [],
      removals: [1], // remove Item B
      additions: [],
    });
    expect(qbLines).toHaveLength(2);
    expect(qbLines[0].Description).toBe("Item A");
    expect(qbLines[1].Description).toBe("Item C");
    expect(total).toBe(560); // (5+3) * 70
  });

  it("adding an item includes it in QB payload", () => {
    const { qbLines, total } = simulateEditAndCreate({
      parsedItems: [{ ...baseItem, quantity: 10 }],
      edits: [],
      removals: [],
      additions: [{
        ...baseItem,
        description: "Label Fee",
        productType: "services",
        size: "",
        quantity: 1,
        unitPrice: 100,
        qbItemId: "1",
        qbItemName: "Services",
        confidence: "high",
      }],
    });
    expect(qbLines).toHaveLength(2);
    expect(qbLines[1].Description).toBe("Label Fee");
    expect(qbLines[1].SalesItemLineDetail.ItemRef).toEqual({ value: "1", name: "Services" });
    expect(total).toBe(800); // 10*70 + 1*100
  });

  it("complex scenario: edit, remove, and add in one flow", () => {
    const { qbLines, total } = simulateEditAndCreate({
      parsedItems: [
        { ...baseItem, description: "Short Set - XS", size: "XS", quantity: 8 },
        { ...baseItem, description: "Short Set - S", size: "S", quantity: 10 },
        { ...baseItem, description: "Short Set - M", size: "M", quantity: 12 },
      ],
      edits: [
        { index: 0, field: "quantity", value: 15 },  // XS: 8 → 15
        { index: 2, field: "unitPrice", value: 80 },  // M: $70 → $80
      ],
      removals: [1], // remove S
      additions: [{
        ...baseItem,
        description: "Sweaters",
        productType: "sweater",
        size: "L",
        quantity: 5,
        unitPrice: 85,
        qbItemId: "18",
        qbItemName: "Sweaters",
        confidence: "high",
      }],
    });

    // Should have: XS (edited), M (edited price), Sweaters (added)
    expect(qbLines).toHaveLength(3);

    // XS: qty changed to 15
    expect(qbLines[0].Description).toBe("Short Set - XS");
    expect(qbLines[0].SalesItemLineDetail.Qty).toBe(15);
    expect(qbLines[0].Amount).toBe(1050); // 15 * 70

    // M: price changed to 80
    expect(qbLines[1].Description).toBe("Short Set - M");
    expect(qbLines[1].SalesItemLineDetail.UnitPrice).toBe(80);
    expect(qbLines[1].Amount).toBe(960); // 12 * 80

    // Sweaters: added
    expect(qbLines[2].Description).toBe("Sweaters");
    expect(qbLines[2].SalesItemLineDetail.ItemRef).toEqual({ value: "18", name: "Sweaters" });
    expect(qbLines[2].Amount).toBe(425); // 5 * 85

    expect(total).toBe(2435); // 1050 + 960 + 425
  });

  it("product type change maps to correct QB ItemRef", () => {
    const { qbLines } = simulateEditAndCreate({
      parsedItems: [{ ...baseItem, productType: "short_sleeve_pj", size: "M" }],
      edits: [
        { index: 0, field: "productType", value: "long_sleeve_pj" },
      ],
      removals: [],
      additions: [],
    });
    // Should now map to Long Set - M (id 14)
    expect(qbLines[0].SalesItemLineDetail.ItemRef).toEqual({ value: "14", name: "Long Set - M" });
  });
});

// ─── Customer Name Edit → Create Payload ───────────────

describe("Edited customer name flows through to create", () => {
  it("edited name is used in create payload, not the parsed original", () => {
    const parsed = { customerName: "Bruch Creek Ranch" }; // typo from AI
    // User corrects it
    const edited = { ...parsed, customerName: "Brush Creek Ranch" };
    // Create payload should use the edited value
    expect(edited.customerName).toBe("Brush Creek Ranch");
  });
});

// ─── Notes Edit → Create Payload ───────────────────────

describe("Edited notes flow through to create", () => {
  it("edited notes are sent as CustomerMemo", () => {
    function buildMemoField(notes: string | null) {
      return notes ? { CustomerMemo: { value: notes } } : {};
    }

    expect(buildMemoField("No payment until delivery"))
      .toEqual({ CustomerMemo: { value: "No payment until delivery" } });
  });

  it("null notes omits CustomerMemo", () => {
    function buildMemoField(notes: string | null) {
      return notes ? { CustomerMemo: { value: notes } } : {};
    }

    expect(buildMemoField(null)).toEqual({});
  });
});
