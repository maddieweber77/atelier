export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, getSearchParams } from "@/lib/api-helpers";
import { runNotificationScan } from "@/lib/notifications";

/**
 * GET /api/notifications — view notification log
 */
export async function GET(request: NextRequest) {
  const params = getSearchParams(request);

  const where: Record<string, unknown> = {};
  if (params.status) where.status = params.status;
  if (params.type) where.notificationType = params.type;

  const notifications = await prisma.notificationLog.findMany({
    where,
    include: {
      order: { select: { id: true, orderNumber: true } },
      client: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return jsonResponse(notifications);
}

/**
 * POST /api/notifications — manually trigger notification scan
 */
export async function POST() {
  const results = await runNotificationScan();
  return jsonResponse(results);
}
