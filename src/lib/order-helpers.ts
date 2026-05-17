import { prisma } from "@/lib/prisma";
import { generateOrderNumber } from "@/lib/utils";
import { Prisma } from "@prisma/client";

/**
 * Get the next order number by counting existing orders this year
 */
export async function getNextOrderNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `ORD-${year}-`;

  const lastOrder = await prisma.order.findFirst({
    where: { orderNumber: { startsWith: prefix } },
    orderBy: { orderNumber: "desc" },
  });

  let nextSeq = 1;
  if (lastOrder) {
    const lastNum = parseInt(lastOrder.orderNumber.split("-").pop() || "0", 10);
    nextSeq = lastNum + 1;
  }

  return generateOrderNumber(nextSeq);
}

/**
 * Recalculate order financials from line items
 */
export async function recalculateFinancials(orderId: string): Promise<void> {
  const lineItems = await prisma.orderLineItem.findMany({
    where: { orderId },
  });

  const manufacturerCostTotal = lineItems.reduce(
    (sum, item) => sum + item.unitCost * item.quantity,
    0
  );

  const invoiceTotal = lineItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  await prisma.orderFinancials.upsert({
    where: { orderId },
    update: { manufacturerCostTotal, invoiceTotal },
    create: { orderId, manufacturerCostTotal, invoiceTotal },
  });
}

/**
 * Resolve the unit price for a line item.
 * Priority: ClientPricing override > Product base price > manual entry
 */
export async function resolvePrice(
  clientId: string,
  productId: string | null
): Promise<{ unitCost: number; unitPrice: number } | null> {
  if (!productId) return null;

  // Check for client-specific pricing first
  const clientPricing = await prisma.clientPricing.findUnique({
    where: { clientId_productId: { clientId, productId } },
  });

  if (clientPricing) {
    return {
      unitCost: clientPricing.customCost ?? 0,
      unitPrice: clientPricing.customPrice,
    };
  }

  // Fall back to product base pricing
  const product = await prisma.product.findUnique({
    where: { id: productId },
  });

  if (product) {
    return {
      unitCost: product.baseCost,
      unitPrice: product.basePrice,
    };
  }

  return null;
}

/**
 * Log an activity event on an order
 */
export async function logActivity(params: {
  orderId?: string;
  clientId?: string;
  eventType: string;
  user: string;
  action: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await prisma.activityLog.create({
    data: {
      orderId: params.orderId || null,
      clientId: params.clientId || null,
      eventType: params.eventType as "STATUS_CHANGE" | "INVOICE_CHANGE" | "SAMPLE_EVENT" | "FOLLOW_UP" | "EMAIL_LOGGED" | "NOTE" | "FILE_UPLOADED" | "SYSTEM",
      user: params.user,
      action: params.action,
      metadata: params.metadata ? (params.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
    },
  });
}
