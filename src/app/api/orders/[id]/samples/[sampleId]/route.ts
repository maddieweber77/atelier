export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { logActivity } from "@/lib/order-helpers";
import { SampleStatus } from "@prisma/client";

type Params = { params: Promise<{ id: string; sampleId: string }> };

export async function PUT(request: NextRequest, { params }: Params) {
  const { id: orderId, sampleId } = await params;
  const body = await parseBody<Record<string, unknown>>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const existing = await prisma.sample.findFirst({
    where: { id: sampleId, orderId },
  });
  if (!existing) {
    return errorResponse("Sample not found", 404);
  }

  const order = await prisma.order.findUnique({ where: { id: orderId } });

  // Track status change for logging
  const oldStatus = existing.status;
  const newStatus = body.status as SampleStatus | undefined;

  const sample = await prisma.sample.update({
    where: { id: sampleId },
    data: {
      status: newStatus || undefined,
      shippedDate: body.shippedDate !== undefined ? body.shippedDate ? new Date(body.shippedDate as string) : null : undefined,
      deliveredDate: body.deliveredDate !== undefined ? body.deliveredDate ? new Date(body.deliveredDate as string) : null : undefined,
      trackingNumber: body.trackingNumber !== undefined ? (body.trackingNumber as string)?.trim() || null : undefined,
      shippingCarrier: body.shippingCarrier !== undefined ? (body.shippingCarrier as string)?.trim() || null : undefined,
      feedbackNotes: body.feedbackNotes !== undefined ? (body.feedbackNotes as string)?.trim() || null : undefined,
      cost: body.cost !== undefined ? body.cost as number : undefined,
      invoiceSent: body.invoiceSent !== undefined ? body.invoiceSent as boolean : undefined,
      invoicePaid: body.invoicePaid !== undefined ? body.invoicePaid as boolean : undefined,
      quickbooksInvoiceId: body.quickbooksInvoiceId !== undefined ? body.quickbooksInvoiceId as string : undefined,
    },
  });

  // Log status change
  if (newStatus && newStatus !== oldStatus && order) {
    await logActivity({
      orderId,
      clientId: order.clientId,
      eventType: "SAMPLE_EVENT",
      user: (body._user as string) || "system",
      action: `Sample status → ${newStatus.toLowerCase()}`,
      metadata: {
        sample_id: sampleId,
        action: newStatus.toLowerCase(),
        from: oldStatus,
        to: newStatus,
      },
    });
  }

  return jsonResponse(sample);
}
