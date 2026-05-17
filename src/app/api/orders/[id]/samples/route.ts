export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { logActivity } from "@/lib/order-helpers";
import { SampleType, SampleSource, SampleDirection } from "@prisma/client";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id: orderId } = await params;

  const samples = await prisma.sample.findMany({
    where: { orderId },
    orderBy: { createdAt: "desc" },
  });

  return jsonResponse(samples);
}

export async function POST(request: NextRequest, { params }: Params) {
  const { id: orderId } = await params;
  const body = await parseBody<{
    sampleType: SampleType;
    sampleSource: SampleSource;
    direction: SampleDirection;
    requestedDate?: string;
    cost?: number;
    notes?: string;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    return errorResponse("Order not found", 404);
  }

  // Custom samples require a cost
  if (body.sampleSource === "CUSTOM" && (body.cost === undefined || body.cost === null)) {
    return errorResponse("Cost is required for custom samples");
  }

  const sample = await prisma.sample.create({
    data: {
      orderId,
      sampleType: body.sampleType,
      sampleSource: body.sampleSource,
      direction: body.direction,
      requestedDate: body.requestedDate ? new Date(body.requestedDate) : new Date(),
      cost: body.sampleSource === "CUSTOM" ? body.cost : null,
      feedbackNotes: body.notes?.trim() || null,
    },
  });

  await logActivity({
    orderId,
    clientId: order.clientId,
    eventType: "SAMPLE_EVENT",
    user: "system",
    action: `${body.sampleType.toLowerCase()} sample (${body.sampleSource.toLowerCase()}) requested`,
    metadata: { sample_id: sample.id, action: "created", source: body.sampleSource },
  });

  return jsonResponse(sample, 201);
}
