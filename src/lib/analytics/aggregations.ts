/**
 * Pure aggregation functions for the analytics page.
 *
 * Kept separate from the API route so they can be unit-tested in isolation
 * with mock data. Each function takes a raw collection (orders, financials)
 * and returns a small aggregate result. No DB access, no React, no side
 * effects.
 */

export interface OrderForAnalytics {
  id: string;
  clientId: string;
  orderType: string;
  isSample?: boolean;
  productionStatus: string;
  orderPlacedDate: Date | null;
  inProductionDate: Date | null;
  actualShipDate: Date | null;
  deliveredDate: Date | null;
  manufacturerId: string | null;
}

export interface FinancialsForAnalytics {
  orderId: string;
  invoiceTotal: number;
  invoiceSent: boolean;
  invoiceSentDate: Date | null;
  invoicePaid: boolean;
  invoicePaidDate: Date | null;
}

// ─── Revenue over time ────────────────────────────────────────

/**
 * Bucket invoice totals by month (YYYY-MM). Uses invoiceSentDate so revenue
 * is recognized when invoiced, not when paid (paid is a separate view).
 */
export function revenueByMonth(
  financials: FinancialsForAnalytics[],
  basis: "invoiced" | "paid" = "invoiced",
): Array<{ month: string; revenue: number; count: number }> {
  const buckets = new Map<string, { revenue: number; count: number }>();

  for (const f of financials) {
    const date = basis === "invoiced" ? f.invoiceSentDate : f.invoicePaidDate;
    if (!date) continue;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const cur = buckets.get(key) ?? { revenue: 0, count: 0 };
    cur.revenue += f.invoiceTotal;
    cur.count += 1;
    buckets.set(key, cur);
  }

  return Array.from(buckets.entries())
    .map(([month, v]) => ({ month, ...v }))
    .sort((a, b) => a.month.localeCompare(b.month));
}

/**
 * Percentage growth between two numbers. Returns null if base is 0 (would
 * be infinite). Caller decides how to display null (typically "—").
 */
