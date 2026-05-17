export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody, getSearchParams, toJsonInput } from "@/lib/api-helpers";
import { ClientPipelineStage } from "@prisma/client";

export async function GET(request: NextRequest) {
  try {
    const params = getSearchParams(request);

    const where: Record<string, unknown> = {};

    if (params.active !== undefined) {
      where.active = params.active === "true";
    } else {
      where.active = true;
    }

    if (params.pipelineStage) {
      where.pipelineStage = params.pipelineStage as ClientPipelineStage;
    }

    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: "insensitive" } },
        { contactName: { contains: params.search, mode: "insensitive" } },
        { contactEmail: { contains: params.search, mode: "insensitive" } },
      ];
    }

    const clients = await prisma.client.findMany({
      where,
      include: {
        _count: { select: { orders: true } },
        orders: {
          where: { active: true, productionStatus: "DELIVERED" },
          orderBy: { updatedAt: "desc" },
          take: 1,
          select: { deliveredDate: true, updatedAt: true },
        },
      },
      orderBy: { name: "asc" },
    });

    // Map to include lastDeliveryDate as a top-level field
    const result = clients.map((c) => {
      const { orders, ...rest } = c;
      return {
        ...rest,
        lastDeliveryDate: orders[0]?.deliveredDate || orders[0]?.updatedAt || null,
      };
    });

    return jsonResponse(result);
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "Failed to load clients", 500);
  }
}

export async function POST(request: NextRequest) {
  const body = await parseBody<{
    name: string;
    contactName?: string;
    contactEmail?: string;
    contactPhone?: string;
    shippingAddress?: Record<string, unknown>;
    billingAddress?: Record<string, unknown>;
    pipelineStage?: ClientPipelineStage;
    accountManager?: string;
    paymentTerms?: string;
    defaultDiscountPct?: number;
    notes?: string;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  if (!body.name?.trim()) {
    return errorResponse("Name is required");
  }

  // Check for duplicate email
  if (body.contactEmail?.trim()) {
    const existing = await prisma.client.findFirst({
      where: { contactEmail: body.contactEmail.trim(), active: true },
    });
    if (existing) {
      return errorResponse("A client with this email already exists");
    }
  }

  const client = await prisma.client.create({
    data: {
      name: body.name.trim(),
      contactName: body.contactName?.trim() || null,
      contactEmail: body.contactEmail?.trim() || null,
      contactPhone: body.contactPhone?.trim() || null,
      shippingAddress: toJsonInput(body.shippingAddress),
      billingAddress: toJsonInput(body.billingAddress),
      pipelineStage: body.pipelineStage || "PROSPECT",
      accountManager: body.accountManager?.trim() || null,
      paymentTerms: body.paymentTerms?.trim() || null,
      defaultDiscountPct: body.defaultDiscountPct || null,
      notes: body.notes?.trim() || null,
    },
  });

  return jsonResponse(client, 201);
}
