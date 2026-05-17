import { describe, it, expect } from "vitest";
import {
  revenueByMonth,
  pctGrowth,
  totalRevenue,
  avgOrderValue,
  medianOrderValue,
  daysFromInvoiceToPaid,
  avgDaysToPay,
  reorderCadenceDays,
  bucketDays,
  topClients,
  receivablesAging,
  cohortRetention,
  clientRetention,
  sampleConversion,
  seasonality,
  manufacturerPerformance,
  uniqueClientCount,
  type OrderForAnalytics,
  type FinancialsForAnalytics,
  type InvoiceForAging,
} from "@/lib/analytics/aggregations";

function fin(
  partial: Partial<FinancialsForAnalytics>,
): FinancialsForAnalytics {
  return {
    orderId: "o1",
    invoiceTotal: 0,
    invoiceSent: false,
    invoiceSentDate: null,
    invoicePaid: false,
    invoicePaidDate: null,
    ...partial,
  };
}

function aging(partial: Partial<InvoiceForAging>): InvoiceForAging {
  return {
    orderId: "o1",
    invoiceTotal: 0,
    invoiceSent: false,
    invoiceSentDate: null,
    invoicePaid: false,
    invoicePaidDate: null,
    invoiceNumber: null,
    orderNumber: "ORD-0001",
    clientName: "Test Client",
    ...partial,
  };
}

function ord(partial: Partial<OrderForAnalytics>): OrderForAnalytics {
  return {
    id: "o1",
    clientId: "c1",
    orderType: "NEW",
    productionStatus: "DELIVERED",
    orderPlacedDate: null,
    inProductionDate: null,
    actualShipDate: null,
    deliveredDate: null,
    manufacturerId: null,
    ...partial,
  };
}

describe("totalRevenue", () => {
  it("sums all invoice totals", () => {
    expect(
      totalRevenue([
        fin({ invoiceTotal: 100 }),
        fin({ invoiceTotal: 200 }),
        fin({ invoiceTotal: 50 }),
      ]),
    ).toBe(350);
  });

  it("returns 0 for empty input", () => {
    expect(totalRevenue([])).toBe(0);
  });
});

describe("avgOrderValue", () => {
  it("returns mean", () => {
    expect(
      avgOrderValue([
        fin({ invoiceTotal: 100 }),
        fin({ invoiceTotal: 200 }),
        fin({ invoiceTotal: 300 }),
      ]),
    ).toBe(200);
  });

  it("returns 0 for empty input (no division by zero)", () => {
    expect(avgOrderValue([])).toBe(0);
  });
});

describe("medianOrderValue", () => {
  it("returns middle value for odd-length input", () => {
    expect(
      medianOrderValue([
        fin({ invoiceTotal: 100 }),
        fin({ invoiceTotal: 50 }),
        fin({ invoiceTotal: 200 }),
      ]),
    ).toBe(100);
  });

  it("returns average of two middle values for even-length input", () => {
    expect(
      medianOrderValue([
        fin({ invoiceTotal: 100 }),
        fin({ invoiceTotal: 200 }),
        fin({ invoiceTotal: 50 }),
        fin({ invoiceTotal: 75 }),
      ]),
    ).toBe(87.5);
  });

  it("returns 0 for empty input", () => {
    expect(medianOrderValue([])).toBe(0);
  });

  it("handles a single value", () => {
    expect(medianOrderValue([fin({ invoiceTotal: 42 })])).toBe(42);
  });
});

describe("pctGrowth", () => {
  it("returns positive percentage for growth", () => {
    expect(pctGrowth(120, 100)).toBe(20);
  });

  it("returns negative percentage for decline", () => {
    expect(pctGrowth(80, 100)).toBe(-20);
  });

  it("returns null when previous is 0 (avoid division by zero)", () => {
    expect(pctGrowth(100, 0)).toBeNull();
  });

  it("returns 0 for no change", () => {
    expect(pctGrowth(100, 100)).toBe(0);
  });
});

