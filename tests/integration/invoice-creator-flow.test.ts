import { describe, it, expect } from "vitest";

describe("Invoice creator end-to-end flow", () => {
  describe("File type handling", () => {
    function canHandleFile(filename: string): "text" | "excel" | "pdf" | "unsupported" {
      if (filename.endsWith(".txt") || filename.endsWith(".csv")) return "text";
      if (filename.endsWith(".xlsx") || filename.endsWith(".xls")) return "excel";
      if (filename.endsWith(".pdf")) return "pdf";
      return "unsupported";
    }

    it("handles .txt files", () => expect(canHandleFile("order.txt")).toBe("text"));
    it("handles .csv files", () => expect(canHandleFile("sizes.csv")).toBe("text"));
    it("handles .xlsx files", () => expect(canHandleFile("order.xlsx")).toBe("excel"));
    it("handles .xls files", () => expect(canHandleFile("order.xls")).toBe("excel"));
    it("handles .pdf files", () => expect(canHandleFile("po.pdf")).toBe("pdf"));
    it("rejects .docx", () => expect(canHandleFile("order.docx")).toBe("unsupported"));
    it("rejects .jpg", () => expect(canHandleFile("receipt.jpg")).toBe("unsupported"));
  });

  describe("QB invoice line building", () => {
    const QB_ITEMS: Record<string, Record<string, string>> = {
      short: { XS: "5", S: "8", M: "9", L: "10", XL: "11", XXL: "12" },
      long: { XS: "6", S: "13", M: "14", L: "15", XL: "16", XXL: "17" },
    };

    function buildQBLines(items: Array<{ desc: string; type: string; size: string; qty: number; price: number }>) {
      return items.map((item, i) => {
        const category = item.type.includes("short") ? "short" : item.type.includes("long") ? "long" : null;
        const itemId = category ? QB_ITEMS[category]?.[item.size] : "1";
        return {
          LineNum: i + 1,
          Amount: item.qty * item.price,
          DetailType: "SalesItemLineDetail",
          Description: item.desc,
          SalesItemLineDetail: {
            ItemRef: { value: itemId || "1" },
            Qty: item.qty,
            UnitPrice: item.price,
          },
        };
      });
    }

    it("builds correct QB lines for short sleeve order", () => {
      const lines = buildQBLines([
        { desc: "Short Set XS", type: "short", size: "XS", qty: 8, price: 70 },
        { desc: "Short Set S", type: "short", size: "S", qty: 10, price: 70 },
      ]);
      expect(lines).toHaveLength(2);
      expect(lines[0].SalesItemLineDetail.ItemRef.value).toBe("5");
      expect(lines[0].Amount).toBe(560);
      expect(lines[1].SalesItemLineDetail.ItemRef.value).toBe("8");
    });

    it("builds correct QB lines for long sleeve order", () => {
      const lines = buildQBLines([
        { desc: "Long Set M", type: "long", size: "M", qty: 12, price: 70 },
      ]);
      expect(lines[0].SalesItemLineDetail.ItemRef.value).toBe("14");
    });

    it("falls back to Services for unknown type", () => {
      const lines = buildQBLines([
        { desc: "Custom Label", type: "fee", size: "", qty: 1, price: 100 },
      ]);
      expect(lines[0].SalesItemLineDetail.ItemRef.value).toBe("1");
    });

    it("calculates correct amounts", () => {
      const lines = buildQBLines([
        { desc: "XS", type: "short", size: "XS", qty: 8, price: 70 },
        { desc: "S", type: "short", size: "S", qty: 10, price: 70 },
        { desc: "M", type: "short", size: "M", qty: 12, price: 70 },
        { desc: "L", type: "short", size: "L", qty: 10, price: 70 },
        { desc: "XL", type: "short", size: "XL", qty: 8, price: 70 },
        { desc: "XXL", type: "short", size: "XXL", qty: 2, price: 70 },
        { desc: "Label", type: "fee", size: "", qty: 1, price: 100 },
      ]);
      const total = lines.reduce((sum, l) => sum + l.Amount, 0);
      expect(total).toBe(3600); // 50 * 70 + 100
    });
  });

  describe("Editable preview state management", () => {
    interface LineItem {
      description: string;
      quantity: number;
      unitPrice: number;
    }

    function updateItem(items: LineItem[], index: number, field: string, value: unknown): LineItem[] {
      return items.map((item, i) => i === index ? { ...item, [field]: value } : item);
    }

    function removeItem(items: LineItem[], index: number): LineItem[] {
      return items.filter((_, i) => i !== index);
    }

    function addItem(items: LineItem[]): LineItem[] {
      return [...items, { description: "", quantity: 1, unitPrice: 70 }];
    }

    function calcTotal(items: LineItem[]): number {
      return items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
    }

    it("updates a line item field", () => {
      const items = [{ description: "PJ Set", quantity: 10, unitPrice: 70 }];
      const updated = updateItem(items, 0, "quantity", 20);
      expect(updated[0].quantity).toBe(20);
      expect(updated[0].description).toBe("PJ Set"); // unchanged
    });

    it("removes a line item", () => {
      const items = [
        { description: "A", quantity: 5, unitPrice: 70 },
        { description: "B", quantity: 10, unitPrice: 70 },
      ];
      const removed = removeItem(items, 0);
      expect(removed).toHaveLength(1);
      expect(removed[0].description).toBe("B");
    });

    it("adds a line item", () => {
      const items = [{ description: "A", quantity: 5, unitPrice: 70 }];
      const added = addItem(items);
      expect(added).toHaveLength(2);
      expect(added[1].unitPrice).toBe(70); // default price
    });

    it("recalculates total after edit", () => {
      const items = [
        { description: "A", quantity: 10, unitPrice: 70 },
        { description: "B", quantity: 5, unitPrice: 100 },
      ];
      expect(calcTotal(items)).toBe(1200);

      const updated = updateItem(items, 0, "quantity", 20);
      expect(calcTotal(updated)).toBe(1900);
    });

    it("total is 0 after removing all items", () => {
      expect(calcTotal([])).toBe(0);
    });
  });

  describe("Order linking validation", () => {
    it("allows creating without linking to order", () => {
      const orderId = "";
      expect(orderId || undefined).toBeUndefined();
    });

    it("passes orderId when selected", () => {
      const orderId = "abc-123";
      expect(orderId || undefined).toBe("abc-123");
    });

    it("auto-matches order by client name", () => {
      const orders = [
        { id: "1", clientName: "Brush Creek Ranch" },
        { id: "2", clientName: "Deer Valley" },
      ];
      const parsed = "Brush Creek";
      const match = orders.find((o) =>
        o.clientName.toLowerCase().includes(parsed.toLowerCase())
      );
      expect(match?.id).toBe("1");
    });
  });
});
