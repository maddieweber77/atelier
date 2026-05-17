import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { errorResponse } from "@/lib/api-helpers";
import {
  revenueByMonth,
  pctGrowth,
  totalRevenue,
  avgOrderValue,
  medianOrderValue,
  daysFromInvoiceToPaid,
  reorderCadenceDays,
  bucketDays,
  receivablesAging,
  clientRetention,
  sampleConversion,
  seasonality,
  manufacturerPerformance,
} from "@/lib/analytics/aggregations";

/**
 * GET /api/analytics/snapshot?from=2024-01-01&to=2025-01-01
 *
 * Single endpoint that returns every chart's data in one round-trip.
 * All filterable by date range. Returns the prior period too so the page
 * can show "vs prior" deltas without a second fetch.
 *
 * Query layer: pulls the minimum columns from Order + OrderFinancials,
 * scoped to the date range. Aggregation layer (lib/analytics/aggregations)
 * is pure functions — easily testable.
 *
 * Cache: 60-second HTTP cache. Analytics doesn't need to be real-time;
 * the cache amortizes DB cost across concurrent viewers.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const fromStr = params.get("from");
  const toStr = params.get("to");

  // Defaults: last 12 months ending today.
  const to = toStr ? new Date(toStr) : new Date();
  const from = fromStr
    ? new Date(fromStr)
    : new Date(to.getFullYear() - 1, to.getMonth(), to.getDate());

  if (isNaN(from.getTime()) || isNaN(to.getTime())) {
    return errorResponse("Invalid date range");
  }

  const periodMs = to.getTime() - from.getTime();
  const priorFrom = new Date(from.getTime() - periodMs);
  const priorTo = from;

  // Run all queries in parallel — total wall time = slowest single query
  const [
    ordersInRange,
    financialsInRange,
    ordersPrior,
    financialsPrior,
    allOrdersEver, // for reorder cadence + retention (needs full history)
    allFinancialsEver,
    allOpenInvoices, // for receivables aging (always shows current state)
    // Financials whose invoicePaidDate falls in range — drives the "Collected"
    // chart series. Different filter than financialsInRange (which uses
    // invoiceSentDate). An invoice sent before the range but paid in-range
    // belongs here.
    financialsPaidInRange,
    clientsLookup,
    manufacturersLookup,
    allLineItems,
  ] = await Promise.all([
    prisma.order.findMany({
      where: {
        orderPlacedDate: { gte: from, lte: to },
        active: true,
        client: { is: { excludeFromStats: false } },
      },
      select: {
        id: true,
        clientId: true,
        orderType: true,
        productionStatus: true,
        orderPlacedDate: true,
        inProductionDate: true,
        actualShipDate: true,
        deliveredDate: true,
        manufacturerId: true,
      },
    }),
    prisma.orderFinancials.findMany({
      where: {
        invoiceSentDate: { gte: from, lte: to },
        order: { active: true, client: { is: { excludeFromStats: false } } },
      },
      select: {
        orderId: true,
        invoiceTotal: true,
        invoiceSent: true,
        invoiceSentDate: true,
        invoicePaid: true,
        invoicePaidDate: true,
        // Include clientId so top-clients can aggregate by client without
        // needing to join against the (date-filtered) orders array.
        // ship/delivered/invoiced dates so days-to-pay has fallbacks when
        // actualShipDate isn't populated (most historical orders).
        order: {
          select: {
            clientId: true,
            actualShipDate: true,
            deliveredDate: true,
            invoicedDate: true,
          },
        },
      },
    }),
    prisma.order.findMany({
      where: {
        orderPlacedDate: { gte: priorFrom, lt: priorTo },
        active: true,
        client: { is: { excludeFromStats: false } },
      },
      select: { id: true, clientId: true },
    }),
    prisma.orderFinancials.findMany({
      where: {
        invoiceSentDate: { gte: priorFrom, lt: priorTo },
        order: { active: true, client: { is: { excludeFromStats: false } } },
      },
      select: {
        invoiceTotal: true,
        // clientId so we can compute prior-period unique client count
        // with the same "invoice sent in period" semantic as current.
        order: { select: { clientId: true } },
      },
    }),
    prisma.order.findMany({
      where: { active: true, client: { is: { excludeFromStats: false } } },
      select: {
        id: true,
        clientId: true,
        orderType: true,
        isSample: true, // exclude from cadence/retention — samples aren't reorders
        productionStatus: true,
        orderPlacedDate: true,
        // Fallbacks when orderPlacedDate is null (which is common in the data
        // for older orders). For cadence + retention we use the first
        // available of: orderPlacedDate → invoicedDate → createdAt.
        invoicedDate: true,
        createdAt: true,
        inProductionDate: true,
        actualShipDate: true,
        deliveredDate: true, // retention eligibility uses this
        manufacturerId: true,
      },
    }),
    prisma.orderFinancials.findMany({
      where: { order: { active: true, client: { is: { excludeFromStats: false } } } },
      select: {
        orderId: true,
        invoiceTotal: true,
        invoiceSent: true,
        invoiceSentDate: true,
        invoicePaid: true,
        invoicePaidDate: true,
        order: { select: { clientId: true } },
      },
    }),
    prisma.orderFinancials.findMany({
      where: {
        invoiceSent: true,
        invoicePaid: false,
        order: {
          active: true,
          // Receivables aging only counts orders that have shipped or
          // delivered. Earlier statuses haven't truly become receivables
          // yet — the client doesn't owe money until they receive goods.
          productionStatus: { in: ["SHIPPED", "DELIVERED"] },
        },
      },
      select: {
        orderId: true,
        invoiceTotal: true,
        invoiceSent: true,
        invoiceSentDate: true,
        invoicePaid: true,
        invoicePaidDate: true,
        invoiceNumber: true,
        // For hover/tooltip — show *which* invoice + which client is unpaid.
        // productionStatus + ship/delivery dates → aging clock starts when
        // the order moved to its current stage, not when invoice was sent.
        order: {
          select: {
            orderNumber: true,
            productionStatus: true,
            actualShipDate: true,
            deliveredDate: true,
            client: { select: { name: true } },
          },
        },
      },
    }),
    // Collected revenue chart: filter by invoicePaidDate (not invoiceSentDate).
    // Without this, an invoice sent before the range but paid inside the
    // range is silently dropped from the Collected view.
    prisma.orderFinancials.findMany({
      where: {
        invoicePaid: true,
        invoicePaidDate: { gte: from, lte: to },
        order: { active: true, client: { is: { excludeFromStats: false } } },
      },
      select: {
        orderId: true,
        invoiceTotal: true,
        invoiceSent: true,
        invoiceSentDate: true,
        invoicePaid: true,
        invoicePaidDate: true,
      },
    }),
    prisma.client.findMany({
      where: { active: true },
      select: { id: true, name: true },
    }),
    prisma.manufacturer.findMany({
      where: { active: true },
      select: { id: true, name: true },
    }),
    // Order line items joined with order → client. Used for:
    //  - Product mix per client (which product types each client orders)
    //  - Top-client hover: which products they bought + per-order detail
    prisma.orderLineItem.findMany({
      where: {
        order: {
          active: true,
          client: { is: { excludeFromStats: false } },
        },
      },
      select: {
        productType: true,
        quantity: true,
        unitPrice: true,
        order: {
          select: {
            id: true,
            orderNumber: true,
            clientId: true,
            orderPlacedDate: true,
            invoicedDate: true,
            createdAt: true,
            financials: { select: { invoiceTotal: true } },
          },
        },
      },
    }),
  ]);

  // Build lookups so we can attach client + manufacturer names without
  // separate queries per chart.
  const clientNameById = new Map(clientsLookup.map((c) => [c.id, c.name]));
  const manufacturerNameById = new Map(
    manufacturersLookup.map((m) => [m.id, m.name]),
  );

  // ─── KPIs (current period) ──────────────────────────────────
  const currentRevenue = totalRevenue(financialsInRange);
  const currentAOV = avgOrderValue(financialsInRange);
  const currentMedianOV = medianOrderValue(financialsInRange);

  // Days-to-pay: measure from actualShipDate (not invoiceSentDate).
  // Production takes ~60 days BEFORE shipping, and clients don't owe
  // money until they receive the goods — so the time between invoice
  // send and payment includes production time the client isn't on the
  // hook for. Shipping is the right reference point.
  //
  // Filter outliers >365d as before (still likely data errors).
  const daysShipToPay: number[] = [];
  for (const f of financialsInRange) {
    if (!f.invoicePaid || !f.invoicePaidDate) continue;
    const order = (
      f as unknown as {
        order: {
          actualShipDate: Date | null;
          deliveredDate: Date | null;
          invoicedDate: Date | null;
        };
      }
    ).order;
    // Fallback chain: actualShipDate → deliveredDate → invoicedDate. Most
    // historical orders don't have actualShipDate populated, so without
    // fallbacks the sample size collapses to nothing.
    const effectiveShipDate =
      order.actualShipDate ?? order.deliveredDate ?? order.invoicedDate;
    if (!effectiveShipDate) continue;
    const days = Math.round(
      (f.invoicePaidDate.getTime() - effectiveShipDate.getTime()) /
        (1000 * 60 * 60 * 24),
    );
    if (days >= 0) daysShipToPay.push(days);
  }
  const plausibleDaysToPay = daysShipToPay.filter((d) => d <= 365);
  const outlierDaysToPayCount =
    daysShipToPay.length - plausibleDaysToPay.length;
  const currentDaysToPay = median(plausibleDaysToPay);

  // Client count: use clientIds from financials in range (same "invoiced
  // in this period" semantic as revenue). Using ordersInRange would drop
  // any client whose order has null orderPlacedDate.
  const currentClientCount = new Set(
    financialsInRange.map(
      (f) => (f as unknown as { order: { clientId: string } }).order.clientId,
    ),
  ).size;

  // KPIs (prior period) — to compute deltas
  const priorRevenue = financialsPrior.reduce(
    (s, f) => s + f.invoiceTotal,
    0,
  );
  const priorOrderCount = financialsPrior.length;
  const priorAOV =
    priorOrderCount === 0 ? 0 : priorRevenue / priorOrderCount;
  const priorClientCount = new Set(
    financialsPrior.map(
      (f) => (f as unknown as { order: { clientId: string } }).order.clientId,
    ),
  ).size;

  // ─── Distribution helpers ───────────────────────────────────
  // Fall back to invoicedDate or createdAt when orderPlacedDate is null
  // (a lot of older orders have it missing). createdAt is always set by
  // Prisma so this guarantees every order gets SOME effective date.
  const allOrdersWithEffectiveDate = allOrdersEver.map((o) => ({
    ...o,
    orderPlacedDate:
      o.orderPlacedDate ??
      (o as unknown as { invoicedDate: Date | null }).invoicedDate ??
      (o as unknown as { createdAt: Date }).createdAt,
  }));

  const paymentDays = plausibleDaysToPay;

  // For reorder cadence + client retention: only count orders that made
  // it to production. Prospects, design-in-progress, sampling, etc. don't
  // count — if a deal never reached production it doesn't represent a
  // real client relationship for retention purposes.
  //
  // Also exclude samples (sampling is sales activity, not a real order).
  const PRODUCTION_STATUSES = new Set([
    "IN_PRODUCTION",
    "MANUFACTURER_PAID",
    "SHIPPED",
    "DELIVERED",
  ]);
  const realOrdersOnly = allOrdersWithEffectiveDate.filter((o) => {
    if ((o as unknown as { isSample: boolean }).isSample) return false;
    return PRODUCTION_STATUSES.has(o.productionStatus);
  });

  // For RETENTION specifically: also exclude clients whose lifetime
  // invoiced total is under $3k. Those are usually sample buys, demo
  // orders, or friend/family one-offs — they aren't real customers
  // and skew the "% who reorder" metric downward.
  const MIN_LIFETIME_TOTAL_USD = 3000;
  const lifetimeByClient = new Map<string, number>();
  for (const f of allFinancialsEver) {
    const cId = (f as unknown as { order: { clientId: string } }).order
      .clientId;
    lifetimeByClient.set(
      cId,
      (lifetimeByClient.get(cId) ?? 0) + f.invoiceTotal,
    );
  }
  const ordersForRetention = realOrdersOnly.filter(
    (o) => (lifetimeByClient.get(o.clientId) ?? 0) >= MIN_LIFETIME_TOTAL_USD,
  );

  const cadenceDays = reorderCadenceDays(realOrdersOnly);

  // Monthly AOV + revenue-per-client time series. Built from financialsInRange.
  // For each month bucket: revenue, # orders, # unique clients.
  //
  // Filter: exclude invoices under $3,000. Those are samples or family
  // orders — they distort AOV downward and add noise to per-client revenue
  // without representing real B2B order volume.
  const MIN_REAL_ORDER_USD = 3000;
  const monthlyAgg = new Map<
    string,
    { revenue: number; orderCount: number; clientSet: Set<string> }
  >();
  for (const f of financialsInRange) {
    if (!f.invoiceSentDate) continue;
    if (f.invoiceTotal < MIN_REAL_ORDER_USD) continue;
    const d = f.invoiceSentDate;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const cur = monthlyAgg.get(key) ?? {
      revenue: 0,
      orderCount: 0,
      clientSet: new Set<string>(),
    };
    cur.revenue += f.invoiceTotal;
    cur.orderCount += 1;
    cur.clientSet.add(
      (f as unknown as { order: { clientId: string } }).order.clientId,
    );
    monthlyAgg.set(key, cur);
  }
  const monthlyMetrics = Array.from(monthlyAgg.entries())
    .map(([month, v]) => ({
      month,
      revenue: v.revenue,
      orderCount: v.orderCount,
      uniqueClients: v.clientSet.size,
      aov: v.orderCount === 0 ? 0 : v.revenue / v.orderCount,
      revenuePerClient: v.clientSet.size === 0 ? 0 : v.revenue / v.clientSet.size,
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  // Reorder cadence buckets (in days). Split the suspicious 0-30 range
  // into finer buckets so it's easier to see whether quick reorders are
  // legitimate (2-4 week resort restocks) or createdAt-fallback artifacts
  // (clusters of same-day system entries).
  const cadenceHistogram = bucketDays(
    cadenceDays,
    [1, 7, 14, 30, 60, 90, 180, 365, 730],
  );

  // Payment timing buckets (in days)
  const paymentHistogram = bucketDays(
    paymentDays,
    [0, 7, 14, 30, 45, 60, 90],
  );

  // Client retention — uses orders filtered to clients with ≥$3k lifetime
  // total (above), so demo/friend clients don't drag the % down.
  const retentionRaw = clientRetention(ordersForRetention);
  // Attach client names to each bucket's client list so the UI can show
  // "Which clients have only ordered once?" without a second round-trip.
  const retention = {
    ...retentionRaw,
    orderCountDistribution: retentionRaw.orderCountDistribution.map((b) => ({
      label: b.label,
      count: b.count,
      clients: b.clients.map((c) => ({
        clientId: c.clientId,
        clientName: clientNameById.get(c.clientId) ?? "(unknown)",
        orderCount: c.orderCount,
        lastOrderDate: c.lastOrderDate?.toISOString() ?? null,
      })),
    })),
  };

  // Top clients: aggregate by clientId from financials in range. This matches
  // the same "revenue in this period" semantic as the rest of the page (revenue
  // chart, KPI). Using orders' date instead would silently drop orders whose
  // invoice was sent outside the period — that's the bug we just fixed.
  const clientTotals = new Map<
    string,
    { totalRevenue: number; orderCount: number }
  >();
  for (const f of financialsInRange) {
    const clientId = (f as unknown as { order: { clientId: string } }).order
      .clientId;
    const cur = clientTotals.get(clientId) ?? { totalRevenue: 0, orderCount: 0 };
    cur.totalRevenue += f.invoiceTotal;
    cur.orderCount += 1;
    clientTotals.set(clientId, cur);
  }
  const top10 = Array.from(clientTotals.entries())
    .map(([clientId, v]) => ({
      clientId,
      clientName: clientNameById.get(clientId) ?? "(unknown)",
      totalRevenue: v.totalRevenue,
      orderCount: v.orderCount,
    }))
    .sort((a, b) => b.totalRevenue - a.totalRevenue)
    .slice(0, 10);

  const mfrPerf = manufacturerPerformance(ordersInRange).map((m) => ({
    ...m,
    manufacturerName:
      manufacturerNameById.get(m.manufacturerId) ?? "(unknown)",
  }));

  // ─── Product mix per client ─────────────────────────────────
  // Per-client set of product types they've ever ordered. Aggregate to:
  //   - How many clients order N product types (1 / 2 / 3+)
  //   - How many clients order each specific type (PAJAMAS, SWEATER, etc.)
  const productTypesByClient = new Map<string, Set<string>>();
  for (const li of allLineItems) {
    const cId = li.order.clientId;
    if (!productTypesByClient.has(cId)) {
      productTypesByClient.set(cId, new Set());
    }
    productTypesByClient.get(cId)!.add(li.productType);
  }
  const typeCounts = new Map<string, number>(); // productType → # clients
  let oneType = 0,
    twoTypes = 0,
    threePlusTypes = 0;
  for (const types of productTypesByClient.values()) {
    if (types.size === 1) oneType += 1;
    else if (types.size === 2) twoTypes += 1;
    else threePlusTypes += 1;
    for (const t of types) {
      typeCounts.set(t, (typeCounts.get(t) ?? 0) + 1);
    }
  }
  const productMix = {
    typeBreadth: { oneType, twoTypes, threePlusTypes },
    perType: Array.from(typeCounts.entries())
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count),
  };

  // ─── Top client order history (for hover) ───────────────────
  // For each of the top-10 clients in the period, attach their recent orders
  // (across all time, capped at 8) with product types + total.
  type OrderInfo = {
    id: string;
    orderNumber: string;
    date: Date | null;
    total: number;
    productTypes: string[];
  };
  const ordersByClient = new Map<string, Map<string, OrderInfo>>();
  for (const li of allLineItems) {
    const cId = li.order.clientId;
    const oId = li.order.id;
    let clientMap = ordersByClient.get(cId);
    if (!clientMap) {
      clientMap = new Map();
      ordersByClient.set(cId, clientMap);
    }
    let info = clientMap.get(oId);
    if (!info) {
      const effDate =
        li.order.orderPlacedDate ??
        li.order.invoicedDate ??
        li.order.createdAt;
      info = {
        id: oId,
        orderNumber: li.order.orderNumber,
        date: effDate,
        total: li.order.financials?.invoiceTotal ?? 0,
        productTypes: [],
      };
      clientMap.set(oId, info);
    }
    if (!info.productTypes.includes(li.productType)) {
      info.productTypes.push(li.productType);
    }
  }
  const topClientsWithHistory = top10.map((tc) => {
    const clientOrders = Array.from(
      ordersByClient.get(tc.clientId)?.values() ?? [],
    );
    clientOrders.sort(
      (a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0),
    );
    return {
      ...tc,
      recentOrders: clientOrders.slice(0, 8).map((o) => ({
        orderNumber: o.orderNumber,
        date: o.date?.toISOString() ?? null,
        total: o.total,
        productTypes: o.productTypes,
      })),
    };
  });

  // ─── Active clients per month detail (for hover) ─────────────
  // For each month, who were the unique clients? Used by ActiveClientsCard tooltip.
  const clientsByMonth = new Map<
    string,
    Array<{ clientId: string; clientName: string; revenue: number }>
  >();
  const monthlyClientAgg = new Map<
    string,
    Map<string, number>
  >(); // month → clientId → revenue
  for (const f of financialsInRange) {
    if (!f.invoiceSentDate || f.invoiceTotal < 3000) continue;
    const d = f.invoiceSentDate;
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const cId = (f as unknown as { order: { clientId: string } }).order
      .clientId;
    let monthMap = monthlyClientAgg.get(month);
    if (!monthMap) {
      monthMap = new Map();
      monthlyClientAgg.set(month, monthMap);
    }
    monthMap.set(cId, (monthMap.get(cId) ?? 0) + f.invoiceTotal);
  }
  for (const [month, monthMap] of monthlyClientAgg) {
    clientsByMonth.set(
      month,
      Array.from(monthMap.entries())
        .map(([clientId, revenue]) => ({
          clientId,
          clientName: clientNameById.get(clientId) ?? "(unknown)",
          revenue,
        }))
        .sort((a, b) => b.revenue - a.revenue),
    );
  }
  const monthlyMetricsWithClients = monthlyMetrics.map((m) => ({
    ...m,
    clients: clientsByMonth.get(m.month) ?? [],
  }));

  return NextResponse.json(
    {
      range: { from: from.toISOString(), to: to.toISOString() },
      priorRange: {
        from: priorFrom.toISOString(),
        to: priorTo.toISOString(),
      },
      kpis: {
        revenue: currentRevenue,
        revenueGrowthPct: pctGrowth(currentRevenue, priorRevenue),
        aov: currentAOV,
        aovGrowthPct: pctGrowth(currentAOV, priorAOV),
        medianOrderValue: currentMedianOV,
        avgDaysToPay: currentDaysToPay,
        daysToPayOutliers: outlierDaysToPayCount,
        daysToPaySampleSize: plausibleDaysToPay.length,
        uniqueClients: currentClientCount,
        clientCountDelta: currentClientCount - priorClientCount,
      },
      revenueByMonth: revenueByMonth(financialsInRange, "invoiced"),
      // Collected chart uses its OWN financials query (filtered by paid date)
      // so old invoices paid recently don't get dropped.
      revenueByMonthPaid: revenueByMonth(financialsPaidInRange, "paid"),
      monthlyMetrics: monthlyMetricsWithClients, // includes per-month client list
      topClients: topClientsWithHistory,
      productMix,
      reorderCadence: {
        sampleSize: cadenceDays.length,
        median: median(cadenceDays),
        histogram: cadenceHistogram,
      },
      paymentTiming: {
        sampleSize: paymentDays.length,
        median: median(paymentDays),
        histogram: paymentHistogram,
        outlierCount: outlierDaysToPayCount,
      },
      receivablesAging: receivablesAging(
        allOpenInvoices
          .map((f) => {
            const order = (
              f as unknown as {
                order: {
                  orderNumber: string;
                  productionStatus: string;
                  actualShipDate: Date | null;
                  deliveredDate: Date | null;
                  client: { name: string };
                };
              }
            ).order;
            // Receivable clock starts when the order moved to its current
            // stage (SHIPPED → actualShipDate, DELIVERED → deliveredDate).
            // Fall back gracefully if a date field is missing.
            const effectiveStartDate =
              order.productionStatus === "DELIVERED"
                ? (order.deliveredDate ?? order.actualShipDate ?? null)
                : (order.actualShipDate ?? null);
            return {
              ...f,
              // Overwrite invoiceSentDate with the stage-move date so the
              // aging function buckets by days-since-shipped/delivered.
              invoiceSentDate: effectiveStartDate,
              orderNumber: order.orderNumber ?? "",
              invoiceNumber:
                (f as unknown as { invoiceNumber: string | null })
                  .invoiceNumber ?? null,
              clientName: order.client.name ?? "(unknown)",
            };
          })
          // Drop any rows whose stage-move date couldn't be determined
          // (shouldn't happen since query already filters by status, but
          // belt-and-suspenders against rows with null ship/delivery dates).
          .filter((f) => f.invoiceSentDate !== null),
      ),
      clientRetention: retention,
      sampleConversion: (() => {
        const raw = sampleConversion(allOrdersWithEffectiveDate);
        return {
          ...raw,
          notConvertedClients: raw.notConvertedClients.map((c) => ({
            clientId: c.clientId,
            clientName: clientNameById.get(c.clientId) ?? "(unknown)",
            lastSampleDate: c.lastSampleDate?.toISOString() ?? null,
          })),
        };
      })(),
      seasonality: seasonality(allOrdersWithEffectiveDate),
      manufacturerPerf: mfrPerf,
    },
    {
      status: 200,
      // Cache header: clients (incl. proxies) can cache for 60s, then revalidate
      headers: { "Cache-Control": "private, max-age=60" },
    },
  );
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}
