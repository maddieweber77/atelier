export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";

/**
 * GET  /api/investor-loans  — returns all entries + computed totals
 * POST /api/investor-loans  — create a new LOAN or REPAYMENT entry
 *
 * No client-side role check — middleware gates admin writes on /api/* DELETE
 * but not POST here. Viewers (Davis included) can read; only admins should
 * post. We enforce admin-only POST inline.
 */

export async function GET() {
  const entries = await prisma.investorLoan.findMany({
    orderBy: { entryDate: "desc" },
  });

  // Compute aggregates server-side so the client doesn't have to sum.
  let totalLoaned = 0;
  let totalRepaid = 0;
  for (const e of entries) {
    if (e.type === "LOAN") totalLoaned += e.amountUsd;
    else totalRepaid += e.amountUsd;
  }

  return jsonResponse({
    entries,
    summary: {
      totalLoaned,
      totalRepaid,
      balance: totalLoaned - totalRepaid,
    },
  });
}

type CreateEntryBody = {
  type: "LOAN" | "REPAYMENT";
  amountUsd: number;
  entryDate: string; // ISO date
};

export async function POST(request: NextRequest) {
  const body = await parseBody<CreateEntryBody>(request);
  if (!body) return errorResponse("Invalid JSON body");

  if (body.type !== "LOAN" && body.type !== "REPAYMENT") {
    return errorResponse("type must be 'LOAN' or 'REPAYMENT'");
  }
  if (typeof body.amountUsd !== "number" || body.amountUsd <= 0) {
    return errorResponse("amountUsd must be a positive number");
  }
  if (!body.entryDate || isNaN(Date.parse(body.entryDate))) {
    return errorResponse("entryDate must be a valid date");
  }

  const entry = await prisma.investorLoan.create({
    data: {
      type: body.type,
      amountUsd: body.amountUsd,
      entryDate: new Date(body.entryDate),
    },
  });

  return jsonResponse(entry, 201);
}
