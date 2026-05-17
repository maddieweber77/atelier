export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody, getSearchParams } from "@/lib/api-helpers";
import { getNextOrderNumber, recalculateFinancials, resolvePrice, logActivity } from "@/lib/order-helpers";
import { ProductionStatus, InvoiceStatus, OrderType, ProductType } from "@prisma/client";

export async function GET(request: NextRequest) {
  const params = getSearchParams(request);

  const where: Record<string, unknown> = { active: true };

  if (params.productionStatus) {
    where.productionStatus = params.productionStatus as ProductionStatus;
  }
  if (params.invoiceStatus) {
    where.invoiceStatus = params.invoiceStatus as InvoiceStatus;
  }
  if (params.clientId) {
    where.clientId = params.clientId;
  }
  if (params.manufacturerId) {
    where.manufacturerId = params.manufacturerId;
  }
  if (params.clientActionRequired === "true") {
    where.clientActionRequired = true;
  }

  const orders = await prisma.order.findMany({
    where,
    include: {
      client: { select: { id: true, name: true, accountManager: true } },
      manufacturer: { select: { id: true, name: true } },
      financials: true,
      _count: { select: { lineItems: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return jsonResponse(orders);
}

export async function POST(request: NextRequest) {
  const body = await parseBody<{
    clientId: string;
    dealName?: string;
    orderType?: OrderType;
    originalOrderId?: string;
    designer?: string;
    manufacturerId?: string;
    poNumber?: string;
    notes?: string;
    isSample?: boolean;
    lineItems?: Array<{
      productId?: string;
      productType: ProductType;
      style?: string;
      size?: string;
      trimColor?: string;
      quantity: number;
      unitCost?: number;
      unitPrice?: number;
      notes?: string;
    }>;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  if (!body.clientId) {
    return errorResponse("Client ID is required");
  }

  // Verify client exists
  const client = await prisma.client.findUnique({ where: { id: body.clientId } });
  if (!client) {
    return errorResponse("Client not found", 404);
  }

  const orderNumber = await getNextOrderNumber();

  // Create the order
  const order = await prisma.order.create({
    data: {
      clientId: body.clientId,
      orderNumber,
      dealName: body.dealName?.trim() || null,
      orderType: body.orderType || "NEW",
      originalOrderId: body.originalOrderId || null,
      designer: body.designer?.trim() || null,
      manufacturerId: body.manufacturerId || null,
      poNumber: body.poNumber?.trim() || null,
      notes: body.notes?.trim() || null,
      isSample: body.isSample ?? false,
    },
  });

  // Create line items if provided
  if (body.lineItems?.length) {
    for (const item of body.lineItems) {
      if (!item.quantity || item.quantity <= 0) {
        continue;
      }

      // Resolve pricing
      let unitCost = item.unitCost ?? 0;
      let unitPrice = item.unitPrice ?? 0;

      if (item.productId) {
        const resolved = await resolvePrice(body.clientId, item.productId);
        if (resolved) {
          unitCost = item.unitCost ?? resolved.unitCost;
          unitPrice = item.unitPrice ?? resolved.unitPrice;
        }
      }

      await prisma.orderLineItem.create({
        data: {
          orderId: order.id,
          productId: item.productId || null,
          productType: item.productType,
          style: item.style?.trim() || null,
          size: item.size?.trim() || null,
          trimColor: item.trimColor?.trim() || null,
          quantity: item.quantity,
          unitCost,
          unitPrice,
          notes: item.notes?.trim() || null,
        },
      });
    }

    await recalculateFinancials(order.id);
  } else {
    // Create empty financials record
    await prisma.orderFinancials.create({
      data: { orderId: order.id },
    });
  }

  // Log creation
  await logActivity({
    orderId: order.id,
    clientId: body.clientId,
    eventType: "STATUS_CHANGE",
    user: "system",
    action: `Order ${orderNumber} created`,
    metadata: { field: "production_status", from: null, to: "DESIGN_IN_PROGRESS" },
  });

  // Fetch complete order with relations
  const fullOrder = await prisma.order.findUnique({
    where: { id: order.id },
    include: {
      client: true,
      lineItems: { include: { product: true } },
      financials: true,
      manufacturer: true,
    },
  });

  return jsonResponse(fullOrder, 201);
}
