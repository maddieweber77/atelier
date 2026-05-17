export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const manufacturer = await prisma.manufacturer.findUnique({
    where: { id },
    include: {
      products: { where: { active: true }, orderBy: { name: "asc" } },
      orders: {
        where: { active: true },
        include: {
          client: { select: { id: true, name: true } },
          financials: { select: { invoiceTotal: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!manufacturer) {
    return errorResponse("Manufacturer not found", 404);
  }

  return jsonResponse(manufacturer);
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await parseBody<Record<string, unknown>>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const existing = await prisma.manufacturer.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Manufacturer not found", 404);
  }

  const manufacturer = await prisma.manufacturer.update({
    where: { id },
    data: {
      name: body.name !== undefined ? String(body.name).trim() : undefined,
      contactName: body.contactName !== undefined ? (body.contactName as string)?.trim() || null : undefined,
      contactEmail: body.contactEmail !== undefined ? (body.contactEmail as string)?.trim() || null : undefined,
      contactPhone: body.contactPhone !== undefined ? (body.contactPhone as string)?.trim() || null : undefined,
      address: body.address !== undefined ? (body.address as Prisma.InputJsonValue) : undefined,
      country: body.country !== undefined ? (body.country as string)?.trim() || null : undefined,
      productTypes: body.productTypes !== undefined ? (body.productTypes as Prisma.InputJsonValue) : undefined,
      defaultLeadTimeDays: body.defaultLeadTimeDays !== undefined ? body.defaultLeadTimeDays as number : undefined,
      defaultShippingDays: body.defaultShippingDays !== undefined ? body.defaultShippingDays as number : undefined,
      paymentTerms: body.paymentTerms !== undefined ? (body.paymentTerms as string)?.trim() || null : undefined,
      currency: body.currency !== undefined ? body.currency as string : undefined,
      notes: body.notes !== undefined ? (body.notes as string)?.trim() || null : undefined,
      active: body.active !== undefined ? body.active as boolean : undefined,
    },
  });

  return jsonResponse(manufacturer);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const existing = await prisma.manufacturer.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Manufacturer not found", 404);
  }

  // Soft delete
  const manufacturer = await prisma.manufacturer.update({
    where: { id },
    data: { active: false },
  });

  return jsonResponse(manufacturer);
}
