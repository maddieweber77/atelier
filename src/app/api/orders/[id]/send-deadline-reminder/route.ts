export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse } from "@/lib/api-helpers";
import { buildReminderEmail } from "@/lib/deadline-reminders";
import { sendServiceEmail } from "@/lib/gmail-service";

/**
 * POST /api/orders/[id]/send-deadline-reminder
 *
 * Manually trigger a deadline-reminder email for a single order. Useful
 * for: testing, one-off urgent reminders, or sending a reminder for an
 * order outside the auto-window (e.g., for a different stakeholder).
 *
 * Always sends FROM admin@atelier.example (the service account) so
 * behavior matches the cron path. Updates lastDeadlineReminderSent on
 * success so the cron knows about it.
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      client: { select: { name: true } },
      manufacturer: { select: { name: true } },
    },
  });

  if (!order) return errorResponse("Order not found", 404);
  if (!order.deliveryDeadline) {
    return errorResponse("This order has no delivery deadline set.", 400);
  }

  const email = buildReminderEmail({
    orderNumber: order.orderNumber,
    dealName: order.dealName,
    clientName: order.client.name,
    productionStatus: order.productionStatus,
    deliveryDeadline: order.deliveryDeadline,
    manufacturerName: order.manufacturer?.name ?? null,
  });

  try {
    await sendServiceEmail({
      to: "admin@atelier.example",
      subject: email.subject,
      body: email.body,
    });

    await prisma.order.update({
      where: { id },
      data: { lastDeadlineReminderSent: new Date() },
    });

    return jsonResponse({ success: true, subject: email.subject });
  } catch (err) {
    return errorResponse(
      err instanceof Error ? err.message : "Failed to send reminder",
      500,
    );
  }
}
