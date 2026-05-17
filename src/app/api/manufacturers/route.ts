export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody, getSearchParams, toJsonInput } from "@/lib/api-helpers";

export async function GET(request: NextRequest) {
  const params = getSearchParams(request);

  const where: Record<string, unknown> = {};
  if (params.active !== undefined) {
    where.active = params.active === "true";
  } else {
    where.active = true;
  }

  const includeStats = params.stats === "true";

  const manufacturers = await prisma.manufacturer.findMany({
    where,
    include: includeStats
      ? {
          orders: {
            where: { active: true },
            select: {
              id: true,
              orderNumber: true,
              productionStatus: true,
              orderPlacedDate: true,
              estimatedShipDate: true,
              createdAt: true,
              client: { select: { name: true } },
              lineItems: { select: { quantity: true } },
              financials: {
                select: {
                  manufacturerCostTotal: true,
                  manufacturerPaid: true,
                },
              },
            },
          },
        }
      : undefined,
    orderBy: { name: "asc" },
  });

  if (!includeStats) {
    return jsonResponse(manufacturers);
  }

  const result = manufacturers.map((m) => {
    const orders = (m as typeof m & { orders: Array<{
      id: string; orderNumber: string; productionStatus: string;
      orderPlacedDate: Date | null; estimatedShipDate: Date | null; createdAt: Date;
      client: { name: string }; lineItems: Array<{ quantity: number }>;
      financials: { manufacturerCostTotal: number; manufacturerPaid: boolean } | null;
    }> }).orders;

    const inProduction = orders.filter((o) =>
      ["IN_PRODUCTION", "MANUFACTURER_PAID"].includes(o.productionStatus)
    );
    const shipped = orders.filter((o) => o.productionStatus === "SHIPPED");
    const delivered = orders.filter((o) => o.productionStatus === "DELIVERED");

    const totalUnits = inProduction.reduce(
      (sum, o) => sum + o.lineItems.reduce((s, li) => s + li.quantity, 0),
      0
    );

    const unpaidCost = orders
      .filter((o) => o.financials && !o.financials.manufacturerPaid)
      .reduce((sum, o) => sum + (o.financials?.manufacturerCostTotal || 0), 0);

    const { orders: _, ...mfgData } = m as typeof m & { orders: unknown };

    return {
      ...mfgData,
      stats: {
        inProduction: inProduction.length,
        shipped: shipped.length,
        delivered: delivered.length,
        totalOrders: orders.length,
        totalUnitsInProduction: totalUnits,
        unpaidManufacturerCost: unpaidCost,
      },
      activeOrders: inProduction.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        clientName: o.client.name,
        productionStatus: o.productionStatus,
        orderPlacedDate: o.orderPlacedDate,
        estimatedShipDate: o.estimatedShipDate,
        totalUnits: o.lineItems.reduce((s, li) => s + li.quantity, 0),
        daysInProduction: o.orderPlacedDate
          ? Math.floor((Date.now() - new Date(o.orderPlacedDate).getTime()) / 86400000)
          : Math.floor((Date.now() - new Date(o.createdAt).getTime()) / 86400000),
      })),
    };
  });

  return jsonResponse(result);
}

export async function POST(request: NextRequest) {
  const body = await parseBody<{
    name: string;
    contactName?: string;
    contactEmail?: string;
    contactPhone?: string;
    address?: Record<string, unknown>;
    country?: string;
    productTypes?: string[];
    defaultLeadTimeDays?: number;
    defaultShippingDays?: number;
    paymentTerms?: string;
    currency?: string;
    notes?: string;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  if (!body.name?.trim()) {
    return errorResponse("Name is required");
  }

  const manufacturer = await prisma.manufacturer.create({
    data: {
      name: body.name.trim(),
      contactName: body.contactName?.trim() || null,
      contactEmail: body.contactEmail?.trim() || null,
      contactPhone: body.contactPhone?.trim() || null,
      address: toJsonInput(body.address),
      country: body.country?.trim() || null,
      productTypes: body.productTypes || [],
      defaultLeadTimeDays: body.defaultLeadTimeDays || null,
      defaultShippingDays: body.defaultShippingDays || null,
      paymentTerms: body.paymentTerms?.trim() || null,
      currency: body.currency || "USD",
      notes: body.notes?.trim() || null,
    },
  });

  return jsonResponse(manufacturer, 201);
}
