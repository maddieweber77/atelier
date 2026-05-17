export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { logActivity } from "@/lib/order-helpers";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const { id: orderId } = await params;
  const body = await parseBody<{ notes?: string }>(request);

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return errorResponse("Order not found", 404);
  if (!order.clientActionRequired) return errorResponse("Order is not waiting on client");

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: {
      clientActionRequired: false,
      clientActionType: null,
      clientActionSince: null,
      clientFollowupCount: 0,
      clientLastFollowup: null,
      clientNextFollowup: null,
    },
  });

  await logActivity({
    orderId,
    clientId: order.clientId,
    eventType: "SYSTEM",
    user: (body as Record<string, unknown>)?._user as string || "system",
    action: `Client responded — resumed from "${order.clientActionType?.replace(/_/g, " ").toLowerCase()}"`,
    metadata: { previousActionType: order.clientActionType, followupsNeeded: order.clientFollowupCount },
  });

  return jsonResponse(updated);
}
