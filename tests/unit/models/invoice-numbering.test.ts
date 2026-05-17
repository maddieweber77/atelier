import { describe, it, expect } from "vitest";

// ─── Find Max DocNumber from Unsorted List ─────────────
// QB doesn't support ORDER BY DocNumber, so we fetch all invoices
// and find the max number ourselves. This function mirrors the
// logic in create/route.ts.

function findMaxDocNumber(invoices: Array<{ DocNumber: string }>): number {
  let maxNum = 0;
  for (const inv of invoices) {
    const num = parseInt(inv.DocNumber, 10);
    if (!isNaN(num) && num > maxNum) {
      maxNum = num;
    }
  }
  return maxNum;
}

function getNextDocNumber(invoices: Array<{ DocNumber: string }>): string | undefined {
  const max = findMaxDocNumber(invoices);
  return max > 0 ? String(max + 1) : undefined;
}

describe("findMaxDocNumber", () => {
  it("finds the max from an unsorted list", () => {
    const invoices = [
      { DocNumber: "5" },
      { DocNumber: "1042" },
      { DocNumber: "100" },
      { DocNumber: "999" },
    ];
    expect(findMaxDocNumber(invoices)).toBe(1042);
  });

  it("finds the max when highest is first", () => {
    const invoices = [
      { DocNumber: "500" },
      { DocNumber: "100" },
      { DocNumber: "200" },
    ];
    expect(findMaxDocNumber(invoices)).toBe(500);
  });

  it("finds the max when highest is last", () => {
    const invoices = [
      { DocNumber: "100" },
      { DocNumber: "200" },
      { DocNumber: "500" },
    ];
    expect(findMaxDocNumber(invoices)).toBe(500);
  });

  it("returns 0 for empty list", () => {
    expect(findMaxDocNumber([])).toBe(0);
  });

  it("skips non-numeric doc numbers", () => {
    const invoices = [
      { DocNumber: "INV-ABC" },
      { DocNumber: "42" },
      { DocNumber: "NOT-A-NUMBER" },
    ];
    expect(findMaxDocNumber(invoices)).toBe(42);
  });

  it("returns 0 when ALL doc numbers are non-numeric", () => {
    const invoices = [
      { DocNumber: "INV-001" },
      { DocNumber: "DRAFT" },
    ];
    expect(findMaxDocNumber(invoices)).toBe(0);
  });

  it("handles single invoice", () => {
    expect(findMaxDocNumber([{ DocNumber: "1042" }])).toBe(1042);
  });

  it("handles doc numbers with leading zeros", () => {
    // "0042" parses as 42
    const invoices = [{ DocNumber: "0042" }, { DocNumber: "100" }];
    expect(findMaxDocNumber(invoices)).toBe(100);
  });

  it("ignores negative doc numbers", () => {
    // parseInt("-5") = -5 which is < 0, so maxNum stays at 0
    // unless there's a positive one
    const invoices = [{ DocNumber: "-5" }, { DocNumber: "10" }];
    expect(findMaxDocNumber(invoices)).toBe(10);
  });

  it("handles large numbers of invoices", () => {
    const invoices = Array.from({ length: 1000 }, (_, i) => ({
      DocNumber: String(i + 1),
    }));
    expect(findMaxDocNumber(invoices)).toBe(1000);
  });
});

// ─── Next Invoice Number Calculation ───────────────────

describe("getNextDocNumber", () => {
  it("returns max + 1", () => {
    const invoices = [
      { DocNumber: "5" },
      { DocNumber: "1042" },
      { DocNumber: "100" },
    ];
    expect(getNextDocNumber(invoices)).toBe("1043");
  });

  it("returns undefined for empty list (no invoices yet)", () => {
    expect(getNextDocNumber([])).toBeUndefined();
  });

  it("returns undefined when all doc numbers are non-numeric", () => {
    const invoices = [{ DocNumber: "DRAFT" }, { DocNumber: "INV-X" }];
    expect(getNextDocNumber(invoices)).toBeUndefined();
  });

  it("returns '2' when only invoice is '1'", () => {
    expect(getNextDocNumber([{ DocNumber: "1" }])).toBe("2");
  });

  it("handles gaps in numbering (uses max, not count)", () => {
    // Invoices 1, 5, 10 → next is 11, not 4
    const invoices = [
      { DocNumber: "1" },
      { DocNumber: "5" },
      { DocNumber: "10" },
    ];
    expect(getNextDocNumber(invoices)).toBe("11");
  });

  it("works even if QB returns them in random order", () => {
    const invoices = [
      { DocNumber: "999" },
      { DocNumber: "3" },
      { DocNumber: "1042" },
      { DocNumber: "50" },
      { DocNumber: "7" },
    ];
    expect(getNextDocNumber(invoices)).toBe("1043");
  });
});

// ─── QB Invoice Payload with DocNumber ─────────────────

describe("QB invoice payload with DocNumber", () => {
  function buildInvoicePayload(params: {
    custId: string;
    nextDocNumber: string | undefined;
    lines: Array<{ Amount: number }>;
  }) {
    return {
      ...(params.nextDocNumber ? { DocNumber: params.nextDocNumber } : {}),
      CustomerRef: { value: params.custId },
      Line: params.lines,
    };
  }

  it("includes DocNumber when next number is available", () => {
    const payload = buildInvoicePayload({
      custId: "84",
      nextDocNumber: "1043",
      lines: [{ Amount: 700 }],
    });
    expect(payload.DocNumber).toBe("1043");
  });

  it("omits DocNumber when next number is undefined", () => {
    const payload = buildInvoicePayload({
      custId: "84",
      nextDocNumber: undefined,
      lines: [{ Amount: 700 }],
    });
    expect(payload).not.toHaveProperty("DocNumber");
  });

  it("always includes CustomerRef and Line", () => {
    const payload = buildInvoicePayload({
      custId: "84",
      nextDocNumber: undefined,
      lines: [{ Amount: 700 }],
    });
    expect(payload.CustomerRef).toEqual({ value: "84" });
    expect(payload.Line).toHaveLength(1);
  });
});

// ─── QB Query Response Handling ────────────────────────
// Tests that we correctly extract DocNumbers from a QB query
// response, including edge cases.

describe("QB query response handling for DocNumbers", () => {
  function extractDocNumbers(
    queryResponse: { Invoice?: Array<{ DocNumber: string }> } | undefined
  ): Array<{ DocNumber: string }> {
    return queryResponse?.Invoice || [];
  }

  it("extracts invoices from normal response", () => {
    const response = {
      Invoice: [{ DocNumber: "1042" }, { DocNumber: "1041" }],
    };
    expect(extractDocNumbers(response)).toHaveLength(2);
  });

  it("returns empty array when no invoices exist", () => {
    expect(extractDocNumbers({ Invoice: [] })).toEqual([]);
  });

  it("returns empty array when Invoice key is missing", () => {
    expect(extractDocNumbers({})).toEqual([]);
  });

  it("returns empty array when response is undefined", () => {
    expect(extractDocNumbers(undefined)).toEqual([]);
  });

  it("the full pipeline: response → extract → find max → next number", () => {
    const response = {
      Invoice: [
        { DocNumber: "100" },
        { DocNumber: "1042" },
        { DocNumber: "500" },
      ],
    };
    const invoices = extractDocNumbers(response);
    const next = getNextDocNumber(invoices);
    expect(next).toBe("1043");
  });
});
