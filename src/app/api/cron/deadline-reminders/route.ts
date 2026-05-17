export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse } from "@/lib/api-helpers";
import {
  isReminderDue,
  buildDigestEmail,
  REMINDER_WINDOW_DAYS,
  type OrderForEmail,
} from "@/lib/deadline-reminders";
import { sendServiceEmail } from "@/lib/gmail-service";

/**
 * GET /api/cron/deadline-reminders
 *
 * Designed to run weekly (Monday 9am ET via cron schedule). Finds all
 * active orders with a deliveryDeadline within REMINDER_WINDOW_DAYS that
 * haven't had a reminder in REMINDER_COOLDOWN_DAYS, sends ONE digest
 * email FROM admin@atelier.example TO admin@atelier.example listing
 * all of them. Updates each order's lastDeadlineReminderSent.
 *
 * Protected by CRON_SECRET (same pattern as /api/cron/sync-invoices).
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return errorResponse("Unauthorized", 401);
    }
  }

  const now = new Date();
  // Pull all candidates — anything with a deadline set, active, not in a
  // dead state. Then filter precisely with the pure isReminderDue function.
  const candidates = await prisma.order.findMany({
    where: {
      active: true,
      deliveryDeadline: { not: null },
      productionStatus: { notIn: ["DELIVERED", "CANCELLED", "ON_HOLD"] },
    },
    include: {
      client: { select: { name: true } },
      manufacturer: { select: { name: true } },
    },
  });

  const due: Array<{
    orderId: string;
    forEmail: OrderForEmail;
  }> = [];

  for (const o of candidates) {
    const eligible = isReminderDue({
      deliveryDeadline: o.deliveryDeadline,
      lastDeadlineReminderSent: o.lastDeadlineReminderSent,
      productionStatus: o.productionStatus,
      asOf: now,
    });
    if (!eligible) continue;
    due.push({
      orderId: o.id,
      forEmail: {
        orderNumber: o.orderNumber,
        dealName: o.dealName,
        clientName: o.client.name,
        productionStatus: o.productionStatus,
        deliveryDeadline: o.deliveryDeadline!,
        manufacturerName: o.manufacturer?.name ?? null,
      },
    });
  }

  if (due.length === 0) {
    return jsonResponse({
      sent: 0,
      message: `No reminders due (checked ${candidates.length} orders with deadlines in window ${REMINDER_WINDOW_DAYS}d).`,
    });
  }

  const email = buildDigestEmail(
    due.map((d) => d.forEmail),
    now,
  );

  try {
    await sendServiceEmail({
      to: "admin@atelier.example",
      subject: email.subject,
      body: email.body,
    });

    // Only mark orders as reminded if the email actually sent
    await prisma.order.updateMany({
      where: { id: { in: due.map((d) => d.orderId) } },
      data: { lastDeadlineReminderSent: now },
    });

    return jsonResponse({
      sent: 1,
      digestOf: due.length,
      orderNumbers: due.map((d) => d.forEmail.orderNumber),
    });
  } catch (err) {
    return errorResponse(
      `Reminder digest failed: ${err instanceof Error ? err.message : "unknown"}. ` +
        `Have admin@atelier.example sign in once to populate gmail_service_auth.`,
      500,
    );
  }
}