describe("revenueByMonth", () => {
  it("buckets by year-month and sums totals", () => {
    const result = revenueByMonth([
      fin({
        invoiceTotal: 100,
        invoiceSent: true,
        invoiceSentDate: new Date("2024-03-05"),
      }),
      fin({
        invoiceTotal: 200,
        invoiceSent: true,
        invoiceSentDate: new Date("2024-03-25"),
      }),
      fin({
        invoiceTotal: 50,
        invoiceSent: true,
        invoiceSentDate: new Date("2024-04-10"),
      }),
    ]);
    expect(result).toEqual([
      { month: "2024-03", revenue: 300, count: 2 },
      { month: "2024-04", revenue: 50, count: 1 },
    ]);
  });

  it("skips rows with missing date (basis=invoiced)", () => {
    const result = revenueByMonth([
      fin({ invoiceTotal: 100, invoiceSentDate: null }),
      fin({
        invoiceTotal: 200,
        invoiceSent: true,
        invoiceSentDate: new Date(2024, 4, 1), // May 1 in local time
      }),
    ]);
    expect(result).toEqual([{ month: "2024-05", revenue: 200, count: 1 }]);
  });

  it("uses invoicePaidDate when basis is 'paid'", () => {
    const result = revenueByMonth(
      [
        fin({
          invoiceTotal: 100,
          invoiceSent: true,
          invoiceSentDate: new Date("2024-03-01"),
          invoicePaid: true,
          invoicePaidDate: new Date("2024-05-15"),
        }),
      ],
      "paid",
    );
    expect(result).toEqual([{ month: "2024-05", revenue: 100, count: 1 }]);
  });

  it("sorts chronologically", () => {
    const result = revenueByMonth([
      fin({
        invoiceTotal: 100,
        invoiceSent: true,
        invoiceSentDate: new Date(2024, 11, 1), // Dec 1
      }),
      fin({
        invoiceTotal: 200,
        invoiceSent: true,
        invoiceSentDate: new Date(2024, 0, 1), // Jan 1
      }),
    ]);
    expect(result.map((r) => r.month)).toEqual(["2024-01", "2024-12"]);
  });

  it("returns empty array for empty input", () => {
    expect(revenueByMonth([])).toEqual([]);
  });
});

describe("daysFromInvoiceToPaid", () => {
  it("returns days between sent and paid for paid invoices", () => {
    expect(
      daysFromInvoiceToPaid([
        fin({
          invoiceSent: true,
          invoicePaid: true,
          invoiceSentDate: new Date("2024-01-01"),
          invoicePaidDate: new Date("2024-01-30"),
        }),
      ]),
    ).toEqual([29]);
  });

  it("excludes unpaid invoices", () => {
    expect(
      daysFromInvoiceToPaid([
        fin({
          invoiceSent: true,
          invoicePaid: false,
          invoiceSentDate: new Date("2024-01-01"),
        }),
      ]),
    ).toEqual([]);
  });

  it("excludes invoices missing dates", () => {
    expect(
      daysFromInvoiceToPaid([
        fin({
          invoiceSent: true,
          invoicePaid: true,
          invoiceSentDate: null,
          invoicePaidDate: new Date("2024-01-30"),
        }),
      ]),
    ).toEqual([]);
  });

  it("excludes negative day diffs (data error guard)", () => {
    expect(
      daysFromInvoiceToPaid([
        fin({
          invoiceSent: true,
          invoicePaid: true,
          invoiceSentDate: new Date("2024-02-01"),
          invoicePaidDate: new Date("2024-01-01"),
        }),
      ]),
    ).toEqual([]);
  });
});

describe("avgDaysToPay", () => {
  it("returns 0 for empty input (no division by zero)", () => {
    expect(avgDaysToPay([])).toBe(0);
  });

  it("returns mean days", () => {
    const v = avgDaysToPay([
      fin({
        invoiceSent: true,
        invoicePaid: true,
        invoiceSentDate: new Date("2024-01-01"),
        invoicePaidDate: new Date("2024-01-11"),
      }),
      fin({
        invoiceSent: true,
        invoicePaid: true,
        invoiceSentDate: new Date("2024-02-01"),
        invoicePaidDate: new Date("2024-02-21"),
      }),
    ]);
    expect(v).toBe(15); // (10 + 20) / 2
  });
});

