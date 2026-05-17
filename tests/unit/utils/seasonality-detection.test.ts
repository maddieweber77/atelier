import { describe, it, expect } from "vitest";

// Test seasonality pattern detection logic

interface OrderRecord {
  clientId: string;
  month: number;
  year: number;
  value: number;
}

function detectPatterns(orders: OrderRecord[]): Array<{ clientId: string; month: number; avgValue: number }> {
  // Group by client → month → years
  const map = new Map<string, Map<number, { years: Set<number>; values: number[] }>>();

  for (const o of orders) {
    if (!map.has(o.clientId)) map.set(o.clientId, new Map());
    const clientMap = map.get(o.clientId)!;
    if (!clientMap.has(o.month)) clientMap.set(o.month, { years: new Set(), values: [] });
    const entry = clientMap.get(o.month)!;
    entry.years.add(o.year);
    entry.values.push(o.value);
  }

  const patterns: Array<{ clientId: string; month: number; avgValue: number }> = [];
  for (const [clientId, clientMap] of map) {
    for (const [month, entry] of clientMap) {
      if (entry.years.size >= 2) {
        const avg = entry.values.reduce((s, v) => s + v, 0) / entry.values.length;
        patterns.push({ clientId, month, avgValue: avg });
      }
    }
  }

  return patterns;
}

describe("Seasonality pattern detection", () => {
  it("detects pattern when client orders in same month across 2 years", () => {
    const orders: OrderRecord[] = [
      { clientId: "c1", month: 9, year: 2025, value: 3500 },
      { clientId: "c1", month: 9, year: 2026, value: 4000 },
    ];
    const patterns = detectPatterns(orders);
    expect(patterns).toHaveLength(1);
    expect(patterns[0].clientId).toBe("c1");
    expect(patterns[0].month).toBe(9);
    expect(patterns[0].avgValue).toBe(3750);
  });

  it("does not detect pattern with only 1 year of data", () => {
    const orders: OrderRecord[] = [
      { clientId: "c1", month: 9, year: 2025, value: 3500 },
    ];
    expect(detectPatterns(orders)).toHaveLength(0);
  });

  it("detects multiple patterns for same client", () => {
    const orders: OrderRecord[] = [
      { clientId: "c1", month: 3, year: 2025, value: 2000 },
      { clientId: "c1", month: 3, year: 2026, value: 2500 },
      { clientId: "c1", month: 9, year: 2025, value: 3500 },
      { clientId: "c1", month: 9, year: 2026, value: 4000 },
    ];
    const patterns = detectPatterns(orders);
    expect(patterns).toHaveLength(2);
  });

  it("detects patterns for different clients independently", () => {
    const orders: OrderRecord[] = [
      { clientId: "c1", month: 9, year: 2025, value: 3500 },
      { clientId: "c1", month: 9, year: 2026, value: 4000 },
      { clientId: "c2", month: 12, year: 2025, value: 5000 },
      { clientId: "c2", month: 12, year: 2026, value: 5500 },
    ];
    const patterns = detectPatterns(orders);
    expect(patterns).toHaveLength(2);
    expect(patterns.find((p) => p.clientId === "c1")?.month).toBe(9);
    expect(patterns.find((p) => p.clientId === "c2")?.month).toBe(12);
  });

  it("does not false-positive on different months", () => {
    const orders: OrderRecord[] = [
      { clientId: "c1", month: 3, year: 2025, value: 2000 },
      { clientId: "c1", month: 9, year: 2026, value: 3500 },
    ];
    expect(detectPatterns(orders)).toHaveLength(0);
  });

  it("handles 3+ years of data", () => {
    const orders: OrderRecord[] = [
      { clientId: "c1", month: 9, year: 2024, value: 3000 },
      { clientId: "c1", month: 9, year: 2025, value: 3500 },
      { clientId: "c1", month: 9, year: 2026, value: 4000 },
    ];
    const patterns = detectPatterns(orders);
    expect(patterns).toHaveLength(1);
    expect(patterns[0].avgValue).toBeCloseTo(3500);
  });
});
