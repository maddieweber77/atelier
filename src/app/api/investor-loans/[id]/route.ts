export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse } from "@/lib/api-helpers";

/**
 * DELETE /api/investor-loans/[id] — remove a ledger entry.
 *
 * Middleware already blocks DELETE on /api/* for viewers (returns 403),
 * so this handler runs only for admins.
 */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  try {
    await prisma.investorLoan.delete({ where: { id } });
    return jsonResponse({ success: true });
  } catch {
    return errorResponse("Entry not found", 404);
  }
}
