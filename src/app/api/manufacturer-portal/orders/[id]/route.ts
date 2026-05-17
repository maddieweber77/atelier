export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { getManufacturerFromRequest } from "@/lib/manufacturer-auth";
import { logActivity } from "@/lib/order-helpers";

type Params = { params: Promise<{ id: string }> };

/** Fields safe to expose to manufacturers */
const SAFE_ORDER_SELECT = {
  id: true,
  orderNumber: true,
  dealName: true,
  productionStatus: true,
  inProductionDate: true,
  estimatedShipDate: true,
  actualShipDate: true,
  trackingNumber: true,
  shippingCarrier: true,
  manufacturerOrderRef: true,
  createdAt: true,
  client: {
    select: { name: true },
  },
  lineItems: {
    select: {
      id: true,
      productType: true,
      style: true,
      size: true,
      trimColor: true,
      quantity: true,
      unitCost: true,
      notes: true,
    },
  },
  financials: {
    select: {
      manufacturerCostTotal: true,
      manufacturerPaid: true,
      manufacturerPaidDate: true,
      manufacturerPaymentRef: true,
      manufacturerAmountPaid: true,
    },
  },
};

/**
 * Activity log query for manufacturer order detail.
 *
 * SECURITY: Only returns entries that originated FROM the manufacturer
 * portal itself (metadata.source = "manufacturer_portal"). Admin-side
 * notes can contain sensitive commentary ("client haggling on price",
 * "find a cheaper manufacturer"); QB sync logs include invoice IDs and
 * dollar amounts. None of that is for manufacturer eyes. The manufacturer
 * only sees their own actions + any admin reply that's been explicitly
 * tagged source=manufacturer_portal.
 */
const ACTIVITY_LOG_QUERY = {
  where: {
    eventType: { in: ["NOTE" as const, "STATUS_CHANGE" as const] },
    metadata: { path: ["source"], equals: "manufacturer_portal" },
  },
  select: {
    id: true,
    user: true,
    action: true,
    metadata: true,
    createdAt: true,
  },
  orderBy: { createdAt: "desc" as const },
  take: 50,
};

/**
 * GET /api/manufacturer-portal/orders/[id]
 * Returns a single order's detail — only if it belongs to this manufacturer.
 */
export async function GET(request: NextRequest, { params }: Params) {
  const auth = await getManufacturerFromRequest(request);
  if (!auth) return errorResponse("Unauthorized", 401);

  const { id } = await params;

  const order = await prisma.order.findFirst({
    where: {
      id,
      manufacturerId: auth.manufacturerId,
      active: true,
    },
    select: {
      ...SAFE_ORDER_SELECT,
      activityLogs: ACTIVITY_LOG_QUERY,
    },
  });

  if (!order) return errorResponse("Order not found", 404);

  return jsonResponse(order);
}

interface UpdateBody {
  estimatedShipDate?: string;
  productionStatus?: string;
  trackingNumber?: string;
  shippingCarrier?: string;
  manufacturerOrderRef?: string;
}

/**
 * PUT /api/manufacturer-portal/orders/[id]
 * Allows manufacturers to update:
 * - estimatedShipDate
 * - productionStatus (only IN_PRODUCTION → SHIPPED)
 * - trackingNumber and shippingCarrier (when marking shipped)
 * - manufacturerOrderRef (their internal order ID)
 */
