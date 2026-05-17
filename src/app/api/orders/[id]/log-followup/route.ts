export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { logActivity } from "@/lib/order-helpers";
import { getNextFollowupDate } from "@/lib/utils";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const { id: orderId } = await params;
  const body = await parseBody<{ method?: string; notes?: string }>(request);

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return errorResponse("Order not found", 404);
  if (!order.clientActionRequired) return errorResponse("Order is not waiting on client");

  const now = new Date();
  const newCount = order.clientFollowupCount + 1;
  const nextFollowup = getNextFollowupDate(now, newCount);

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: {
      clientFollowupCount: newCount,
      clientLastFollowup: now,
      clientNextFollowup: nextFollowup,
    },
  });

  await logActivity({
    orderId,
    clientId: order.clientId,
    eventType: "FOLLOW_UP",
    user: (body as Record<string, unknown>)?._user as string || "system",
    action: `Follow-up #${newCount} sent${body?.method ? ` via ${body.method}` : ""}`,
    metadata: {
      followup_number: newCount,
      method: body?.method || "email",
      next_followup: nextFollowup.toISOString(),
    },
  });

  return jsonResponse(updated);
}