describe("reorderCadenceDays", () => {
  it("returns gaps between consecutive orders per client", () => {
    const result = reorderCadenceDays([
      ord({ id: "1", clientId: "A", orderPlacedDate: new Date("2024-01-01") }),
      ord({ id: "2", clientId: "A", orderPlacedDate: new Date("2024-02-01") }),
      ord({ id: "3", clientId: "A", orderPlacedDate: new Date("2024-04-01") }),
    ]);
    expect(result.sort()).toEqual([31, 60].sort());
  });

  it("skips clients with only one order", () => {
    expect(
      reorderCadenceDays([
        ord({ id: "1", clientId: "A", orderPlacedDate: new Date("2024-01-01") }),
        ord({ id: "2", clientId: "B", orderPlacedDate: new Date("2024-02-01") }),
      ]),
    ).toEqual([]);
  });

  it("sorts each client's orders before computing gaps", () => {
    const result = reorderCadenceDays([
      ord({ id: "1", clientId: "A", orderPlacedDate: new Date("2024-03-01") }),
      ord({ id: "2", clientId: "A", orderPlacedDate: new Date("2024-01-01") }),
    ]);
    expect(result).toEqual([60]);
  });

  it("skips orders without placed date", () => {
    expect(
      reorderCadenceDays([
        ord({ id: "1", clientId: "A", orderPlacedDate: new Date("2024-01-01") }),
        ord({ id: "2", clientId: "A", orderPlacedDate: null }),
      ]),
    ).toEqual([]);
  });
});

describe("bucketDays", () => {
  it("buckets values into the right ranges", () => {
    const result = bucketDays([5, 35, 65, 95, 200], [0, 30, 60, 90]);
    expect(result).toEqual([
      { label: "0-30", count: 1 },
      { label: "30-60", count: 1 },
      { label: "60-90", count: 1 },
      { label: "90+", count: 2 },
    ]);
  });

  it("returns empty buckets for empty input", () => {
    const result = bucketDays([], [0, 30, 60]);
    expect(result.every((b) => b.count === 0)).toBe(true);
  });
});

describe("topClients", () => {
  it("ranks clients by total revenue, joining financials by orderId", () => {
    const orders = [
      ord({ id: "1", clientId: "A", orderPlacedDate: new Date("2024-01-01") }),
      ord({ id: "2", clientId: "A", orderPlacedDate: new Date("2024-02-01") }),
      ord({ id: "3", clientId: "B", orderPlacedDate: new Date("2024-01-15") }),
    ];
    const financials = [
      fin({ orderId: "1", invoiceTotal: 100 }),
      fin({ orderId: "2", invoiceTotal: 200 }),
      fin({ orderId: "3", invoiceTotal: 1000 }),
    ];
    const result = topClients(orders, financials);
    expect(result[0].clientId).toBe("B");
    expect(result[0].totalRevenue).toBe(1000);
    expect(result[1].clientId).toBe("A");
    expect(result[1].totalRevenue).toBe(300);
    expect(result[1].orderCount).toBe(2);
  });

  it("respects the limit", () => {
    const orders = Array.from({ length: 15 }, (_, i) =>
      ord({ id: `${i}`, clientId: `c${i}` }),
    );
    const financials = orders.map((o, i) =>
      fin({ orderId: o.id, invoiceTotal: 100 - i }),
    );
    expect(topClients(orders, financials, 5).length).toBe(5);
  });
});

