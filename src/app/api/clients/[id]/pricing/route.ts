export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id: clientId } = await params;

  const pricings = await prisma.clientPricing.findMany({
    where: { clientId },
    include: { product: true },
    orderBy: { product: { name: "asc" } },
  });

  return jsonResponse(pricings);
}

export async function POST(request: NextRequest, { params }: Params) {
  const { id: clientId } = await params;
  const body = await parseBody<{
    productId: string;
    customPrice: number;
    customCost?: number;
    notes?: string;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  if (!body.productId) {
    return errorResponse("Product is required");
  }

  if (body.customPrice === undefined || body.customPrice < 0) {
    return errorResponse("Custom price must be zero or positive");
  }

  // Check for duplicate
  const existing = await prisma.clientPricing.findUnique({
    where: { clientId_productId: { clientId, productId: body.productId } },
  });
  if (existing) {
    return errorResponse("Pricing override already exists for this client and product");
  }

  const pricing = await prisma.clientPricing.create({
    data: {
      clientId,
      productId: body.productId,
      customPrice: body.customPrice,
      customCost: body.customCost || null,
      notes: body.notes?.trim() || null,
    },
    include: { product: true },
  });

  return jsonResponse(pricing, 201);
}
