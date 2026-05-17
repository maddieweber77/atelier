export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody, getSearchParams, toJsonInput } from "@/lib/api-helpers";
import { ProductType, Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const params = getSearchParams(request);

  const where: Record<string, unknown> = {};

  if (params.active !== undefined) {
    where.active = params.active === "true";
  } else {
    where.active = true;
  }

  if (params.productType) {
    where.productType = params.productType as ProductType;
  }

  if (params.manufacturerId) {
    where.manufacturerId = params.manufacturerId;
  }

  const products = await prisma.product.findMany({
    where,
    include: { manufacturer: true },
    orderBy: { name: "asc" },
  });

  return jsonResponse(products);
}

export async function POST(request: NextRequest) {
  const body = await parseBody<{
    name: string;
    productType: ProductType;
    category?: string;
    description?: string;
    baseCost: number;
    basePrice: number;
    availableSizes?: string[];
    customizableFields?: Record<string, unknown>;
    manufacturerId?: string;
    manufacturerSku?: string;
    moq?: number;
    estimatedProductionDays?: number;
    estimatedShippingDays?: number;
    landedCostEstimate?: number;
    notes?: string;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  if (!body.name?.trim()) {
    return errorResponse("Name is required");
  }

  if (!body.productType) {
    return errorResponse("Product type is required");
  }

  if (body.baseCost === undefined || body.baseCost < 0) {
    return errorResponse("Base cost must be zero or positive");
  }

  if (body.basePrice === undefined || body.basePrice < 0) {
    return errorResponse("Base price must be zero or positive");
  }

  if (body.moq !== undefined && body.moq < 0) {
    return errorResponse("MOQ cannot be negative");
  }

  const product = await prisma.product.create({
    data: {
      name: body.name.trim(),
      productType: body.productType,
      category: (body.category as "WOMENS" | "MENS" | "UNISEX" | "CHILDRENS" | "BABY") || "UNISEX",
      description: body.description?.trim() || null,
      baseCost: body.baseCost,
      basePrice: body.basePrice,
      availableSizes: body.availableSizes || [],
      customizableFields: body.customizableFields ? (body.customizableFields as Prisma.InputJsonValue) : Prisma.JsonNull,
      manufacturerId: body.manufacturerId || null,
      manufacturerSku: body.manufacturerSku?.trim() || null,
      moq: body.moq || 0,
      estimatedProductionDays: body.estimatedProductionDays || null,
      estimatedShippingDays: body.estimatedShippingDays || null,
      landedCostEstimate: body.landedCostEstimate || null,
      notes: body.notes?.trim() || null,
    },
    include: { manufacturer: true },
  });

  return jsonResponse(product, 201);
}
