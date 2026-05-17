export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse } from "@/lib/api-helpers";
import { getManufacturerFromRequest } from "@/lib/manufacturer-auth";

/**
 * GET /api/manufacturer-portal/orders
 * Returns orders assigned to the authenticated manufacturer.
 * Only shows IN_PRODUCTION, MANUFACTURER_PAID, and SHIPPED orders.
 *
 * Security: uses Prisma `select` to allowlist fields — sensitive client
 * and financial data is never fetched from the database.
 */
export async function GET(request: NextRequest) {
  const auth = await getManufacturerFromRequest(request);
  if (!auth) return errorResponse("Unauthorized", 401);

  const orders = await prisma.order.findMany({
    where: {
      manufacturerId: auth.manufacturerId,
      active: true,
      productionStatus: {
        in: ["IN_PRODUCTION", "MANUFACTURER_PAID", "SHIPPED"],
      },
    },
    select: {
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
      // Client name only — no contact info, no financials
      client: {
        select: {
          name: true,
        },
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
          // NO unitPrice — that's what we charge the client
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
          // NO invoiceTotal, invoiceSent, invoicePaid, etc.
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return jsonResponse(orders);
}
