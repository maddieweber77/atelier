export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const product = await prisma.product.findUnique({
    where: { id },
    include: { manufacturer: true },
  });

  if (!product) {
    return errorResponse("Product not found", 404);
  }

  return jsonResponse(product);
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await parseBody<Record<string, unknown>>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Product not found", 404);
  }

  if (body.moq !== undefined && (body.moq as number) < 0) {
    return errorResponse("MOQ cannot be negative");
  }

  const product = await prisma.product.update({
    where: { id },
    data: {
      name: body.name !== undefined ? String(body.name).trim() : undefined,
      productType: body.productType !== undefined ? (body.productType as "PAJAMAS" | "SWEATER" | "POLO" | "DRESS" | "ROBE" | "OTHER") : undefined,
      description: body.description !== undefined ? (body.description as string)?.trim() || null : undefined,
      baseCost: body.baseCost !== undefined ? body.baseCost as number : undefined,
      basePrice: body.basePrice !== undefined ? body.basePrice as number : undefined,
      availableSizes: body.availableSizes !== undefined ? (body.availableSizes as Prisma.InputJsonValue) : undefined,
      customizableFields: body.customizableFields !== undefined ? (body.customizableFields as Prisma.InputJsonValue) : undefined,
      manufacturerId: body.manufacturerId !== undefined ? body.manufacturerId as string : undefined,
      manufacturerSku: body.manufacturerSku !== undefined ? (body.manufacturerSku as string)?.trim() || null : undefined,
      moq: body.moq !== undefined ? body.moq as number : undefined,
      estimatedProductionDays: body.estimatedProductionDays !== undefined ? body.estimatedProductionDays as number : undefined,
      estimatedShippingDays: body.estimatedShippingDays !== undefined ? body.estimatedShippingDays as number : undefined,
      landedCostEstimate: body.landedCostEstimate !== undefined ? body.landedCostEstimate as number : undefined,
      active: body.active !== undefined ? body.active as boolean : undefined,
      notes: body.notes !== undefined ? (body.notes as string)?.trim() || null : undefined,
    },
    include: { manufacturer: true },
  });

  return jsonResponse(product);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Product not found", 404);
  }

  const product = await prisma.product.update({
    where: { id },
    data: { active: false },
  });

  return jsonResponse(product);
}
