export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/invoices/parse
 * Takes raw text/email content and returns a parsed invoice preview.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { content } = body;

    if (!content?.trim()) {
      return NextResponse.json({ error: "Content is required" }, { status: 400 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "ANTHROPIC_API_KEY not configured" }, { status: 500 });
    }

    const { prisma } = await import("@/lib/prisma");
    const { parseInvoiceWithAI, validateAndFlag } = await import("@/lib/invoice-parser");

    // Get client names for matching
    const clients = await prisma.client.findMany({
      where: { active: true },
      select: { id: true, name: true },
    });

    // Get QB customers for matching (include email so we can match by domain)
    const { qbFetch } = await import("@/lib/quickbooks");
    const { matchCustomer } = await import("@/lib/customer-matching");
    let qbCustomers: Array<{ Id: string; DisplayName: string; PrimaryEmailAddr?: { Address: string } }> = [];
    try {
      const custRes = await qbFetch(`/query?query=${encodeURIComponent("SELECT Id, DisplayName, PrimaryEmailAddr FROM Customer MAXRESULTS 200")}`) as {
        QueryResponse: { Customer?: Array<{ Id: string; DisplayName: string; PrimaryEmailAddr?: { Address: string } }> };
      };
      qbCustomers = custRes.QueryResponse?.Customer || [];
    } catch { /* QB might not be connected */ }

    // Parse with AI
    const parsed = await parseInvoiceWithAI(
      content,
      clients.map((c) => c.name),
      apiKey
    );

    // Match customer to QB using scored matching (exact name → email domain → fuzzy name → none)
    const parsedEmail = parsed.customerEmail || null;
    const { match: bestMatch, confidence: customerMatch } = matchCustomer(
      parsed.customerName,
      parsedEmail,
      qbCustomers
    );

    const qbCustomerId = bestMatch?.Id || null;
    const qbCustomerName = bestMatch?.DisplayName || null;

    // Validate and flag
    validateAndFlag(parsed, customerMatch);

    // Calculate total
    const total = parsed.lineItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

    return NextResponse.json({
      parsed,
      customerMatch: {
        status: customerMatch,
        qbCustomerId,
        qbCustomerName,
      },
      total,
      hasErrors: parsed.flags.some((f) => f.severity === "error"),
      hasWarnings: parsed.flags.some((f) => f.severity === "warning"),
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Parse failed" }, { status: 500 });
  }
}
