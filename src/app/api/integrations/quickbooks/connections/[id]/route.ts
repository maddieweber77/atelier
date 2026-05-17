export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { computeNextFlags } from "@/lib/qb-connection-rules";

/**
 * PATCH /api/integrations/quickbooks/connections/[id]
 *
 * Toggle the flags on a QB connection. Body fields are all optional:
 *   { isPrimary?, readOnly?, active?, label? }
 *
 * Invariants enforced:
 *  - Only one connection can be isPrimary=true at a time. Setting one
 *    primary auto-clears the flag on others.
 *  - A connection can't be BOTH isPrimary AND readOnly. Setting readOnly=true
 *    on the primary auto-demotes it (clears isPrimary).
 *  - Deactivating (active=false) the only primary also clears the flag
 *    so the next write fails loudly instead of silently going to a
 *    deactivated connection.
 */

type PatchBody = {
  isPrimary?: boolean;
  readOnly?: boolean;
  active?: boolean;
  label?: string | null;
};

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = await parseBody<PatchBody>(request);
  if (!body) return errorResponse("Invalid JSON body");

  const existing = await prisma.quickBooksAuth.findUnique({ where: { id } });
  if (!existing) return errorResponse("Connection not found", 404);

  const { isPrimary, readOnly, active } = computeNextFlags(
    {
      isPrimary: existing.isPrimary,
      readOnly: existing.readOnly,
      active: existing.active,
    },
    body,
  );
  const label = body.label === undefined ? existing.label : body.label;

  await prisma.$transaction(async (tx) => {
    // If we're setting this as primary, clear primary on every other row.
    if (isPrimary) {
      await tx.quickBooksAuth.updateMany({
        where: { id: { not: id }, isPrimary: true },
        data: { isPrimary: false },
      });
    }
    await tx.quickBooksAuth.update({
      where: { id },
      data: { isPrimary, readOnly, active, label },
    });
  });

  const updated = await prisma.quickBooksAuth.findUnique({ where: { id } });
  if (!updated) return errorResponse("Connection not found", 404);
  return jsonResponse({
    id: updated.id,
    realmId: updated.realmId,
    label: updated.label,
    isPrimary: updated.isPrimary,
    readOnly: updated.readOnly,
    active: updated.active,
  });
}

/**
 * DELETE /api/integrations/quickbooks/connections/[id]
 *
 * Soft delete (set active=false). We never hard-delete because invoices
 * we synced from this connection still reference its realmId, and we
 * might want to reactivate it later.
 */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const existing = await prisma.quickBooksAuth.findUnique({ where: { id } });
  if (!existing) return errorResponse("Connection not found", 404);

  await prisma.quickBooksAuth.update({
    where: { id },
    data: { active: false, isPrimary: false },
  });
  return jsonResponse({ success: true });
}
