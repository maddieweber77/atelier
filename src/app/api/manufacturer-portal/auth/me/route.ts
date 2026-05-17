export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse } from "@/lib/api-helpers";
import { getManufacturerFromRequest } from "@/lib/manufacturer-auth";

/**
 * GET /api/manufacturer-portal/auth/me
 * Returns the current manufacturer user's info.
 * Used by the frontend header to show "Logged in as..."
 */
export async function GET(request: NextRequest) {
  const auth = await getManufacturerFromRequest(request);
  if (!auth) return errorResponse("Unauthorized", 401);

  const user = await prisma.manufacturerUser.findUnique({
    where: { id: auth.userId },
    include: { manufacturer: { select: { id: true, name: true } } },
  });

  if (!user || !user.active) {
    return errorResponse("Unauthorized", 401);
  }

  return jsonResponse({
    id: user.id,
    name: user.name,
    email: user.email,
    manufacturer: {
      id: user.manufacturer.id,
      name: user.manufacturer.name,
    },
  });
}
