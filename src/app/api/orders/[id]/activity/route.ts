export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { logActivity } from "@/lib/order-helpers";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id: orderId } = await params;

  const logs = await prisma.activityLog.findMany({
    where: { orderId },
    orderBy: { createdAt: "desc" },
  });

  return jsonResponse(logs);
}

export async function POST(request: NextRequest, { params }: Params) {
  const { id: orderId } = await params;
  const body = await parseBody<{
    user: string;
    action: string;
    metadata?: Record<string, unknown>;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  if (!body.action?.trim()) {
    return errorResponse("Action text is required");
  }

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    return errorResponse("Order not found", 404);
  }

  await logActivity({
    orderId,
    clientId: order.clientId,
    eventType: "NOTE",
    user: body.user || "system",
    action: body.action.trim(),
    metadata: body.metadata,
  });

  return jsonResponse({ success: true }, 201);
}
