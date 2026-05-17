export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";

const VALID_CONTENT_TYPES = [
  "SOCIAL_MEDIA", "BLOG_POST", "EMAIL_CAMPAIGN", "NEWSLETTER",
  "PRODUCT_LAUNCH", "PROMOTION", "EVENT", "PARTNERSHIP", "OUT_OF_OFFICE", "OTHER",
];

const VALID_STATUSES = ["DRAFT", "SCHEDULED", "PUBLISHED", "CANCELLED"];

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const entry = await prisma.contentCalendarEntry.findUnique({
    where: { id },
    include: {
      client: { select: { id: true, name: true } },
    },
  });

  if (!entry) {
    return errorResponse("Entry not found", 404);
  }

  return jsonResponse(entry);
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await parseBody<Record<string, unknown>>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const existing = await prisma.contentCalendarEntry.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Entry not found", 404);
  }

  if (body.contentType && !VALID_CONTENT_TYPES.includes(body.contentType as string)) {
    return errorResponse(`Invalid content type. Must be one of: ${VALID_CONTENT_TYPES.join(", ")}`);
  }

  if (body.status && !VALID_STATUSES.includes(body.status as string)) {
    return errorResponse(`Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`);
  }

  if (body.clientId) {
    const client = await prisma.client.findUnique({ where: { id: body.clientId as string } });
    if (!client) {
      return errorResponse("Client not found", 404);
    }
  }

  const entry = await prisma.contentCalendarEntry.update({
    where: { id },
    data: {
      title: body.title !== undefined ? (body.title as string).trim() : undefined,
      description: body.description !== undefined ? (body.description as string)?.trim() || null : undefined,
      startDate: body.startDate !== undefined ? new Date(body.startDate as string) : undefined,
      endDate: body.endDate !== undefined ? body.endDate ? new Date(body.endDate as string) : null : undefined,
      startTime: body.startTime !== undefined ? (body.startTime as string)?.trim() || null : undefined,
      endTime: body.endTime !== undefined ? (body.endTime as string)?.trim() || null : undefined,
      contentType: body.contentType !== undefined ? body.contentType as never : undefined,
      status: body.status !== undefined ? body.status as never : undefined,
      clientId: body.clientId !== undefined ? (body.clientId as string) || null : undefined,
    },
    include: {
      client: { select: { id: true, name: true } },
    },
  });

  return jsonResponse(entry);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const existing = await prisma.contentCalendarEntry.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Entry not found", 404);
  }

  await prisma.contentCalendarEntry.update({
    where: { id },
    data: { active: false },
  });

  return jsonResponse({ success: true });
}
