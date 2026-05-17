import { prisma } from "@/lib/prisma";

const QB_BASE_URL = process.env.QB_USE_SANDBOX === "true"
  ? "https://sandbox-quickbooks.api.intuit.com/v3/company"
  : "https://quickbooks.api.intuit.com/v3/company";

const QB_MINOR_VERSION = 75;

export type AuthRow = {
  id: string;
  realmId: string;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
  isPrimary: boolean;
  readOnly: boolean;
  active: boolean;
  label: string | null;
};

/**
 * Refresh an access token if it's near expiry. Returns a valid token + realmId.
 * Mutates DB row to persist new tokens. Pure-ish: only side effect is the
 * token-rotation write (necessary).
 */
async function ensureFreshToken(auth: AuthRow): Promise<{ token: string; realmId: string }> {
  const now = new Date();
  const buffer = 5 * 60 * 1000; // 5-min safety margin
  if (now.getTime() + buffer < auth.accessTokenExpiresAt.getTime()) {
    return { token: auth.accessToken, realmId: auth.realmId };
  }

  const clientId = (process.env.QB_CLIENT_ID || "").trim();
  const clientSecret = (process.env.QB_CLIENT_SECRET || "").trim();

  const refreshRes = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: auth.refreshToken,
    }),
  });

  if (!refreshRes.ok) {
    const err = await refreshRes.text();
    throw new Error(`QB token refresh failed for realm ${auth.realmId}: ${refreshRes.status} — ${err}`);
  }

  const tokens = await refreshRes.json();

  await prisma.quickBooksAuth.update({
    where: { id: auth.id },
    data: {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      accessTokenExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
      refreshTokenExpiresAt: new Date(Date.now() + (tokens.x_refresh_token_expires_in || 8640000) * 1000),
    },
  });

  return { token: tokens.access_token, realmId: auth.realmId };
}

/**
 * Multi-connection: choose which auth row to use.
 *
 *   - For WRITES (creating invoices, customers): always use isPrimary AND
 *     not readOnly. If no such row exists, throw — we never want to
 *     accidentally write to the wrong company.
 *   - For READS of a specific invoice: use getAccessTokenForRealm(realmId)
 *     since each invoice knows which company it lives in.
 *   - For READS that fan out across all companies (sync): iterate over
 *     getAllActiveAuths().
 */

export async function getAccessTokenForPrimary(): Promise<{ token: string; realmId: string }> {
  const auth = await prisma.quickBooksAuth.findFirst({
    where: { isPrimary: true, readOnly: false, active: true },
  });
  if (!auth) {
    throw new Error(
      "No primary QuickBooks connection. Connect a company and mark it primary in /settings.",
    );
  }
  return ensureFreshToken(auth);
}

export async function getAccessTokenForRealm(realmId: string): Promise<{ token: string; realmId: string }> {
  const auth = await prisma.quickBooksAuth.findFirst({
    where: { realmId, active: true },
  });
  if (!auth) {
    throw new Error(`No active QuickBooks connection for realm ${realmId}.`);
  }
  return ensureFreshToken(auth);
}

export async function getAllActiveAuths(): Promise<AuthRow[]> {
  return prisma.quickBooksAuth.findMany({ where: { active: true } });
}

/**
 * Backwards-compat shim. Existing callers that just want "any valid token"
 * (e.g. legacy code reading an invoice without tracking its realm) keep
 * working by hitting the primary. Prefer getAccessTokenForRealm when you
 * know which realm matters.
 */
export async function getAccessToken(): Promise<{ token: string; realmId: string }> {
  return getAccessTokenForPrimary();
}

/**
 * Make an authenticated QB API call.
 *
 *   - With no opts.realmId: uses the PRIMARY connection (writes go here).
 *   - With opts.realmId: targets that specific connection.
 *
 * If opts.realmId points to a readOnly connection AND opts.method is a
 * mutation (POST/PUT), we throw — defense against accidental writes to
 * an old QB.
 */
