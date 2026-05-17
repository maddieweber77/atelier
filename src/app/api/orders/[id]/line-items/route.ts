export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { recalculateFinancials, resolvePrice } from "@/lib/order-helpers";
import { ProductType } from "@prisma/client";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const { id: orderId } = await params;
  const body = await parseBody<{
    productId?: string;
    productType: ProductType;
    style?: string;
    size?: string;
    trimColor?: string;
    quantity: number;
    unitCost?: number;
    unitPrice?: number;
    notes?: string;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    return errorResponse("Order not found", 404);
  }

  if (!body.quantity || body.quantity <= 0) {
    return errorResponse("Quantity must be positive");
  }

  // Resolve pricing
  let unitCost = body.unitCost ?? 0;
  let unitPrice = body.unitPrice ?? 0;

  if (body.productId) {
    const resolved = await resolvePrice(order.clientId, body.productId);
    if (resolved) {
      unitCost = body.unitCost ?? resolved.unitCost;
      unitPrice = body.unitPrice ?? resolved.unitPrice;
    }
  }

  const lineItem = await prisma.orderLineItem.create({
    data: {
      orderId,
      productId: body.productId || null,
      productType: body.productType,
      style: body.style?.trim() || null,
      size: body.size?.trim() || null,
      trimColor: body.trimColor?.trim() || null,
      quantity: body.quantity,
      unitCost,
      unitPrice,
      notes: body.notes?.trim() || null,
    },
    include: { product: true },
  });

  await recalculateFinancials(orderId);

  return jsonResponse(lineItem, 201);
}
