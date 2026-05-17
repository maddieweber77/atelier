export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { logActivity } from "@/lib/order-helpers";
import { ProductionStatus, InvoiceStatus } from "@prisma/client";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      client: true,
      lineItems: { include: { product: true } },
      financials: true,
      manufacturer: true,
      samples: { orderBy: { createdAt: "desc" } },
      activityLogs: { orderBy: { createdAt: "desc" }, take: 50 },
      creditNotes: true,
      originalOrder: { select: { id: true, orderNumber: true } },
      reorders: { select: { id: true, orderNumber: true } },
    },
  });

  if (!order) {
    return errorResponse("Order not found", 404);
  }

  return jsonResponse(order);
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await parseBody<Record<string, unknown>>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const existing = await prisma.order.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Order not found", 404);
  }

  // Track status changes for activity logging
  const statusChanges: Array<{ field: string; from: string; to: string }> = [];

  if (body.productionStatus && body.productionStatus !== existing.productionStatus) {
    statusChanges.push({
      field: "production_status",
      from: existing.productionStatus,
      to: body.productionStatus as string,
    });
  }

  if (body.invoiceStatus && body.invoiceStatus !== existing.invoiceStatus) {
    statusChanges.push({
      field: "invoice_status",
      from: existing.invoiceStatus,
      to: body.invoiceStatus as string,
    });
  }

  // Auto-set milestone dates when entering specific stages
  const autoSetDates: Record<string, Date | undefined> = {};
  if (body.productionStatus === "IN_PRODUCTION" && existing.productionStatus !== "IN_PRODUCTION") {
    autoSetDates.inProductionDate = new Date();
    // Also auto-set the delivery deadline if the user hasn't picked one.
    // 60 calendar days out, snapped to the next weekday. User can override
    // later via Edit Dates.
    if (!existing.deliveryDeadline) {
      const { computeDefaultDeliveryDeadline } = await import(
        "@/lib/delivery-deadline-defaults"
      );
      autoSetDates.deliveryDeadline = computeDefaultDeliveryDeadline(new Date());
    }
  }
  if (body.productionStatus === "DELIVERED" && existing.productionStatus !== "DELIVERED" && !existing.deliveredDate) {
    autoSetDates.deliveredDate = new Date();
  }

  const order = await prisma.order.update({
    where: { id },
    data: {
      productionStatus: body.productionStatus !== undefined ? body.productionStatus as ProductionStatus : undefined,
      invoiceStatus: body.invoiceStatus !== undefined ? body.invoiceStatus as InvoiceStatus : undefined,
      dealName: body.dealName !== undefined ? (body.dealName as string)?.trim() || null : undefined,
      ...autoSetDates,
      designer: body.designer !== undefined ? (body.designer as string)?.trim() || null : undefined,
      dealOwner: body.dealOwner !== undefined ? (body.dealOwner as string)?.trim() || null : undefined,
      designVersion: body.designVersion !== undefined ? (body.designVersion as string)?.trim() || null : undefined,
      manufacturerId: body.manufacturerId !== undefined ? body.manufacturerId as string : undefined,
      firstContactDate: body.firstContactDate !== undefined ? body.firstContactDate ? new Date(body.firstContactDate as string) : null : undefined,
      orderPlacedDate: body.orderPlacedDate !== undefined ? body.orderPlacedDate ? new Date(body.orderPlacedDate as string) : null : undefined,
      estimatedShipDate: body.estimatedShipDate !== undefined ? body.estimatedShipDate ? new Date(body.estimatedShipDate as string) : null : undefined,
      actualShipDate: body.actualShipDate !== undefined ? body.actualShipDate ? new Date(body.actualShipDate as string) : null : undefined,
      deliveredDate: body.deliveredDate !== undefined ? body.deliveredDate ? new Date(body.deliveredDate as string) : null : undefined,
      invoicedDate: body.invoicedDate !== undefined ? body.invoicedDate ? new Date(body.invoicedDate as string) : null : undefined,
      invoicePaidDate: body.invoicePaidDate !== undefined ? body.invoicePaidDate ? new Date(body.invoicePaidDate as string) : null : undefined,
      specialDeadline: body.specialDeadline !== undefined ? body.specialDeadline ? new Date(body.specialDeadline as string) : null : undefined,
      specialDeadlineNote: body.specialDeadlineNote !== undefined ? (body.specialDeadlineNote as string)?.trim() || null : undefined,
      deliveryDeadline: body.deliveryDeadline !== undefined ? body.deliveryDeadline ? new Date(body.deliveryDeadline as string) : null : undefined,
      trackingNumber: body.trackingNumber !== undefined ? (body.trackingNumber as string)?.trim() || null : undefined,
      shippingCarrier: body.shippingCarrier !== undefined ? (body.shippingCarrier as string)?.trim() || null : undefined,
      poNumber: body.poNumber !== undefined ? (body.poNumber as string)?.trim() || null : undefined,
      notes: body.notes !== undefined ? (body.notes as string)?.trim() || null : undefined,
      active: body.active !== undefined ? body.active as boolean : undefined,
      lastCheckinDate: body.lastCheckinDate !== undefined ? body.lastCheckinDate ? new Date(body.lastCheckinDate as string) : null : undefined,
      reorderDismissed: body.reorderDismissed !== undefined ? body.reorderDismissed as boolean : undefined,
      isSample: body.isSample !== undefined ? body.isSample as boolean : undefined,
    },
    include: {
      client: true,
      lineItems: { include: { product: true } },
      financials: true,
      manufacturer: true,
    },
  });

  // Update financials if manufacturer cost is provided
  if (body.manufacturerCostTotal !== undefined) {
    const costValue = Number(body.manufacturerCostTotal) || 0;
    if (order.financials) {
      await prisma.orderFinancials.update({
        where: { id: order.financials.id },
        data: { manufacturerCostTotal: costValue },
      });
    } else {
      await prisma.orderFinancials.create({
        data: { orderId: id, manufacturerCostTotal: costValue },
      });
    }
  }

  // Update manufacturer amount paid if provided
  if (body.manufacturerAmountPaid !== undefined) {
    const amountValue = Number(body.manufacturerAmountPaid) || 0;
    if (order.financials) {
      await prisma.orderFinancials.update({
        where: { id: order.financials.id },
        data: { manufacturerAmountPaid: amountValue },
      });
    } else {
      await prisma.orderFinancials.create({
        data: { orderId: id, manufacturerAmountPaid: amountValue },
      });
    }
  }

  // Log each status change as a separate activity
  for (const change of statusChanges) {
    const label = change.field === "production_status" ? "Production status" : "Invoice status";
    await logActivity({
      orderId: id,
      clientId: order.clientId,
      eventType: change.field === "production_status" ? "STATUS_CHANGE" : "INVOICE_CHANGE",
      user: (body._user as string) || "system",
      action: `${label} → ${change.to.replace(/_/g, " ").toLowerCase()}`,
      metadata: change,
    });
  }

  return jsonResponse(order);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const existing = await prisma.order.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Order not found", 404);
  }

  const order = await prisma.order.update({
    where: { id },
    data: { active: false },
  });

  return jsonResponse(order);
}
