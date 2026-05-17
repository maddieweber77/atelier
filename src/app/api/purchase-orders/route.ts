export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody, getSearchParams } from "@/lib/api-helpers";
import { generatePONumber } from "@/lib/utils";
import { PurchaseOrderStatus } from "@prisma/client";

export async function GET(request: NextRequest) {
  const params = getSearchParams(request);

  const where: Record<string, unknown> = { active: true };

  if (params.manufacturerId) {
    where.manufacturerId = params.manufacturerId;
  }
  if (params.status) {
    where.status = params.status as PurchaseOrderStatus;
  }

  const purchaseOrders = await prisma.purchaseOrder.findMany({
    where,
    include: { manufacturer: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return jsonResponse(purchaseOrders);
}

export async function POST(request: NextRequest) {
  const body = await parseBody<{
    manufacturerId: string;
    orderIds?: string[];
    shippingCost?: number;
    estimatedReadyDate?: string;
    notes?: string;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  if (!body.manufacturerId) {
    return errorResponse("Manufacturer is required");
  }

  // Generate PO number
  const year = new Date().getFullYear();
  const prefix = `ORD-PO-${year}-`;
  const lastPO = await prisma.purchaseOrder.findFirst({
    where: { poNumber: { startsWith: prefix } },
    orderBy: { poNumber: "desc" },
  });
  let nextSeq = 1;
  if (lastPO) {
    const lastNum = parseInt(lastPO.poNumber.split("-").pop() || "0", 10);
    nextSeq = lastNum + 1;
  }
  const poNumber = generatePONumber(nextSeq);

  // Calculate totals from linked orders
  let totalUnits = 0;
  let totalCost = 0;

  if (body.orderIds?.length) {
    const lineItems = await prisma.orderLineItem.findMany({
      where: { orderId: { in: body.orderIds } },
    });
    totalUnits = lineItems.reduce((sum, item) => sum + item.quantity, 0);
    totalCost = lineItems.reduce(
      (sum, item) => sum + item.unitCost * item.quantity,
      0
    );
  }

  const shippingCost = body.shippingCost || 0;

  const po = await prisma.purchaseOrder.create({
    data: {
      poNumber,
      manufacturerId: body.manufacturerId,
      orderIds: body.orderIds || [],
      totalUnits,
      totalCost,
      shippingCost,
      landedCostTotal: totalCost + shippingCost,
      estimatedReadyDate: body.estimatedReadyDate
        ? new Date(body.estimatedReadyDate)
        : null,
      notes: body.notes?.trim() || null,
    },
    include: { manufacturer: true },
  });

  return jsonResponse(po, 201);
}
