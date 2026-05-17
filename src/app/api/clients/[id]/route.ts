export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      orders: {
        where: { active: true },
        orderBy: { createdAt: "desc" },
        include: { financials: true },
      },
      clientPricings: {
        include: { product: true },
      },
      creditNotes: {
        orderBy: { createdAt: "desc" },
      },
      activityLogs: {
        where: { eventType: "EMAIL_LOGGED" },
        orderBy: { createdAt: "desc" },
        take: 50,
      },
    },
  });

  if (!client) {
    return errorResponse("Client not found", 404);
  }

  return jsonResponse(client);
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await parseBody<Record<string, unknown>>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const existing = await prisma.client.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Client not found", 404);
  }

  // Check for duplicate email if email is changing
  if (body.contactEmail !== undefined && body.contactEmail !== existing.contactEmail) {
    const emailStr = (body.contactEmail as string)?.trim();
    if (emailStr) {
      const duplicate = await prisma.client.findFirst({
        where: { contactEmail: emailStr, active: true, id: { not: id } },
      });
      if (duplicate) {
        return errorResponse("A client with this email already exists");
      }
    }
  }

  const client = await prisma.client.update({
    where: { id },
    data: {
      name: body.name !== undefined ? String(body.name).trim() : undefined,
      contactName: body.contactName !== undefined ? (body.contactName as string)?.trim() || null : undefined,
      contactEmail: body.contactEmail !== undefined ? (body.contactEmail as string)?.trim() || null : undefined,
      contactPhone: body.contactPhone !== undefined ? (body.contactPhone as string)?.trim() || null : undefined,
      shippingAddress: body.shippingAddress !== undefined ? (body.shippingAddress as Prisma.InputJsonValue) : undefined,
      billingAddress: body.billingAddress !== undefined ? (body.billingAddress as Prisma.InputJsonValue) : undefined,
      pipelineStage: body.pipelineStage !== undefined ? body.pipelineStage as "PROSPECT" | "SAMPLING" | "ACTIVE" | "INACTIVE" | "CHURNED" : undefined,
      accountManager: body.accountManager !== undefined ? (body.accountManager as string)?.trim() || null : undefined,
      paymentTerms: body.paymentTerms !== undefined ? (body.paymentTerms as string)?.trim() || null : undefined,
      defaultDiscountPct: body.defaultDiscountPct !== undefined ? body.defaultDiscountPct as number : undefined,
      deliveryNotificationEnabled: body.deliveryNotificationEnabled !== undefined ? body.deliveryNotificationEnabled as boolean : undefined,
      deliveryNotificationEmail: body.deliveryNotificationEmail !== undefined ? (body.deliveryNotificationEmail as string)?.trim() || null : undefined,
      notes: body.notes !== undefined ? (body.notes as string)?.trim() || null : undefined,
      active: body.active !== undefined ? body.active as boolean : undefined,
      excludeFromStats: body.excludeFromStats !== undefined ? body.excludeFromStats as boolean : undefined,
    },
  });

  return jsonResponse(client);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const existing = await prisma.client.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Client not found", 404);
  }

  const client = await prisma.client.update({
    where: { id },
    data: { active: false },
  });

  return jsonResponse(client);
}