export async function qbFetch(
  path: string,
  options: { method?: string; body?: unknown; realmId?: string } = {},
): Promise<unknown> {
  let token: string;
  let realmId: string;

  if (options.realmId) {
    // If targeting a specific realm, also verify it's not readOnly when we're writing
    if (options.method && options.method !== "GET") {
      const auth = await prisma.quickBooksAuth.findFirst({
        where: { realmId: options.realmId, active: true },
      });
      if (!auth) throw new Error(`No active QB connection for realm ${options.realmId}`);
      if (auth.readOnly) {
        throw new Error(
          `Refusing to ${options.method} to realm ${options.realmId} (${auth.label ?? "unlabeled"}) — connection is marked read-only.`,
        );
      }
    }
    const t = await getAccessTokenForRealm(options.realmId);
    token = t.token;
    realmId = t.realmId;
  } else {
    const t = await getAccessTokenForPrimary();
    token = t.token;
    realmId = t.realmId;
  }

  const separator = path.includes("?") ? "&" : "?";
  const url = `${QB_BASE_URL}/${realmId}${path}${separator}minorversion=${QB_MINOR_VERSION}`;

  const res = await fetch(url, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  if (!res.ok) {
    const error = await res.text();
    throw new Error(`QB API ${res.status} (realm ${realmId}): ${error}`);
  }

  return res.json();
}

/**
 * Create or update a QB Customer from a Client. Always writes to PRIMARY.
 *
 * Note: if a client was previously created in the OLD QB, their
 * quickbooksCustomerId in our DB points at the OLD company. Once we
 * write a new invoice to the NEW (primary) QB for that client, we'll
 * need to create them as a new customer in the new company. The first
 * call below will detect this (the existing fetch will 404) and we'll
 * fall through to the create branch, then OVERWRITE their
 * quickbooksCustomerId with the new ID.
 *
 * Practically: every client gets created fresh in the new QB the first
 * time they're invoiced there. That's correct behavior — they're
 * separate Intuit companies, separate customer lists.
 */
export async function syncCustomer(clientId: string) {
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) throw new Error("Client not found");

  const addr = client.shippingAddress as Record<string, string> | null;

  const customerData = {
    DisplayName: client.name,
    PrimaryEmailAddr: client.contactEmail ? { Address: client.contactEmail } : undefined,
    PrimaryPhone: client.contactPhone ? { FreeFormNumber: client.contactPhone } : undefined,
    BillAddr: addr ? {
      Line1: addr.street || "",
      City: addr.city || "",
      CountrySubDivisionCode: addr.state || "",
      PostalCode: addr.zip || "",
    } : undefined,
  };

  if (client.quickbooksCustomerId) {
    // Try to update existing in the PRIMARY company. If the customer
    // doesn't exist there (e.g. they were created in old QB), fall
    // through and recreate in primary.
    try {
      const existing = await qbFetch(`/customer/${client.quickbooksCustomerId}`) as { Customer: { SyncToken: string } };
      const updated = await qbFetch("/customer", {
        method: "POST",
        body: {
          ...customerData,
          Id: client.quickbooksCustomerId,
          SyncToken: existing.Customer.SyncToken,
          sparse: true,
        },
      });
      return updated;
    } catch {
      // Customer doesn't exist in primary — fall through to create.
    }
  }

  const created = await qbFetch("/customer", {
    method: "POST",
    body: customerData,
  }) as { Customer: { Id: string } };

  await prisma.client.update({
    where: { id: clientId },
    data: { quickbooksCustomerId: created.Customer.Id },
  });

  return created;
}

/**
 * Check invoice payment status from QB. Routes to the correct company by
 * looking up the invoice's stored quickbooksRealmId; falls back to PRIMARY
 * for legacy invoices (untagged).
 */
export async function checkInvoiceStatus(
  qbInvoiceId: string,
  realmId?: string,
): Promise<{
  balance: number;
  totalAmt: number;
  isPaid: boolean;
}> {
  const result = await qbFetch(`/invoice/${qbInvoiceId}`, { realmId }) as {
    Invoice: { Balance: number; TotalAmt: number };
  };
  return {
    balance: result.Invoice.Balance,
    totalAmt: result.Invoice.TotalAmt,
    isPaid: result.Invoice.Balance === 0,
  };
}

/**
 * Verify a QB webhook signature.
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  verifierToken: string,
): boolean {
  const crypto = require("crypto");
  const hash = crypto
    .createHmac("sha256", verifierToken)
    .update(payload)
    .digest("base64");
  return hash === signature;
}

/**
 * Pure helper: given a list of auth rows, return the primary one (or null).
 * Exposed as a non-DB-touching function so it's easy to unit test.
 */
export function pickPrimary<T extends { isPrimary: boolean; readOnly: boolean; active: boolean }>(
  auths: T[],
): T | null {
  return (
    auths.find((a) => a.isPrimary && !a.readOnly && a.active) ?? null
  );
}

/**
 * Pure helper: filter a list of auth rows to only those usable for READS
 * (active, regardless of primary/readOnly).
 */
export function pickReadable<T extends { active: boolean }>(auths: T[]): T[] {
  return auths.filter((a) => a.active);
}
