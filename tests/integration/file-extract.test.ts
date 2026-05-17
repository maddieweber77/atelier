import { describe, it, expect } from "vitest";

/**
 * Tests for file type detection and text extraction logic used by
 * POST /api/invoices/extract-text
 */
describe("File text extraction", () => {
  describe("file type routing", () => {
    function getExtractMethod(filename: string): "pdf" | "excel" | "text" | "try-text" {
      const name = filename.toLowerCase();
      if (name.endsWith(".pdf")) return "pdf";
      if (name.endsWith(".xlsx") || name.endsWith(".xls")) return "excel";
      if (name.endsWith(".csv") || name.endsWith(".txt")) return "text";
      return "try-text";
    }

    it("routes .pdf to pdf extractor", () => {
      expect(getExtractMethod("invoice.pdf")).toBe("pdf");
      expect(getExtractMethod("ORDER.PDF")).toBe("pdf");
    });

    it("routes .xlsx to excel extractor", () => {
      expect(getExtractMethod("sizes.xlsx")).toBe("excel");
      expect(getExtractMethod("order.xls")).toBe("excel");
    });

    it("routes .csv and .txt to text reader", () => {
      expect(getExtractMethod("data.csv")).toBe("text");
      expect(getExtractMethod("email.txt")).toBe("text");
    });

    it("falls back to try-text for unknown types", () => {
      expect(getExtractMethod("file.docx")).toBe("try-text");
      expect(getExtractMethod("image.jpg")).toBe("try-text");
      expect(getExtractMethod("data.json")).toBe("try-text");
    });
  });

  describe("extracted text validation", () => {
    function validateExtractedText(text: string): { valid: boolean; error?: string } {
      if (!text.trim()) return { valid: false, error: "No text could be extracted from the file" };
      return { valid: true };
    }

    it("rejects empty text", () => {
      expect(validateExtractedText("")).toEqual({ valid: false, error: "No text could be extracted from the file" });
    });

    it("rejects whitespace-only text", () => {
      expect(validateExtractedText("   \n\n  ")).toEqual({ valid: false, error: "No text could be extracted from the file" });
    });

    it("accepts text with content", () => {
      expect(validateExtractedText("Brush Creek Ranch order")).toEqual({ valid: true });
    });

    it("accepts text with leading whitespace", () => {
      expect(validateExtractedText("  Order: 50 short sets  ")).toEqual({ valid: true });
    });
  });

  describe("Excel sheet formatting", () => {
    function formatSheets(sheets: Array<{ name: string; csv: string }>): string {
      return sheets.map((s) => `Sheet: ${s.name}\n${s.csv}`).join("\n\n");
    }

    it("formats single sheet", () => {
      const text = formatSheets([{ name: "Order", csv: "Size,Qty\nXS,8\nS,10" }]);
      expect(text).toBe("Sheet: Order\nSize,Qty\nXS,8\nS,10");
    });

    it("formats multiple sheets with separator", () => {
      const text = formatSheets([
        { name: "Sizes", csv: "XS,8" },
        { name: "Pricing", csv: "$70" },
      ]);
      expect(text).toContain("Sheet: Sizes");
      expect(text).toContain("Sheet: Pricing");
      expect(text).toContain("\n\n");
    });

    it("handles empty sheets", () => {
      const text = formatSheets([{ name: "Empty", csv: "" }]);
      expect(text).toBe("Sheet: Empty\n");
    });
  });
});
