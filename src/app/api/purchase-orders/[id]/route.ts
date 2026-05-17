export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: { manufacturer: true },
  });

  if (!po) {
    return errorResponse("Purchase order not found", 404);
  }

  return jsonResponse(po);
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await parseBody<Record<string, unknown>>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Purchase order not found", 404);
  }

  // Recalculate landed cost if costs change
  const totalCost = body.totalCost !== undefined ? body.totalCost as number : existing.totalCost;
  const shippingCost = body.shippingCost !== undefined ? body.shippingCost as number : existing.shippingCost;

  const po = await prisma.purchaseOrder.update({
    where: { id },
    data: {
      status: body.status !== undefined ? (body.status as "DRAFT" | "SENT" | "CONFIRMED" | "IN_PRODUCTION" | "SHIPPED" | "RECEIVED") : undefined,
      totalUnits: body.totalUnits !== undefined ? body.totalUnits as number : undefined,
      totalCost: body.totalCost !== undefined ? body.totalCost as number : undefined,
      shippingCost: body.shippingCost !== undefined ? body.shippingCost as number : undefined,
      landedCostTotal: totalCost + shippingCost,
      estimatedReadyDate: body.estimatedReadyDate !== undefined ? body.estimatedReadyDate ? new Date(body.estimatedReadyDate as string) : null : undefined,
      actualShipDate: body.actualShipDate !== undefined ? body.actualShipDate ? new Date(body.actualShipDate as string) : null : undefined,
      trackingNumber: body.trackingNumber !== undefined ? (body.trackingNumber as string)?.trim() || null : undefined,
      shippingCarrier: body.shippingCarrier !== undefined ? (body.shippingCarrier as string)?.trim() || null : undefined,
      notes: body.notes !== undefined ? (body.notes as string)?.trim() || null : undefined,
      active: body.active !== undefined ? body.active as boolean : undefined,
    },
    include: { manufacturer: true },
  });

  return jsonResponse(po);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Purchase order not found", 404);
  }

  const po = await prisma.purchaseOrder.update({
    where: { id },
    data: { active: false },
  });

  return jsonResponse(po);
}