describe("receivablesAging", () => {
  const asOf = new Date(2024, 5, 1); // June 1 local

  it("buckets unpaid invoices by age", () => {
    const result = receivablesAging(
      [
        aging({
          orderId: "1",
          invoiceTotal: 100,
          invoiceSent: true,
          invoicePaid: false,
          invoiceSentDate: new Date(2024, 4, 20), // 12 days
          clientName: "Recent Co",
          orderNumber: "ORD-1",
        }),
        aging({
          orderId: "2",
          invoiceTotal: 200,
          invoiceSent: true,
          invoicePaid: false,
          invoiceSentDate: new Date(2024, 3, 15), // 47 days
          clientName: "Slow Co",
          orderNumber: "ORD-2",
        }),
        aging({
          orderId: "3",
          invoiceTotal: 500,
          invoiceSent: true,
          invoicePaid: false,
          invoiceSentDate: new Date(2024, 0, 15), // 138 days
          clientName: "Very Slow Co",
          orderNumber: "ORD-3",
        }),
      ],
      asOf,
    );
    expect(result.find((b) => b.bucket === "0-30")?.amount).toBe(100);
    expect(result.find((b) => b.bucket === "30-60")?.amount).toBe(200);
    expect(result.find((b) => b.bucket === "90+")?.amount).toBe(500);
  });

  it("includes invoice details for tooltip display", () => {
    const result = receivablesAging(
      [
        aging({
          orderId: "1",
          invoiceTotal: 100,
          invoiceSent: true,
          invoicePaid: false,
          invoiceSentDate: new Date(2024, 4, 20),
          clientName: "Acme Corp",
          orderNumber: "ORD-42",
          invoiceNumber: "INV-99",
        }),
      ],
      asOf,
    );
    const bucket = result.find((b) => b.bucket === "0-30")!;
    expect(bucket.invoices.length).toBe(1);
    expect(bucket.invoices[0].clientName).toBe("Acme Corp");
    expect(bucket.invoices[0].orderNumber).toBe("ORD-42");
    expect(bucket.invoices[0].invoiceNumber).toBe("INV-99");
    expect(bucket.invoices[0].amount).toBe(100);
  });

  it("sorts invoices within each bucket by amount descending", () => {
    const result = receivablesAging(
      [
        aging({
          orderId: "1",
          invoiceTotal: 100,
          invoiceSent: true,
          invoicePaid: false,
          invoiceSentDate: new Date(2024, 4, 20),
        }),
        aging({
          orderId: "2",
          invoiceTotal: 1000,
          invoiceSent: true,
          invoicePaid: false,
          invoiceSentDate: new Date(2024, 4, 20),
        }),
        aging({
          orderId: "3",
          invoiceTotal: 500,
          invoiceSent: true,
          invoicePaid: false,
          invoiceSentDate: new Date(2024, 4, 20),
        }),
      ],
      asOf,
    );
    const bucket = result.find((b) => b.bucket === "0-30")!;
    expect(bucket.invoices.map((i) => i.amount)).toEqual([1000, 500, 100]);
  });

  it("excludes paid invoices", () => {
    const result = receivablesAging(
      [
        aging({
          orderId: "1",
          invoiceTotal: 100,
          invoiceSent: true,
          invoicePaid: true,
          invoiceSentDate: new Date(2024, 4, 20),
        }),
      ],
      asOf,
    );
    expect(result.reduce((s, b) => s + b.amount, 0)).toBe(0);
  });

  it("excludes invoices not yet sent", () => {
    const result = receivablesAging(
      [
        aging({
          orderId: "1",
          invoiceTotal: 100,
          invoiceSent: false,
          invoicePaid: false,
        }),
      ],
      asOf,
    );
    expect(result.reduce((s, b) => s + b.amount, 0)).toBe(0);
  });
});

