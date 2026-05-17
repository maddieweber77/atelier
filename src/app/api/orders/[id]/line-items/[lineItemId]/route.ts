export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { recalculateFinancials } from "@/lib/order-helpers";

type Params = { params: Promise<{ id: string; lineItemId: string }> };

export async function PUT(request: NextRequest, { params }: Params) {
  const { id: orderId, lineItemId } = await params;
  const body = await parseBody<Record<string, unknown>>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const existing = await prisma.orderLineItem.findFirst({
    where: { id: lineItemId, orderId },
  });
  if (!existing) {
    return errorResponse("Line item not found", 404);
  }

  if (body.quantity !== undefined && (body.quantity as number) <= 0) {
    return errorResponse("Quantity must be positive");
  }

  const lineItem = await prisma.orderLineItem.update({
    where: { id: lineItemId },
    data: {
      productType: body.productType !== undefined ? (body.productType as "PAJAMAS" | "SWEATER" | "POLO" | "DRESS" | "ROBE" | "OTHER") : undefined,
      style: body.style !== undefined ? (body.style as string)?.trim() || null : undefined,
      size: body.size !== undefined ? (body.size as string)?.trim() || null : undefined,
      trimColor: body.trimColor !== undefined ? (body.trimColor as string)?.trim() || null : undefined,
      quantity: body.quantity !== undefined ? body.quantity as number : undefined,
      unitCost: body.unitCost !== undefined ? body.unitCost as number : undefined,
      unitPrice: body.unitPrice !== undefined ? body.unitPrice as number : undefined,
      notes: body.notes !== undefined ? (body.notes as string)?.trim() || null : undefined,
    },
    include: { product: true },
  });

  await recalculateFinancials(orderId);

  return jsonResponse(lineItem);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id: orderId, lineItemId } = await params;

  const existing = await prisma.orderLineItem.findFirst({
    where: { id: lineItemId, orderId },
  });
  if (!existing) {
    return errorResponse("Line item not found", 404);
  }

  await prisma.orderLineItem.delete({ where: { id: lineItemId } });
  await recalculateFinancials(orderId);

  return jsonResponse({ success: true });
}
