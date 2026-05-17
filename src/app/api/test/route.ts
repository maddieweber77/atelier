export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

export async function GET() {
  try {
    const { prisma } = await import("@/lib/prisma");

    // Delete ALL old QB auth records and show what we have
    const allRecords = await prisma.quickBooksAuth.findMany({ orderBy: { updatedAt: "desc" } });

    if (allRecords.length === 0) {
      return NextResponse.json({ error: "No QB auth records. Authorize first." });
    }

    // Keep only the most recent, delete the rest
    if (allRecords.length > 1) {
      const toDelete = allRecords.slice(1).map((r) => r.id);
      await prisma.quickBooksAuth.deleteMany({ where: { id: { in: toDelete } } });
    }

    const auth = allRecords[0];

    // Refresh the token
    const refreshRes = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${(process.env.QB_CLIENT_ID || "").trim()}:${(process.env.QB_CLIENT_SECRET || "").trim()}`).toString("base64")}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: auth.refreshToken,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!refreshRes.ok) {
      const err = await refreshRes.text();
      return NextResponse.json({
        error: "Token refresh failed",
        status: refreshRes.status,
        details: err.slice(0, 500),
        debug: {
          realmId: auth.realmId,
          totalRecords: allRecords.length,
          recordAge: Math.round((Date.now() - new Date(auth.updatedAt).getTime()) / 60000) + " min",
          clientIdPrefix: (process.env.QB_CLIENT_ID || "").slice(0, 10) + "...",
        },
      });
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

    // Fetch 1 invoice
    const QB_BASE = "https://quickbooks.api.intuit.com/v3/company";
    const query = encodeURIComponent("SELECT * FROM Invoice MAXRESULTS 1");
    const res = await fetch(`${QB_BASE}/${auth.realmId}/query?query=${query}&minorversion=75`, {
      headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const err = await res.text();
      return NextResponse.json({ error: "QB API failed", status: res.status, details: err.slice(0, 500) });
    }

    const data = await res.json();
    const invoice = data?.QueryResponse?.Invoice?.[0];

    return NextResponse.json({
      ok: true,
      tokenRefreshed: true,
      oldRecordsDeleted: allRecords.length - 1,
      sampleInvoice: invoice ? {
        id: invoice.Id,
        docNumber: invoice.DocNumber,
        customer: invoice.CustomerRef?.name,
        total: invoice.TotalAmt,
        balance: invoice.Balance,
      } : "No invoices found",
    });
  } catch (err) {
    return NextResponse.json({ error: "Failed", message: String(err) });
  }
}
