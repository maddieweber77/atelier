export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const creditNote = await prisma.creditNote.findUnique({
    where: { id },
    include: {
      client: true,
      order: { select: { id: true, orderNumber: true } },
    },
  });

  if (!creditNote) {
    return errorResponse("Credit note not found", 404);
  }

  return jsonResponse(creditNote);
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await parseBody<Record<string, unknown>>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  const existing = await prisma.creditNote.findUnique({ where: { id } });
  if (!existing) {
    return errorResponse("Credit note not found", 404);
  }

  // If marking as ISSUED, set the issued date
  const data: Record<string, unknown> = {};
  if (body.status !== undefined) {
    data.status = body.status;
    if (body.status === "ISSUED" && !existing.issuedDate) {
      data.issuedDate = new Date();
    }
  }
  if (body.amount !== undefined) data.amount = body.amount;
  if (body.reason !== undefined) data.reason = (body.reason as string)?.trim();
  if (body.notes !== undefined) data.notes = (body.notes as string)?.trim() || null;
  if (body.quickbooksCreditId !== undefined) data.quickbooksCreditId = body.quickbooksCreditId;

  const creditNote = await prisma.creditNote.update({
    where: { id },
    data,
    include: {
      client: { select: { id: true, name: true } },
      order: { select: { id: true, orderNumber: true } },
    },
  });

  return jsonResponse(creditNote);
}
