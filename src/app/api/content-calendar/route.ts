export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody, getSearchParams } from "@/lib/api-helpers";

const VALID_CONTENT_TYPES = [
  "SOCIAL_MEDIA", "BLOG_POST", "EMAIL_CAMPAIGN", "NEWSLETTER",
  "PRODUCT_LAUNCH", "PROMOTION", "EVENT", "PARTNERSHIP", "OUT_OF_OFFICE", "OTHER",
];

const VALID_STATUSES = ["DRAFT", "SCHEDULED", "PUBLISHED", "CANCELLED"];

export async function GET(request: NextRequest) {
  const params = getSearchParams(request);

  const now = new Date();
  const month = params.month ? parseInt(params.month, 10) : now.getMonth() + 1;
  const year = params.year ? parseInt(params.year, 10) : now.getFullYear();

  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0); // last day of month

  // Fetch entries that overlap with this month
  const entries = await prisma.contentCalendarEntry.findMany({
    where: {
      active: true,
      OR: [
        // Single-day entries within the month
        { endDate: null, startDate: { gte: monthStart, lte: monthEnd } },
        // Multi-day entries that overlap with the month
        { AND: [{ endDate: { not: null } }, { startDate: { lte: monthEnd } }, { endDate: { gte: monthStart } }] },
      ],
    },
    include: {
      client: { select: { id: true, name: true } },
    },
    orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
  });

  return jsonResponse(entries);
}

export async function POST(request: NextRequest) {
  const body = await parseBody<{
    title: string;
    description?: string;
    startDate: string;
    endDate?: string;
    startTime?: string;
    endTime?: string;
    contentType: string;
    status?: string;
    clientId?: string;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  if (!body.title?.trim()) {
    return errorResponse("Title is required");
  }

  if (!body.startDate) {
    return errorResponse("Start date is required");
  }

  if (!body.contentType) {
    return errorResponse("Content type is required");
  }

  if (body.endDate && body.endDate < body.startDate) {
    return errorResponse("End date cannot be before start date");
  }

  if (!VALID_CONTENT_TYPES.includes(body.contentType)) {
    return errorResponse(`Invalid content type. Must be one of: ${VALID_CONTENT_TYPES.join(", ")}`);
  }

  if (body.status && !VALID_STATUSES.includes(body.status)) {
    return errorResponse(`Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`);
  }

  if (body.clientId) {
    const client = await prisma.client.findUnique({ where: { id: body.clientId } });
    if (!client) {
      return errorResponse("Client not found", 404);
    }
  }

  const entry = await prisma.contentCalendarEntry.create({
    data: {
      title: body.title.trim(),
      description: body.description?.trim() || null,
      startDate: new Date(body.startDate),
      endDate: body.endDate ? new Date(body.endDate) : null,
      startTime: body.startTime?.trim() || null,
      endTime: body.endTime?.trim() || null,
      contentType: body.contentType as never,
      status: (body.status || "DRAFT") as never,
      clientId: body.clientId || null,
    },
    include: {
      client: { select: { id: true, name: true } },
    },
  });

  return jsonResponse(entry, 201);
}