describe("clientRetention", () => {
  // Use a fixed asOf so eligibility cutoff is deterministic.
  const asOf = new Date(2026, 5, 1); // June 1, 2026

  it("counts a client as eligible only if delivered ≥ 6 months ago", () => {
    const result = clientRetention(
      [
        // Client A: delivered 300 days ago (> 6 months) — eligible
        ord({
          clientId: "A",
          orderPlacedDate: new Date(2025, 6, 1),
          deliveredDate: new Date(2025, 7, 5),
        }),
        // Client B: delivered 60 days ago — NOT eligible
        ord({
          clientId: "B",
          orderPlacedDate: new Date(2026, 2, 1),
          deliveredDate: new Date(2026, 3, 1),
        }),
      ],
      asOf,
    );
    expect(result.eligibleClients).toBe(1);
  });

  it("counts a client as 'reordered' if any later order placed after first delivery", () => {
    const result = clientRetention(
      [
        ord({
          clientId: "A",
          orderPlacedDate: new Date(2025, 6, 1),
          deliveredDate: new Date(2025, 7, 5),
        }),
        // Reorder placed AFTER delivery
        ord({
          clientId: "A",
          orderPlacedDate: new Date(2025, 9, 1),
          deliveredDate: null,
        }),
      ],
      asOf,
    );
    expect(result.eligibleClients).toBe(1);
    expect(result.reorderedEver).toBe(1);
    expect(result.pctReorderedEver).toBe(100);
  });

  it("buckets reorders by timing window (90/180/365 days post-delivery)", () => {
    const result = clientRetention(
      [
        ord({
          clientId: "A",
          orderPlacedDate: new Date(2025, 0, 1),
          deliveredDate: new Date(2025, 0, 10), // long ago
        }),
        // reorder 60 days later → within 90
        ord({
          clientId: "A",
          orderPlacedDate: new Date(2025, 2, 11),
          deliveredDate: null,
        }),
      ],
      asOf,
    );
    expect(result.reorderedWithin90).toBe(1);
    expect(result.reorderedWithin180).toBe(1);
    expect(result.reorderedWithin365).toBe(1);
  });

  it("excludes clients with no delivery date entirely", () => {
    const result = clientRetention(
      [
        ord({
          clientId: "A",
          orderPlacedDate: new Date(2025, 0, 1),
          deliveredDate: null,
        }),
      ],
      asOf,
    );
    expect(result.eligibleClients).toBe(0);
  });

  it("buckets clients by total order count", () => {
    const result = clientRetention(
      [
        ord({ clientId: "A", orderPlacedDate: new Date(2024, 0, 1) }),
        ord({ clientId: "B", orderPlacedDate: new Date(2024, 0, 1) }),
        ord({ clientId: "B", orderPlacedDate: new Date(2024, 1, 1) }),
        ord({ clientId: "C", orderPlacedDate: new Date(2024, 0, 1) }),
        ord({ clientId: "C", orderPlacedDate: new Date(2024, 1, 1) }),
        ord({ clientId: "C", orderPlacedDate: new Date(2024, 2, 1) }),
        ord({ clientId: "D", orderPlacedDate: new Date(2024, 0, 1) }),
        ord({ clientId: "D", orderPlacedDate: new Date(2024, 1, 1) }),
        ord({ clientId: "D", orderPlacedDate: new Date(2024, 2, 1) }),
        ord({ clientId: "D", orderPlacedDate: new Date(2024, 3, 1) }),
        ord({ clientId: "D", orderPlacedDate: new Date(2024, 4, 1) }),
        ord({ clientId: "D", orderPlacedDate: new Date(2024, 5, 1) }),
        ord({ clientId: "D", orderPlacedDate: new Date(2024, 6, 1) }),
      ],
      asOf,
    );
    const dist = Object.fromEntries(
      result.orderCountDistribution.map((b) => [b.label, b.count]),
    );
    expect(dist["1"]).toBe(1); // A
    expect(dist["2"]).toBe(1); // B
    expect(dist["3-5"]).toBe(1); // C
    expect(dist["6+"]).toBe(1); // D
  });

  it("returns zero percentages when no eligible clients", () => {
    const result = clientRetention([], asOf);
    expect(result.pctReorderedEver).toBe(0);
    expect(result.eligibleClients).toBe(0);
  });

  it("skips orders without orderPlacedDate", () => {
    const result = clientRetention(
      [
        ord({ clientId: "A", orderPlacedDate: null }),
        ord({ clientId: "A", orderPlacedDate: null }),
      ],
      asOf,
    );
    expect(result.eligibleClients).toBe(0);
  });
});

describe("cohortRetention", () => {
  it("groups clients by first-order month and counts returns", () => {
    const result = cohortRetention([
      ord({ id: "1", clientId: "A", orderPlacedDate: new Date("2024-01-15") }),
      ord({ id: "2", clientId: "A", orderPlacedDate: new Date("2024-03-15") }),
      ord({ id: "3", clientId: "B", orderPlacedDate: new Date("2024-01-20") }),
    ]);
    const cohort = result.filter((r) => r.cohortMonth === "2024-01");
    // Two clients in January cohort (A, B); both appeared in month 0 (their first)
    // Only A returned in month 2
    expect(cohort.find((r) => r.monthsLater === 0)?.cohortSize).toBe(2);
    expect(cohort.find((r) => r.monthsLater === 0)?.returningCount).toBe(2);
    expect(cohort.find((r) => r.monthsLater === 2)?.returningCount).toBe(1);
  });
});

