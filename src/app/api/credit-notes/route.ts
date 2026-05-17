export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { generateCreditNumber } from "@/lib/utils";

export async function GET() {
  const creditNotes = await prisma.creditNote.findMany({
    include: {
      client: { select: { id: true, name: true } },
      order: { select: { id: true, orderNumber: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return jsonResponse(creditNotes);
}

export async function POST(request: NextRequest) {
  const body = await parseBody<{
    clientId: string;
    orderId?: string;
    amount: number;
    reason: string;
    notes?: string;
  }>(request);

  if (!body) {
    return errorResponse("Invalid request body");
  }

  if (!body.clientId) {
    return errorResponse("Client is required");
  }

  if (!body.amount || body.amount <= 0) {
    return errorResponse("Amount must be positive");
  }

  if (!body.reason?.trim()) {
    return errorResponse("Reason is required");
  }

  // Generate credit number
  const year = new Date().getFullYear();
  const prefix = `ORD-CN-${year}-`;
  const lastCN = await prisma.creditNote.findFirst({
    where: { creditNumber: { startsWith: prefix } },
    orderBy: { creditNumber: "desc" },
  });
  let nextSeq = 1;
  if (lastCN) {
    const lastNum = parseInt(lastCN.creditNumber.split("-").pop() || "0", 10);
    nextSeq = lastNum + 1;
  }

  const creditNote = await prisma.creditNote.create({
    data: {
      clientId: body.clientId,
      orderId: body.orderId || null,
      creditNumber: generateCreditNumber(nextSeq),
      amount: body.amount,
      reason: body.reason.trim(),
      notes: body.notes?.trim() || null,
    },
    include: {
      client: { select: { id: true, name: true } },
      order: { select: { id: true, orderNumber: true } },
    },
  });

  return jsonResponse(creditNote, 201);
}
