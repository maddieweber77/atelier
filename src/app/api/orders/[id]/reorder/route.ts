export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { jsonResponse, errorResponse } from "@/lib/api-helpers";
import { getNextOrderNumber, recalculateFinancials, logActivity } from "@/lib/order-helpers";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, { params }: Params) {
  const { id: originalOrderId } = await params;

  const original = await prisma.order.findUnique({
    where: { id: originalOrderId },
    include: { lineItems: true, client: true },
  });

  if (!original) return errorResponse("Order not found", 404);

  const orderNumber = await getNextOrderNumber();

  // Clone the order
  const newOrder = await prisma.order.create({
    data: {
      clientId: original.clientId,
      orderNumber,
      orderType: "REORDER",
      originalOrderId: original.id,
      designer: original.designer,
      manufacturerId: original.manufacturerId,
      notes: `Reorder of ${original.orderNumber}`,
      designFiles: original.designFiles as Prisma.InputJsonValue,
    },
  });

  // Clone line items
  for (const item of original.lineItems) {
    await prisma.orderLineItem.create({
      data: {
        orderId: newOrder.id,
        productId: item.productId,
        productType: item.productType,
        style: item.style,
        size: item.size,
        trimColor: item.trimColor,
        quantity: item.quantity,
        unitCost: item.unitCost,
        unitPrice: item.unitPrice,
        notes: item.notes,
      },
    });
  }

  await recalculateFinancials(newOrder.id);

  await logActivity({
    orderId: newOrder.id,
    clientId: original.clientId,
    eventType: "SYSTEM",
    user: "system",
    action: `Reorder created from ${original.orderNumber}`,
    metadata: { originalOrderId: original.id, originalOrderNumber: original.orderNumber },
  });

  const fullOrder = await prisma.order.findUnique({
    where: { id: newOrder.id },
    include: {
      client: true,
      lineItems: { include: { product: true } },
      financials: true,
    },
  });

  return jsonResponse(fullOrder, 201);
}
