export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import { jsonResponse } from "@/lib/api-helpers";

export async function GET() {
  const [
    inProductionCount,
    pendingInvoices,
    orders,
    waitingOnClient,
    recentActivity,
  ] = await Promise.all([
    // Orders in production
    prisma.order.count({
      where: {
        active: true,
        productionStatus: { in: ["IN_PRODUCTION", "MANUFACTURER_PAID"] },
      },
    }),

    // Pending (sent but unpaid) invoices
    prisma.order.count({
      where: {
        active: true,
        invoiceStatus: "INVOICE_SENT",
      },
    }),

    // All active orders with financials for totals + action items
    prisma.order.findMany({
      where: { active: true },
      include: {
        financials: true,
        client: { select: { id: true, name: true } },
      },
    }),

    // Orders waiting on client
    prisma.order.findMany({
      where: { active: true, clientActionRequired: true },
      include: {
        client: { select: { id: true, name: true } },
      },
      orderBy: { clientActionSince: "asc" },
    }),

    // Recent activity
    prisma.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        order: { select: { orderNumber: true } },
        client: { select: { name: true } },
      },
    }),
  ]);

  // Calculate totals
  // Unpaid = INVOICE_SENT + INVOICE_OVERDUE (matches QB "Unpaid" definition)
  const unpaidTotal = orders
    .filter((o) => o.invoiceStatus === "INVOICE_SENT" || o.invoiceStatus === "INVOICE_OVERDUE")
    .reduce((sum, o) => sum + (o.financials?.invoiceTotal || 0), 0);

  // YTD calculations — split into collected vs total
  const yearStart = new Date(new Date().getFullYear(), 0, 1);
  const ytdOrders = orders.filter((o) => {
    if (o.invoiceStatus === "NOT_INVOICED" || o.invoiceStatus === "INVOICE_DRAFTED" || o.invoiceStatus === "INVOICE_CANCELLED") return false;
    // Use invoice sent date, then invoiced date, then createdAt as fallback
    const invoiceSentDate = o.financials?.invoiceSentDate || o.invoicedDate || o.createdAt;
    return new Date(invoiceSentDate) >= yearStart;
  });

  // Total YTD = all invoiced this year (paid + unpaid)
  const ytdTotal = ytdOrders
    .reduce((sum, o) => sum + (o.financials?.invoiceTotal || 0), 0);

  // Collected YTD = only paid invoices this year (money actually received)
  const ytdCollected = ytdOrders
    .filter((o) => o.invoiceStatus === "INVOICE_PAID")
    .reduce((sum, o) => sum + (o.financials?.invoiceTotal || 0), 0);

  // New vs Recurring revenue — based on whether the client has ordered before.
  // Build a map of each client's earliest invoice date across ALL orders (not just YTD).
  const invoicedOrders = orders.filter((o) => {
    const status = o.invoiceStatus;
    return status !== "NOT_INVOICED" && status !== "INVOICE_DRAFTED" && status !== "INVOICE_CANCELLED";
  });
  const clientFirstInvoice = new Map<string, Date>();
  for (const o of invoicedOrders) {
    const date = new Date(o.financials?.invoiceSentDate || o.invoicedDate || o.createdAt);
    const existing = clientFirstInvoice.get(o.clientId);
    if (!existing || date < existing) {
      clientFirstInvoice.set(o.clientId, date);
    }
  }

  let ytdNewRevenue = 0;
  let ytdRecurringRevenue = 0;
  for (const o of ytdOrders) {
    const orderDate = new Date(o.financials?.invoiceSentDate || o.invoicedDate || o.createdAt);
    const firstDate = clientFirstInvoice.get(o.clientId);
    // If this order's date is strictly after the client's first invoice → recurring
    if (firstDate && orderDate.getTime() > firstDate.getTime()) {
      ytdRecurringRevenue += o.financials?.invoiceTotal || 0;
    } else {
      ytdNewRevenue += o.financials?.invoiceTotal || 0;
    }
  }

  // Orders needing attention: delivered 30+ days ago with unpaid invoices
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const overdueInvoices = orders.filter(
    (o) =>
      o.productionStatus === "DELIVERED" &&
      o.invoiceStatus === "INVOICE_SENT" &&
      o.updatedAt < thirtyDaysAgo
  ).length;

  const noManufacturer = orders.filter(
    (o) =>
      !o.manufacturerId &&
      !["DESIGN_IN_PROGRESS", "ON_HOLD", "CANCELLED", "DELIVERED"].includes(o.productionStatus)
  ).length;

  // Action items
  const now = Date.now();
  const MS_PER_DAY = 1000 * 60 * 60 * 24;
  const thirtyDaysMs = 30 * MS_PER_DAY;

  type ActionItem = {
    type: "SELLOUT_CHECKIN" | "UNPAID_DELIVERED";
    orderId: string;
    orderNumber: string;
    dealName: string | null;
    clientName: string;
    clientId: string;
    daysSinceDelivery: number;
  };

  const actionItems: ActionItem[] = [];

  for (const o of orders) {
    if (o.productionStatus !== "DELIVERED" || !o.deliveredDate) continue;
    const daysSince = Math.floor((now - new Date(o.deliveredDate).getTime()) / MS_PER_DAY);

    // Unpaid delivered invoice (skip voided invoices where total is $0)
    const invoiceTotal = o.financials?.invoiceTotal || 0;
    if ((o.invoiceStatus === "INVOICE_SENT" || o.invoiceStatus === "INVOICE_OVERDUE") && invoiceTotal > 0) {
      actionItems.push({
        type: "UNPAID_DELIVERED",
        orderId: o.id,
        orderNumber: o.orderNumber,
        dealName: o.dealName,
        clientName: o.client.name,
        clientId: o.clientId,
        daysSinceDelivery: daysSince,
      });
    }

    // Sellout check-in: paid, 30+ days, no recent check-in
    if (o.invoiceStatus === "INVOICE_PAID" && daysSince >= 30 && !o.lastCheckinDate) {
      actionItems.push({
        type: "SELLOUT_CHECKIN",
        orderId: o.id,
        orderNumber: o.orderNumber,
        dealName: o.dealName,
        clientName: o.client.name,
        clientId: o.clientId,
        daysSinceDelivery: daysSince,
      });
    }
  }

  // Sort: unpaid first (more urgent), then by days descending
  actionItems.sort((a, b) => {
    if (a.type !== b.type) return a.type === "UNPAID_DELIVERED" ? -1 : 1;
    return b.daysSinceDelivery - a.daysSinceDelivery;
  });

  return jsonResponse({
    summary: {
      inProduction: inProductionCount,
      pendingInvoices,
      unpaidTotal,
      ytdTotal,
      ytdCollected,
      ytdNewRevenue,
      ytdRecurringRevenue,
    },
    waitingOnClient: waitingOnClient.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      clientName: o.client.name,
      clientId: o.client.id,
      actionType: o.clientActionType,
      daysSince: o.clientActionSince
        ? Math.floor((Date.now() - new Date(o.clientActionSince).getTime()) / (1000 * 60 * 60 * 24))
        : 0,
      followupCount: o.clientFollowupCount,
      nextFollowup: o.clientNextFollowup,
      isOverdue: o.clientNextFollowup ? new Date(o.clientNextFollowup) < new Date() : false,
    })),
    actionItems,
    needsAttention: {
      overdueInvoices,
      noManufacturer,
    },
    recentActivity: recentActivity.map((a) => ({
      id: a.id,
      action: a.action,
      user: a.user,
      orderNumber: a.order?.orderNumber || null,
      clientName: a.client?.name || null,
      createdAt: a.createdAt,
    })),
  });
}