export async function PUT(request: NextRequest, { params }: Params) {
  const auth = await getManufacturerFromRequest(request);
  if (!auth) return errorResponse("Unauthorized", 401);

  const { id } = await params;
  const body = await parseBody<UpdateBody>(request);
  if (!body) return errorResponse("Invalid request body");

  // Verify the order belongs to this manufacturer
  const order = await prisma.order.findFirst({
    where: {
      id,
      manufacturerId: auth.manufacturerId,
      active: true,
    },
  });

  if (!order) return errorResponse("Order not found", 404);

  // Get the manufacturer user's name for activity logging
  const mfgUser = await prisma.manufacturerUser.findUnique({
    where: { id: auth.userId },
    include: { manufacturer: { select: { name: true } } },
  });
  const userName = mfgUser?.name || mfgUser?.manufacturer.name || "Manufacturer";
  const mfgName = mfgUser?.manufacturer.name || "Unknown";

  // Build update data
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const updateData: Record<string, any> = {};
  const activities: Array<{
    eventType: string;
    action: string;
    metadata: Record<string, unknown>;
  }> = [];

  // Handle status change to SHIPPED
  if (body.productionStatus) {
    if (body.productionStatus !== "SHIPPED") {
      return errorResponse("Can only update status to SHIPPED", 400);
    }
    if (order.productionStatus !== "IN_PRODUCTION" && order.productionStatus !== "MANUFACTURER_PAID") {
      return errorResponse(
        "Order must be in IN_PRODUCTION or MANUFACTURER_PAID status to mark as shipped",
        400
      );
    }
    if (!body.trackingNumber) {
      return errorResponse("Tracking number is required when marking as shipped", 400);
    }

    updateData.productionStatus = "SHIPPED";
    updateData.actualShipDate = new Date();
    updateData.trackingNumber = body.trackingNumber.trim();
    updateData.shippingCarrier = body.shippingCarrier?.trim() || null;

    activities.push({
      eventType: "STATUS_CHANGE",
      action: `Production status → SHIPPED (tracking: ${body.trackingNumber.trim()})`,
      metadata: {
        source: "manufacturer_portal",
        manufacturerName: mfgName,
        manufacturerUserId: auth.userId,
        previousStatus: order.productionStatus,
        newStatus: "SHIPPED",
        trackingNumber: body.trackingNumber.trim(),
        shippingCarrier: body.shippingCarrier?.trim() || null,
      },
    });
  }

  // Handle ship date update
  if (body.estimatedShipDate !== undefined) {
    const newDate = new Date(body.estimatedShipDate);
    if (isNaN(newDate.getTime())) {
      return errorResponse("Invalid date format for estimatedShipDate", 400);
    }
    updateData.estimatedShipDate = newDate;

    activities.push({
      eventType: "STATUS_CHANGE",
      action: `Estimated ship date updated to ${newDate.toISOString().split("T")[0]}`,
      metadata: {
        source: "manufacturer_portal",
        manufacturerName: mfgName,
        manufacturerUserId: auth.userId,
        previousDate: order.estimatedShipDate?.toISOString() || null,
        newDate: newDate.toISOString(),
      },
    });
  }

  // Handle manufacturer order ref update
  if (body.manufacturerOrderRef !== undefined) {
    const ref = body.manufacturerOrderRef?.trim() || null;
    updateData.manufacturerOrderRef = ref;

    activities.push({
      eventType: "NOTE",
      action: ref
        ? `Manufacturer order reference set: ${ref}`
        : "Manufacturer order reference cleared",
      metadata: {
        source: "manufacturer_portal",
        manufacturerName: mfgName,
        manufacturerUserId: auth.userId,
      },
    });
  }

  // Handle tracking number update (without status change)
  if (body.trackingNumber && !body.productionStatus) {
    updateData.trackingNumber = body.trackingNumber.trim();
    if (body.shippingCarrier) {
      updateData.shippingCarrier = body.shippingCarrier.trim();
    }

    activities.push({
      eventType: "NOTE",
      action: `Tracking number updated: ${body.trackingNumber.trim()}`,
      metadata: {
        source: "manufacturer_portal",
        manufacturerName: mfgName,
        manufacturerUserId: auth.userId,
        trackingNumber: body.trackingNumber.trim(),
      },
    });
  }

  if (Object.keys(updateData).length === 0) {
    return errorResponse("No valid fields to update", 400);
  }

  // Apply update
  await prisma.order.update({
    where: { id },
    data: updateData,
  });

  // Log all activities
  for (const activity of activities) {
    await logActivity({
      orderId: id,
      eventType: activity.eventType,
      user: userName,
      action: activity.action,
      metadata: activity.metadata,
    });
  }

  // Return updated order with safe fields
  const updated = await prisma.order.findFirst({
    where: { id, manufacturerId: auth.manufacturerId },
    select: {
      ...SAFE_ORDER_SELECT,
      activityLogs: ACTIVITY_LOG_QUERY,
    },
  });

  return jsonResponse(updated);
}
