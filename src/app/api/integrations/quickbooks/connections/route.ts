export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import { jsonResponse } from "@/lib/api-helpers";

/**
 * GET /api/integrations/quickbooks/connections
 * List all QB connections with their flags + last-synced summary.
 *
 * Returns tokens stripped (never expose to client).
 */
export async function GET() {
  const auths = await prisma.quickBooksAuth.findMany({
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
  });

  return jsonResponse({
    connections: auths.map((a) => ({
      id: a.id,
      realmId: a.realmId,
      label: a.label,
      isPrimary: a.isPrimary,
      readOnly: a.readOnly,
      active: a.active,
      accessTokenExpiresAt: a.accessTokenExpiresAt,
      refreshTokenExpiresAt: a.refreshTokenExpiresAt,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    })),
  });
}
