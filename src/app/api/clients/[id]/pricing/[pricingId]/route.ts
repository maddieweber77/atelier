export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";

type Params = { params: Promise<{ id: string; pricingId: string }> };

export async function PUT(request: NextRequest, { params }: Params) {
  const { id: clientId, pricingId } = await params;
  const body = await parseBody<Record<string, unknown>>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const existing = await prisma.clientPricing.findFirst({
    where: { id: pricingId, clientId },
  });
  if (!existing) {
    return errorResponse("Pricing not found", 404);
  }

  const pricing = await prisma.clientPricing.update({
    where: { id: pricingId },
    data: {
      customPrice: body.customPrice !== undefined ? body.customPrice as number : undefined,
      customCost: body.customCost !== undefined ? body.customCost as number | null : undefined,
      notes: body.notes !== undefined ? (body.notes as string)?.trim() || null : undefined,
    },
    include: { product: true },
  });

  return jsonResponse(pricing);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id: clientId, pricingId } = await params;

  const existing = await prisma.clientPricing.findFirst({
    where: { id: pricingId, clientId },
  });
  if (!existing) {
    return errorResponse("Pricing not found", 404);
  }

  await prisma.clientPricing.delete({ where: { id: pricingId } });

  return jsonResponse({ success: true });
}