export function pctGrowth(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

// ─── KPIs ─────────────────────────────────────────────────────

export function totalRevenue(financials: FinancialsForAnalytics[]): number {
  return financials.reduce((sum, f) => sum + f.invoiceTotal, 0);
}

export function avgOrderValue(financials: FinancialsForAnalytics[]): number {
  if (financials.length === 0) return 0;
  return totalRevenue(financials) / financials.length;
}

export function medianOrderValue(financials: FinancialsForAnalytics[]): number {
  if (financials.length === 0) return 0;
  const sorted = financials.map((f) => f.invoiceTotal).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

// ─── Payment timing ───────────────────────────────────────────

/**
 * For each PAID invoice, compute days between invoiceSentDate and
 * invoicePaidDate. Excludes unpaid invoices entirely.
 */
export function daysFromInvoiceToPaid(
  financials: FinancialsForAnalytics[],
): number[] {
  const days: number[] = [];
  for (const f of financials) {
    if (!f.invoicePaid || !f.invoiceSentDate || !f.invoicePaidDate) continue;
    const ms = f.invoicePaidDate.getTime() - f.invoiceSentDate.getTime();
    const d = Math.round(ms / (1000 * 60 * 60 * 24));
    if (d >= 0) days.push(d);
  }
  return days;
}

export function avgDaysToPay(financials: FinancialsForAnalytics[]): number {
  const days = daysFromInvoiceToPaid(financials);
  if (days.length === 0) return 0;
  return days.reduce((s, d) => s + d, 0) / days.length;
}

// ─── Reorder cadence ──────────────────────────────────────────

/**
 * For each client with 2+ orders, compute days between consecutive orders.
 * Returns a flat list of all gap-days across all clients (the distribution).
 * Single-order clients are skipped (no gap to measure).
 */
export function reorderCadenceDays(
  orders: OrderForAnalytics[],
): number[] {
  const byClient = new Map<string, Date[]>();
  for (const o of orders) {
    if (!o.orderPlacedDate) continue;
    const list = byClient.get(o.clientId) ?? [];
    list.push(o.orderPlacedDate);
    byClient.set(o.clientId, list);
  }

  const gaps: number[] = [];
  for (const dates of byClient.values()) {
    if (dates.length < 2) continue;
    const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());
    for (let i = 1; i < sorted.length; i++) {
      const gap = Math.round(
        (sorted[i].getTime() - sorted[i - 1].getTime()) /
          (1000 * 60 * 60 * 24),
      );
      // Skip 0-day gaps — those are almost always bulk-import artifacts
      // (multiple orders sharing the same createdAt fallback) rather
      // than genuine same-day reorders.
      if (gap > 0) gaps.push(gap);
    }
  }
  return gaps;
}

/**
 * Bucket a list of day-gap values into a histogram. Buckets in days.
 * Designed for both reorder cadence and payment timing displays.
 */
export function bucketDays(
  days: number[],
  bucketEdges: number[],
): Array<{ label: string; count: number }> {
  const buckets = bucketEdges.map((edge, i) => {
    const next = bucketEdges[i + 1];
    const label = next === undefined ? `${edge}+` : `${edge}-${next}`;
    return { label, count: 0, min: edge, max: next ?? Infinity };
  });

  for (const d of days) {
    const b = buckets.find((b) => d >= b.min && d < b.max);
    if (b) b.count += 1;
  }
  return buckets.map(({ label, count }) => ({ label, count }));
}

// ─── Top clients ──────────────────────────────────────────────

export interface ClientTotal {
  clientId: string;
  totalRevenue: number;
  orderCount: number;
  firstOrderDate: Date | null;
  lastOrderDate: Date | null;
}

/**
 * Group orders by client. Returns sorted descending by total revenue.
 * Joins financials by orderId to get invoice totals.
 */
export function topClients(
  orders: OrderForAnalytics[],
  financials: FinancialsForAnalytics[],
  limit = 10,
): ClientTotal[] {
  const finByOrder = new Map(financials.map((f) => [f.orderId, f]));
  const byClient = new Map<string, ClientTotal>();

  for (const o of orders) {
    const cur = byClient.get(o.clientId) ?? {
      clientId: o.clientId,
      totalRevenue: 0,
      orderCount: 0,
      firstOrderDate: null as Date | null,
      lastOrderDate: null as Date | null,
    };
    cur.orderCount += 1;
    const fin = finByOrder.get(o.id);
    if (fin) cur.totalRevenue += fin.invoiceTotal;
    if (o.orderPlacedDate) {
      if (!cur.firstOrderDate || o.orderPlacedDate < cur.firstOrderDate) {
        cur.firstOrderDate = o.orderPlacedDate;
      }
      if (!cur.lastOrderDate || o.orderPlacedDate > cur.lastOrderDate) {
        cur.lastOrderDate = o.orderPlacedDate;
      }
    }
    byClient.set(o.clientId, cur);
  }

  return Array.from(byClient.values())
    .sort((a, b) => b.totalRevenue - a.totalRevenue)
    .slice(0, limit);
}

// ─── Receivables aging ────────────────────────────────────────

/**
 * For each invoice sent but NOT paid, bucket by how many days it's been
 * outstanding. Returns dollar totals per bucket AND a per-bucket list of
 * the underlying invoices so the UI can show details on hover.
 *
 * Reference date defaults to now() but can be passed for deterministic tests.
 */
export interface InvoiceForAging extends FinancialsForAnalytics {
  invoiceNumber: string | null;
  clientName: string;
  orderNumber: string;
}

export interface AgingBucket {
  bucket: string;
  amount: number;
  count: number;
  invoices: Array<{
    orderId: string;
    orderNumber: string;
    invoiceNumber: string | null;
    clientName: string;
    amount: number;
    daysOverdue: number;
  }>;
}

export function receivablesAging(
  financials: InvoiceForAging[],
  asOf: Date = new Date(),
): AgingBucket[] {
  const buckets = [
    { bucket: "0-30", amount: 0, count: 0, min: 0, max: 30, invoices: [] as AgingBucket["invoices"] },
    { bucket: "30-60", amount: 0, count: 0, min: 30, max: 60, invoices: [] as AgingBucket["invoices"] },
    { bucket: "60-90", amount: 0, count: 0, min: 60, max: 90, invoices: [] as AgingBucket["invoices"] },
    { bucket: "90+", amount: 0, count: 0, min: 90, max: Infinity, invoices: [] as AgingBucket["invoices"] },
  ];

  for (const f of financials) {
    if (!f.invoiceSent || f.invoicePaid || !f.invoiceSentDate) continue;
    const days = Math.round(
      (asOf.getTime() - f.invoiceSentDate.getTime()) / (1000 * 60 * 60 * 24),
    );
    const b = buckets.find((b) => days >= b.min && days < b.max);
    if (b) {
      b.amount += f.invoiceTotal;
      b.count += 1;
      b.invoices.push({
        orderId: f.orderId,
        orderNumber: f.orderNumber,
        invoiceNumber: f.invoiceNumber,
        clientName: f.clientName,
        amount: f.invoiceTotal,
        daysOverdue: days,
      });
    }
  }

  // Sort each bucket's invoices by amount desc (biggest receivables first)
  for (const b of buckets) {
    b.invoices.sort((a, b) => b.amount - a.amount);
  }

  return buckets.map(({ bucket, amount, count, invoices }) => ({
    bucket,
    amount,
    count,
    invoices,
  }));
}

// ─── Cohort retention ─────────────────────────────────────────

/**
 * For each client, find their first order month. Then for each subsequent
 * month, count how many of that cohort had an order.
 *
 * Returns a flat list: { cohortMonth, monthsLater, returningCount, cohortSize }
 */
export function cohortRetention(orders: OrderForAnalytics[]): Array<{
  cohortMonth: string;
  monthsLater: number;
  returningCount: number;
  cohortSize: number;
}> {
  // Step 1: each client's first-order month
  const firstOrderByClient = new Map<string, Date>();
  for (const o of orders) {
    if (!o.orderPlacedDate) continue;
    const cur = firstOrderByClient.get(o.clientId);
    if (!cur || o.orderPlacedDate < cur) {
      firstOrderByClient.set(o.clientId, o.orderPlacedDate);
    }
  }

  // Step 2: cohort sizes by first-order month
  const cohortSize = new Map<string, number>();
  const cohortByClient = new Map<string, string>();
  for (const [clientId, firstDate] of firstOrderByClient) {
    const cohort = `${firstDate.getFullYear()}-${String(firstDate.getMonth() + 1).padStart(2, "0")}`;
    cohortSize.set(cohort, (cohortSize.get(cohort) ?? 0) + 1);
    cohortByClient.set(clientId, cohort);
  }

  // Step 3: for each (cohort, monthsLater), count distinct returning clients
  const seen = new Set<string>(); // "cohort|monthsLater|clientId"
  const returningCount = new Map<string, number>();
  for (const o of orders) {
    if (!o.orderPlacedDate) continue;
    const cohort = cohortByClient.get(o.clientId);
    if (!cohort) continue;
    const [cy, cm] = cohort.split("-").map(Number);
    const monthsLater =
      (o.orderPlacedDate.getFullYear() - cy) * 12 +
      (o.orderPlacedDate.getMonth() + 1 - cm);
    if (monthsLater < 0) continue;
    const dedupeKey = `${cohort}|${monthsLater}|${o.clientId}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const aggKey = `${cohort}|${monthsLater}`;
    returningCount.set(aggKey, (returningCount.get(aggKey) ?? 0) + 1);
  }

  // Step 4: flatten
  const result: Array<{
    cohortMonth: string;
    monthsLater: number;
    returningCount: number;
    cohortSize: number;
  }> = [];
  for (const [aggKey, count] of returningCount) {
    const [cohort, monthsLaterStr] = aggKey.split("|");
    result.push({
      cohortMonth: cohort,
      monthsLater: Number(monthsLaterStr),
      returningCount: count,
      cohortSize: cohortSize.get(cohort) ?? 0,
    });
  }
  return result.sort(
    (a, b) =>
      a.cohortMonth.localeCompare(b.cohortMonth) ||
      a.monthsLater - b.monthsLater,
  );
}

// ─── Client retention / reorder rates ─────────────────────────

/**
 * Compute the simple retention question Jordan actually cares about:
 *   "Of the clients who placed their first order long enough ago to have
 *    *had a chance* to come back, how many actually did?"
 *
 * Reports three windows: 90 / 180 / 365 days after first order.
 * Only clients whose first order is at least N days old are counted in
 * the corresponding window (otherwise we'd be measuring "are they an
 * old enough client" not "do they tend to reorder").
 *
 * Also returns the distribution of clients by total order count
 * (1 / 2 / 3-5 / 6+), which surfaces the long tail Jordan called out
 * (boutiques that order once, resorts that reorder over and over).
 *
 * `asOf` defaults to now() but can be passed for deterministic tests.
 */
export interface ClientInBucket {
  clientId: string;
  orderCount: number;
  lastOrderDate: Date | null;
}

/**
 * "Of clients mature enough to have had a chance to reorder, what fraction
 * actually did?"
 *
 * Eligibility = first DELIVERED date is at least 6 months ago. Newer
 * clients are excluded — they haven't had time to sell through their first
 * shipment, evaluate the product, and decide to come back.
 *
 * A reorder = any subsequent order (in the input set; caller filters to
 * production-or-later statuses) placed AFTER the first delivery.
 *
 * Returns:
 *   - eligibleClients / reorderedEver / pctReorderedEver — the headline
 *   - reorderedWithin{90,180,365} — breakdown by reorder timing
 *   - orderCountDistribution — long tail of 1 / 2 / 3-5 / 6+ orders per client
 */
export function clientRetention(
  orders: OrderForAnalytics[],
  asOf: Date = new Date(),
): {
  eligibleClients: number;
  reorderedEver: number;
  pctReorderedEver: number;
  reorderedWithin90: number;
  reorderedWithin180: number;
  reorderedWithin365: number;
  orderCountDistribution: Array<{
    label: string;
    count: number;
    clients: ClientInBucket[];
  }>;
} {
  const ELIGIBILITY_DAYS = 180;
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const eligibilityCutoff = asOf.getTime() - ELIGIBILITY_DAYS * MS_PER_DAY;

  // Group per client: all placed dates + earliest delivered date.
  const byClient = new Map<
    string,
    { placedDates: Date[]; firstDeliveredDate: Date | null }
  >();
  for (const o of orders) {
    if (!o.orderPlacedDate) continue;
    const entry = byClient.get(o.clientId) ?? {
      placedDates: [],
      firstDeliveredDate: null,
    };
    entry.placedDates.push(o.orderPlacedDate);
    if (o.deliveredDate) {
      if (
        !entry.firstDeliveredDate ||
        o.deliveredDate < entry.firstDeliveredDate
      ) {
        entry.firstDeliveredDate = o.deliveredDate;
      }
    }
    byClient.set(o.clientId, entry);
  }

  let eligibleClients = 0;
  let reorderedEver = 0;
  let reorderedWithin90 = 0;
  let reorderedWithin180 = 0;
  let reorderedWithin365 = 0;

  for (const entry of byClient.values()) {
    if (!entry.firstDeliveredDate) continue; // never delivered → not eligible
    if (entry.firstDeliveredDate.getTime() > eligibilityCutoff) continue; // too recent

    eligibleClients += 1;
    const firstDeliveredMs = entry.firstDeliveredDate.getTime();

    // Find the earliest order placed AFTER the first delivery.
    const reorderTimes = entry.placedDates
      .map((d) => d.getTime())
      .filter((t) => t > firstDeliveredMs)
      .sort((a, b) => a - b);

    if (reorderTimes.length === 0) continue;
    reorderedEver += 1;

    const daysToReorder = (reorderTimes[0] - firstDeliveredMs) / MS_PER_DAY;
    if (daysToReorder <= 90) reorderedWithin90 += 1;
    if (daysToReorder <= 180) reorderedWithin180 += 1;
    if (daysToReorder <= 365) reorderedWithin365 += 1;
  }

  // Per-bucket client lists for the order-count distribution. We compute
  // this across ALL clients (not just eligible) — the user wants a broad
  // view of order patterns, including newer one-time clients.
  const bucketClients: Record<string, ClientInBucket[]> = {
    "1": [],
    "2": [],
    "3-5": [],
    "6+": [],
  };
  for (const [clientId, entry] of byClient) {
    const sorted = [...entry.placedDates].sort(
      (a, b) => a.getTime() - b.getTime(),
    );
    const count = sorted.length;
    const lastOrderDate = sorted[sorted.length - 1] ?? null;
    let label: keyof typeof bucketClients;
    if (count <= 1) label = "1";
    else if (count === 2) label = "2";
    else if (count <= 5) label = "3-5";
    else label = "6+";
    bucketClients[label].push({ clientId, orderCount: count, lastOrderDate });
  }
  // Sort within each bucket: most recent order first (most actionable on top)
  for (const list of Object.values(bucketClients)) {
    list.sort((a, b) => {
      const aT = a.lastOrderDate?.getTime() ?? 0;
      const bT = b.lastOrderDate?.getTime() ?? 0;
      return bT - aT;
    });
  }

  return {
    eligibleClients,
    reorderedEver,
    pctReorderedEver:
      eligibleClients === 0 ? 0 : (reorderedEver / eligibleClients) * 100,
    reorderedWithin90,
    reorderedWithin180,
    reorderedWithin365,
    orderCountDistribution: (["1", "2", "3-5", "6+"] as const).map((label) => ({
      label,
      count: bucketClients[label].length,
      clients: bucketClients[label],
    })),
  };
}

// ─── Sample → reorder conversion ──────────────────────────────

/**
 * Sample → real-order conversion. Uses the `isSample` boolean (not orderType,
 * which only ever holds NEW/REORDER for this app — samples are flagged via
 * the boolean field).
 *
 * Returns:
 *   - Counts + conversion rate (% of sampled clients who later ordered)
 *   - medianDaysFromSampleToOrder — among the converters, how long it took
 *   - notConvertedClients — sampled but never placed a real order; the
 *     actionable follow-up list, with last-sample-date per client
 */
export function sampleConversion(orders: OrderForAnalytics[]): {
  totalSamples: number;
  clientsWithSample: number;
  clientsWithSampleAndOrder: number;
  conversionRate: number;
  medianDaysFromSampleToOrder: number;
  notConvertedClients: Array<{ clientId: string; lastSampleDate: Date | null }>;
} {
  // Per client: earliest sample date + earliest non-sample order date.
  // Track hasRealOrder separately from firstRealOrder so we can count
  // conversion even if the real order has no orderPlacedDate.
  const byClient = new Map<
    string,
    {
      firstSample: Date | null;
      lastSample: Date | null;
      firstRealOrder: Date | null;
      hasRealOrder: boolean;
      sampleCount: number;
    }
  >();

  for (const o of orders) {
    const entry = byClient.get(o.clientId) ?? {
      firstSample: null,
      lastSample: null,
      firstRealOrder: null,
      hasRealOrder: false,
      sampleCount: 0,
    };
    const date = o.orderPlacedDate;
    if (o.isSample) {
      entry.sampleCount += 1;
      if (date) {
        if (!entry.firstSample || date < entry.firstSample) {
          entry.firstSample = date;
        }
        if (!entry.lastSample || date > entry.lastSample) {
          entry.lastSample = date;
        }
      }
    } else {
      entry.hasRealOrder = true;
      if (date && (!entry.firstRealOrder || date < entry.firstRealOrder)) {
        entry.firstRealOrder = date;
      }
    }
    byClient.set(o.clientId, entry);
  }

  let totalSamples = 0;
  let clientsWithSample = 0;
  let clientsWithSampleAndOrder = 0;
  const daysToOrderList: number[] = [];
  const notConvertedClients: Array<{
    clientId: string;
    lastSampleDate: Date | null;
  }> = [];

  for (const [clientId, e] of byClient) {
    totalSamples += e.sampleCount;
    if (e.sampleCount === 0) continue;
    clientsWithSample += 1;

    if (e.hasRealOrder) {
      clientsWithSampleAndOrder += 1;
      // Time-to-convert only when both dates are known
      if (
        e.firstSample &&
        e.firstRealOrder &&
        e.firstRealOrder > e.firstSample
      ) {
        const days = Math.round(
          (e.firstRealOrder.getTime() - e.firstSample.getTime()) /
            (1000 * 60 * 60 * 24),
        );
        if (days >= 0) daysToOrderList.push(days);
      }
    } else {
      notConvertedClients.push({ clientId, lastSampleDate: e.lastSample });
    }
  }

  // Median time-to-convert
  const sortedDays = [...daysToOrderList].sort((a, b) => a - b);
  const medianDaysFromSampleToOrder =
    sortedDays.length === 0
      ? 0
      : sortedDays.length % 2 === 0
        ? (sortedDays[sortedDays.length / 2 - 1] +
            sortedDays[sortedDays.length / 2]) /
          2
        : sortedDays[Math.floor(sortedDays.length / 2)];

  // Sort follow-up list by most recent sample first (highest signal: still warm)
  notConvertedClients.sort((a, b) => {
    const aT = a.lastSampleDate?.getTime() ?? 0;
    const bT = b.lastSampleDate?.getTime() ?? 0;
    return bT - aT;
  });

  const conversionRate =
    clientsWithSample === 0
      ? 0
      : (clientsWithSampleAndOrder / clientsWithSample) * 100;

  return {
    totalSamples,
    clientsWithSample,
    clientsWithSampleAndOrder,
    conversionRate,
    medianDaysFromSampleToOrder,
    notConvertedClients,
  };
}

// ─── Seasonality ──────────────────────────────────────────────

/**
 * Aggregate orders by calendar month (1-12) across all years.
 * Reveals which months tend to cluster.
 */
export function seasonality(
  orders: OrderForAnalytics[],
): Array<{ month: number; orderCount: number }> {
  const buckets = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    orderCount: 0,
  }));
  for (const o of orders) {
    if (!o.orderPlacedDate) continue;
    buckets[o.orderPlacedDate.getMonth()].orderCount += 1;
  }
  return buckets;
}

// ─── Manufacturer performance ─────────────────────────────────

/**
 * For each manufacturer, average days from inProductionDate to actualShipDate.
 * Excludes orders missing either date.
 */
export function manufacturerPerformance(
  orders: OrderForAnalytics[],
): Array<{ manufacturerId: string; avgDays: number; orderCount: number }> {
  const byMfr = new Map<string, { totalDays: number; count: number }>();

  for (const o of orders) {
    if (!o.manufacturerId || !o.inProductionDate || !o.actualShipDate) continue;
    const days = Math.round(
      (o.actualShipDate.getTime() - o.inProductionDate.getTime()) /
        (1000 * 60 * 60 * 24),
    );
    if (days < 0) continue;
    const cur = byMfr.get(o.manufacturerId) ?? { totalDays: 0, count: 0 };
    cur.totalDays += days;
    cur.count += 1;
    byMfr.set(o.manufacturerId, cur);
  }

  return Array.from(byMfr.entries())
    .map(([manufacturerId, v]) => ({
      manufacturerId,
      avgDays: v.count === 0 ? 0 : v.totalDays / v.count,
      orderCount: v.count,
    }))
    .filter((m) => m.orderCount >= 3) // ignore manufacturers with too little data
    .sort((a, b) => a.avgDays - b.avgDays);
}

// ─── Customer count ───────────────────────────────────────────

/**
 * Unique client count from a set of orders.
 */
export function uniqueClientCount(orders: OrderForAnalytics[]): number {
  const ids = new Set<string>();
  for (const o of orders) ids.add(o.clientId);
  return ids.size;
}