describe("sampleConversion", () => {
  it("computes % of sample-takers who placed a real order", () => {
    const result = sampleConversion([
      ord({ id: "1", clientId: "A", isSample: true }),
      ord({ id: "2", clientId: "A", isSample: false }),
      ord({ id: "3", clientId: "B", isSample: true }),
      ord({ id: "4", clientId: "C", isSample: true }),
    ]);
    expect(result.totalSamples).toBe(3);
    expect(result.clientsWithSample).toBe(3);
    expect(result.clientsWithSampleAndOrder).toBe(1);
    expect(Math.round(result.conversionRate)).toBe(33);
  });

  it("returns 0% when no samples", () => {
    const result = sampleConversion([ord({ isSample: false })]);
    expect(result.conversionRate).toBe(0);
  });

  it("computes median days from first sample to first real order", () => {
    const result = sampleConversion([
      ord({
        id: "1",
        clientId: "A",
        isSample: true,
        orderPlacedDate: new Date(2024, 0, 1),
      }),
      ord({
        id: "2",
        clientId: "A",
        isSample: false,
        orderPlacedDate: new Date(2024, 1, 1), // 31 days later
      }),
    ]);
    expect(result.medianDaysFromSampleToOrder).toBe(31);
  });

  it("returns sampled-but-not-converted clients sorted by most recent sample", () => {
    const result = sampleConversion([
      ord({
        id: "1",
        clientId: "A",
        isSample: true,
        orderPlacedDate: new Date(2024, 0, 1),
      }),
      ord({
        id: "2",
        clientId: "B",
        isSample: true,
        orderPlacedDate: new Date(2024, 5, 1), // more recent
      }),
      ord({
        id: "3",
        clientId: "C",
        isSample: true,
        orderPlacedDate: new Date(2024, 3, 1),
      }),
    ]);
    expect(result.notConvertedClients.map((c) => c.clientId)).toEqual([
      "B",
      "C",
      "A",
    ]);
  });
});

describe("seasonality", () => {
  it("aggregates orders by calendar month across years", () => {
    const result = seasonality([
      ord({ id: "1", orderPlacedDate: new Date(2024, 2, 15) }), // March
      ord({ id: "2", orderPlacedDate: new Date(2025, 2, 20) }), // March
      ord({ id: "3", orderPlacedDate: new Date(2024, 10, 1) }), // November
    ]);
    expect(result.find((m) => m.month === 3)?.orderCount).toBe(2);
    expect(result.find((m) => m.month === 11)?.orderCount).toBe(1);
    expect(result.find((m) => m.month === 1)?.orderCount).toBe(0);
  });

  it("always returns 12 months", () => {
    expect(seasonality([]).length).toBe(12);
  });
});

describe("manufacturerPerformance", () => {
  it("hides manufacturers with <3 orders", () => {
    const result = manufacturerPerformance([
      ord({
        id: "1",
        manufacturerId: "M1",
        inProductionDate: new Date("2024-01-01"),
        actualShipDate: new Date("2024-03-01"),
      }),
      ord({
        id: "2",
        manufacturerId: "M1",
        inProductionDate: new Date("2024-04-01"),
        actualShipDate: new Date("2024-06-01"),
      }),
    ]);
    expect(result.length).toBe(0);
  });

  it("computes avg days for manufacturers with >=3 orders", () => {
    const orders = [
      ord({
        id: "0",
        manufacturerId: "M1",
        inProductionDate: new Date(2024, 0, 1),
        actualShipDate: new Date(2024, 0, 10), // 9 days
      }),
      ord({
        id: "1",
        manufacturerId: "M1",
        inProductionDate: new Date(2024, 1, 1),
        actualShipDate: new Date(2024, 1, 12), // 11 days
      }),
      ord({
        id: "2",
        manufacturerId: "M1",
        inProductionDate: new Date(2024, 2, 1),
        actualShipDate: new Date(2024, 2, 14), // 13 days
      }),
    ];
    const result = manufacturerPerformance(orders);
    expect(result[0].manufacturerId).toBe("M1");
    expect(result[0].orderCount).toBe(3);
    expect(result[0].avgDays).toBe(11); // (9+11+13)/3
  });
});

describe("uniqueClientCount", () => {
  it("counts distinct client IDs", () => {
    expect(
      uniqueClientCount([
        ord({ clientId: "A" }),
        ord({ clientId: "A" }),
        ord({ clientId: "B" }),
      ]),
    ).toBe(2);
  });

  it("returns 0 for empty input", () => {
    expect(uniqueClientCount([])).toBe(0);
  });
});
