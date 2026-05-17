export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, getSearchParams } from "@/lib/api-helpers";
import { Prisma } from "@prisma/client";

/**
 * GET /api/dashboard/manufacturer-activity
 * Returns recent activity logs created by manufacturer portal users.
 * Used by the admin dashboard to show red-flagged manufacturer updates.
 *
 * Query params:
 *   - since: ISO date string — only return entries after this date
 *   - limit: number — max entries (default 20)
 */
export async function GET(request: NextRequest) {
  const params = getSearchParams(request);
  const parsedLimit = params.limit ? parseInt(params.limit, 10) : 20;
  const limit = isNaN(parsedLimit) ? 20 : Math.min(parsedLimit, 100);

  // Build where clause
  const where: Prisma.ActivityLogWhereInput = {
    metadata: {
      path: ["source"],
      equals: "manufacturer_portal",
    },
  };

  if (params.since) {
    const sinceDate = new Date(params.since);
    if (isNaN(sinceDate.getTime())) {
      return errorResponse("Invalid 'since' date format", 400);
    }
    where.createdAt = { gt: sinceDate };
  }

  const activities = await prisma.activityLog.findMany({
    where,
    select: {
      id: true,
      eventType: true,
      user: true,
      action: true,
      metadata: true,
      createdAt: true,
      order: {
        select: {
          id: true,
          orderNumber: true,
          dealName: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return jsonResponse(activities);
}
