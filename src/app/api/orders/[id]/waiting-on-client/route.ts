export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { logActivity } from "@/lib/order-helpers";
import { getNextFollowupDate } from "@/lib/utils";
import { ClientActionType } from "@prisma/client";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const { id: orderId } = await params;
  const body = await parseBody<{
    actionType: ClientActionType;
    notes?: string;
  }>(request);

  if (!body) return errorResponse("Invalid request body");
  if (!body.actionType) return errorResponse("Action type is required");

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return errorResponse("Order not found", 404);

  const now = new Date();
  const nextFollowup = getNextFollowupDate(now, 0);

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: {
      clientActionRequired: true,
      clientActionType: body.actionType,
      clientActionSince: now,
      clientFollowupCount: 0,
      clientLastFollowup: null,
      clientNextFollowup: nextFollowup,
    },
  });

  await logActivity({
    orderId,
    clientId: order.clientId,
    eventType: "SYSTEM",
    user: (body as Record<string, unknown>)._user as string || "system",
    action: `Marked as waiting on client: ${body.actionType.replace(/_/g, " ").toLowerCase()}`,
    metadata: { actionType: body.actionType, nextFollowup: nextFollowup.toISOString() },
  });

  return jsonResponse(updated);
}
