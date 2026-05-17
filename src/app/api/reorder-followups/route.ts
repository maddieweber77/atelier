export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, getSearchParams } from "@/lib/api-helpers";

export async function GET(request: NextRequest) {
  const params = getSearchParams(request);
  const minDays = params.minDays ? parseInt(params.minDays, 10) : 30;
  const status = params.status || "needs_checkin"; // "needs_checkin" | "checked_in" | "all"

  const orders = await prisma.order.findMany({
    where: {
      active: true,
      productionStatus: "DELIVERED",
      deliveredDate: { not: null },
      reorderDismissed: false,
    },
    include: {
      client: { select: { id: true, name: true } },
      financials: { select: { invoiceTotal: true } },
    },
    orderBy: { deliveredDate: "asc" }, // oldest delivery first
  });

  const now = Date.now();
  const MS_PER_DAY = 1000 * 60 * 60 * 24;

  const results = orders
    .map((o) => {
      const daysSinceDelivery = Math.floor((now - new Date(o.deliveredDate!).getTime()) / MS_PER_DAY);
      return {
        orderId: o.id,
        orderNumber: o.orderNumber,
        dealName: o.dealName,
        clientId: o.clientId,
        clientName: o.client.name,
        deliveredDate: o.deliveredDate,
        daysSinceDelivery,
        invoiceStatus: o.invoiceStatus,
        invoiceTotal: o.financials?.invoiceTotal || 0,
        lastCheckinDate: o.lastCheckinDate,
      };
    })
    .filter((o) => {
      if (o.daysSinceDelivery < minDays) return false;
      if (status === "needs_checkin" && o.lastCheckinDate) return false;
      if (status === "checked_in" && !o.lastCheckinDate) return false;
      return true;
    });

  // Only keep the most recent delivered order per client
  const byClient = new Map<string, typeof results[0]>();
  for (const r of results) {
    const existing = byClient.get(r.clientId);
    if (!existing || new Date(r.deliveredDate!).getTime() > new Date(existing.deliveredDate!).getTime()) {
      byClient.set(r.clientId, r);
    }
  }

  return jsonResponse(Array.from(byClient.values()));
}
