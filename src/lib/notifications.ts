import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

/**
 * Run the daily notification scan.
 * Checks for:
 * 1. Invoice follow-ups (30/45/60 days post-delivery)
 * 2. 60-day reorder check-ins
 * 3. Delivery notifications (upcoming shipments)
 */
export async function runNotificationScan() {
  const results = {
    invoiceReminders: 0,
    reorderCheckins: 0,
    skipped: 0,
  };

  await scanInvoiceFollowups(results);
  await scanReorderCheckins(results);

  return results;
}

/**
 * Scan for overdue invoice follow-ups.
 * Invoices are sent from QuickBooks — we just follow up.
 */
async function scanInvoiceFollowups(results: { invoiceReminders: number; skipped: number }) {
  const now = new Date();

  // Find orders that are DELIVERED with INVOICE_SENT (unpaid)
  const orders = await prisma.order.findMany({
    where: {
      active: true,
      productionStatus: "DELIVERED",
      invoiceStatus: "INVOICE_SENT",
    },
    include: {
      client: true,
      financials: true,
    },
  });

  for (const order of orders) {
    // Use updatedAt as proxy for delivery date (when status was changed to DELIVERED)
    const deliveryDate = order.updatedAt;
    const daysSinceDelivery = Math.floor(
      (now.getTime() - deliveryDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    // Determine which reminder to send
    let notificationType: string | null = null;
    if (daysSinceDelivery >= 60) {
      notificationType = "INVOICE_ESCALATION_60";
    } else if (daysSinceDelivery >= 45) {
      notificationType = "INVOICE_REMINDER_45";
    } else if (daysSinceDelivery >= 30) {
      notificationType = "INVOICE_REMINDER_30";
    }

    if (!notificationType) continue;

    // Check if this notification was already sent
    const existing = await prisma.notificationLog.findFirst({
      where: {
        orderId: order.id,
        notificationType: notificationType as "INVOICE_REMINDER_30" | "INVOICE_REMINDER_45" | "INVOICE_ESCALATION_60",
      },
    });

    if (existing) {
      results.skipped++;
      continue;
    }

    // Rate limit: max 1 reminder per week per client
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const recentReminder = await prisma.notificationLog.findFirst({
      where: {
        clientId: order.clientId,
        notificationType: { in: ["INVOICE_REMINDER_30", "INVOICE_REMINDER_45", "INVOICE_ESCALATION_60"] },
        sentAt: { gte: oneWeekAgo },
      },
    });

    if (recentReminder) {
      await prisma.notificationLog.create({
        data: {
          orderId: order.id,
          clientId: order.clientId,
          notificationType: notificationType as "INVOICE_REMINDER_30" | "INVOICE_REMINDER_45" | "INVOICE_ESCALATION_60",
          status: "SKIPPED",
          skipReason: "Recent reminder sent to this client within 7 days",
        },
      });
      results.skipped++;
      continue;
    }

    // For 60-day escalation, just flag on dashboard (no email)
    if (notificationType === "INVOICE_ESCALATION_60") {
      await prisma.notificationLog.create({
        data: {
          orderId: order.id,
          clientId: order.clientId,
          notificationType: "INVOICE_ESCALATION_60",
          status: "SENT",
          sentAt: now,
          emailTo: order.client.contactEmail,
        },
      });
      results.invoiceReminders++;
      continue;
    }

    // Create the notification (email sending would happen via Gmail API)
    await prisma.notificationLog.create({
      data: {
        orderId: order.id,
        clientId: order.clientId,
        notificationType: notificationType as "INVOICE_REMINDER_30" | "INVOICE_REMINDER_45",
        status: "SENT",
        sentAt: now,
        emailTo: order.client.contactEmail,
      },
    });

    results.invoiceReminders++;
  }
}

/**
 * Scan for 60-day reorder check-ins.
 */
async function scanReorderCheckins(results: { reorderCheckins: number; skipped: number }) {
  const now = new Date();
  const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

  // Find orders delivered ~60 days ago
  const orders = await prisma.order.findMany({
    where: {
      active: true,
      productionStatus: "DELIVERED",
      invoiceStatus: "INVOICE_PAID",
      updatedAt: {
        lte: new Date(sixtyDaysAgo.getTime() + 2 * 24 * 60 * 60 * 1000), // 58-62 day window
        gte: new Date(sixtyDaysAgo.getTime() - 2 * 24 * 60 * 60 * 1000),
      },
    },
    include: {
      client: true,
      financials: true,
    },
  });

  for (const order of orders) {
    // Skip if already sent for this order
    const existing = await prisma.notificationLog.findFirst({
      where: { orderId: order.id, notificationType: "REORDER_CHECKIN" },
    });
    if (existing) { results.skipped++; continue; }

    // Skip if client has an active order (they're already engaged)
    const activeOrder = await prisma.order.findFirst({
      where: {
        clientId: order.clientId,
        active: true,
        productionStatus: { notIn: ["DELIVERED", "CANCELLED", "ON_HOLD"] },
      },
    });
    if (activeOrder) {
      await prisma.notificationLog.create({
        data: {
          orderId: order.id,
          clientId: order.clientId,
          notificationType: "REORDER_CHECKIN",
          status: "SKIPPED",
          skipReason: "Active order exists",
        },
      });
      results.skipped++;
      continue;
    }

    // Skip small orders (under $1000)
    if (order.financials && order.financials.invoiceTotal < 1000) {
      await prisma.notificationLog.create({
        data: {
          orderId: order.id,
          clientId: order.clientId,
          notificationType: "REORDER_CHECKIN",
          status: "SKIPPED",
          skipReason: "Order below $1,000 threshold",
        },
      });
      results.skipped++;
      continue;
    }

    await prisma.notificationLog.create({
      data: {
        orderId: order.id,
        clientId: order.clientId,
        notificationType: "REORDER_CHECKIN",
        status: "SENT",
        sentAt: now,
        emailTo: order.client.contactEmail,
      },
    });

    results.reorderCheckins++;
  }
}
