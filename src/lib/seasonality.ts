/**
 * Seasonality pattern detection.
 *
 * Looks at order history to identify recurring ordering patterns
 * and schedules reminders 30 days before the expected reorder window.
 */

import { prisma } from "@/lib/prisma";

interface DetectedPattern {
  clientId: string;
  clientName: string;
  typicalMonth: number;
  productType: string | null;
  avgOrderValue: number;
  lastOrderDate: Date;
  lastOrderId: string;
}

/**
 * Scan order history and detect seasonal ordering patterns.
 * A pattern = same client ordered in the same month across 2+ years.
 */
export async function detectSeasonalPatterns(): Promise<{
  patternsFound: number;
  patternsCreated: number;
  patternsUpdated: number;
}> {
  const results = { patternsFound: 0, patternsCreated: 0, patternsUpdated: 0 };

  // Get all delivered/paid orders grouped by client
  const orders = await prisma.order.findMany({
    where: {
      active: true,
      productionStatus: "DELIVERED",
      invoiceStatus: "INVOICE_PAID",
    },
    include: {
      client: { select: { id: true, name: true, pipelineStage: true } },
      financials: true,
      lineItems: { select: { productType: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  // Group orders by client → month
  const clientMonthMap = new Map<
    string,
    Map<number, Array<{ orderId: string; date: Date; value: number; productType: string | null; year: number }>>
  >();

  for (const order of orders) {
    const month = new Date(order.createdAt).getMonth() + 1; // 1-12
    const year = new Date(order.createdAt).getFullYear();
    const value = order.financials?.invoiceTotal || 0;
    const primaryProductType = order.lineItems[0]?.productType || null;

    if (!clientMonthMap.has(order.clientId)) {
      clientMonthMap.set(order.clientId, new Map());
    }
    const monthMap = clientMonthMap.get(order.clientId)!;
    if (!monthMap.has(month)) {
      monthMap.set(month, []);
    }
    monthMap.get(month)!.push({
      orderId: order.id,
      date: order.createdAt,
      value,
      productType: primaryProductType,
      year,
    });
  }

  // Find patterns: months with orders in 2+ different years
  for (const [clientId, monthMap] of clientMonthMap) {
    for (const [month, monthOrders] of monthMap) {
      const uniqueYears = new Set(monthOrders.map((o) => o.year));
      if (uniqueYears.size < 2) continue; // Need 2+ years to call it a pattern

      results.patternsFound++;

      const avgValue = monthOrders.reduce((sum, o) => sum + o.value, 0) / monthOrders.length;
      const lastOrder = monthOrders[monthOrders.length - 1];
      const client = orders.find((o) => o.clientId === clientId)?.client;

      if (!client || client.pipelineStage === "INACTIVE" || client.pipelineStage === "CHURNED") {
        continue;
      }

      // Upsert the pattern
      const existing = await prisma.seasonalPattern.findFirst({
        where: { clientId, typicalOrderMonth: month },
      });

      if (existing) {
        await prisma.seasonalPattern.update({
          where: { id: existing.id },
          data: {
            lastOrderId: lastOrder.orderId,
            lastOrderDate: lastOrder.date,
            avgOrderValue: avgValue,
            productType: lastOrder.productType as "PAJAMAS" | "SWEATER" | "POLO" | "DRESS" | "ROBE" | "OTHER" | null,
          },
        });
        results.patternsUpdated++;
      } else {
        await prisma.seasonalPattern.create({
          data: {
            clientId,
            typicalOrderMonth: month,
            productType: lastOrder.productType as "PAJAMAS" | "SWEATER" | "POLO" | "DRESS" | "ROBE" | "OTHER" | null,
            lastOrderId: lastOrder.orderId,
            lastOrderDate: lastOrder.date,
            avgOrderValue: avgValue,
          },
        });
        results.patternsCreated++;
      }
    }
  }

  return results;
}

/**
 * Get upcoming seasonal reminders for the next N days.
 */
export async function getUpcomingSeasonalReminders(daysAhead = 60): Promise<DetectedPattern[]> {
  const now = new Date();
  const currentMonth = now.getMonth() + 1;

  // Calculate which months are coming up in the next N days
  const upcomingMonths: number[] = [];
  for (let d = 0; d <= daysAhead; d++) {
    const future = new Date(now.getTime() + d * 24 * 60 * 60 * 1000);
    const m = future.getMonth() + 1;
    if (!upcomingMonths.includes(m)) upcomingMonths.push(m);
  }

  const patterns = await prisma.seasonalPattern.findMany({
    where: {
      typicalOrderMonth: { in: upcomingMonths },
      reminderSentThisYear: false,
      client: {
        active: true,
        pipelineStage: { notIn: ["INACTIVE", "CHURNED"] },
      },
    },
    include: {
      client: { select: { id: true, name: true } },
    },
  });

  return patterns.map((p) => ({
    clientId: p.clientId,
    clientName: p.client.name,
    typicalMonth: p.typicalOrderMonth,
    productType: p.productType,
    avgOrderValue: p.avgOrderValue || 0,
    lastOrderDate: p.lastOrderDate || new Date(),
    lastOrderId: p.lastOrderId || "",
  }));
}
