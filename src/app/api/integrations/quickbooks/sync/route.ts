export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

interface QBInvoice {
  Id: string;
  DocNumber?: string;
  CustomerRef?: { value: string; name: string };
  BillEmail?: { Address: string };
  Balance: number;
  TotalAmt: number;
  DueDate?: string;
  TxnDate?: string;
  EmailStatus?: string;
  Line?: Array<{ Description?: string; Amount?: number; DetailType?: string }>;
  MetaData?: { CreateTime?: string };
}

interface ProposedMatch {
  // QB invoice side
  qbInvoiceId: string;
  qbRealmId: string; // which QB company this invoice lives in
  docNumber: string;
  customerName: string;
  customerEmail: string | null;
  amount: number;
  balance: number;
  isPaid: boolean;
  invoiceDate: string | null;
  dueDate: string | null;
  lineItems: string[];
  // Our order side
  matchedOrderId: string | null;
  matchedOrderNumber: string | null;
  matchedClientName: string | null;
  matchedOrderTotal: number | null;
  matchedOrderDate: string | null;
  matchedOrderNotes: string | null;
  matchedOrderLineItems: string[];
  matchedOrderStatus: string | null;
  matchedInvoiceStatus: string | null;
  // Match quality
  matchMethod: string;
  amountDiff: number | null;
  dateDiffDays: number | null;
  confidence: "high" | "medium" | "low" | "none";
}

export async function GET() {
  try {
    const { allInvoices, matchResults } = await buildMatches();
    return NextResponse.json({ invoicesFetched: allInvoices.length, proposedMatches: matchResults });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Sync failed" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    let body: { confirmedInvoiceIds?: string[] } | null = null;
    try { body = await request.json(); } catch {}
    const confirmedIds = body?.confirmedInvoiceIds ? new Set(body.confirmedInvoiceIds) : null;

    const { prisma } = await import("@/lib/prisma");
    const { logActivity } = await import("@/lib/order-helpers");
    const { matchResults } = await buildMatches();

    let applied = 0, updatedToPaid = 0, updatedToSent = 0;

    for (const match of matchResults) {
      if (!match.matchedOrderId) continue;
      if (confirmedIds && !confirmedIds.has(match.qbInvoiceId)) continue;

      const order = await prisma.order.findUnique({ where: { id: match.matchedOrderId }, include: { financials: true } });
      if (!order) continue;

      const newStatus = match.isPaid ? "INVOICE_PAID" : "INVOICE_SENT";
      if (order.invoiceStatus !== newStatus) {
        await prisma.order.update({ where: { id: order.id }, data: { invoiceStatus: newStatus as "INVOICE_PAID" | "INVOICE_SENT" } });
        if (newStatus === "INVOICE_PAID") updatedToPaid++; else updatedToSent++;
      }

      if (order.financials) {
        await prisma.orderFinancials.update({
          where: { id: order.financials.id },
          data: {
            invoiceTotal: match.amount,
            invoiceNumber: match.docNumber || null,
            quickbooksInvoiceId: match.qbInvoiceId,
            quickbooksRealmId: match.qbRealmId || null,
            invoiceSent: true,
            invoicePaid: match.isPaid,
            invoicePaidDate: match.isPaid ? new Date() : order.financials.invoicePaidDate,
          },
        });
      }

      await logActivity({
        orderId: order.id, clientId: order.clientId, eventType: "INVOICE_CHANGE", user: "quickbooks-sync",
        action: `QB Invoice #${match.docNumber || match.qbInvoiceId} synced — ${match.isPaid ? "PAID" : "SENT"} ($${match.amount})`,
        metadata: { qb_invoice_id: match.qbInvoiceId, from: order.invoiceStatus, to: newStatus },
      });
      applied++;
    }

    return NextResponse.json({
      summary: `Applied ${applied} matches. ${updatedToPaid} paid, ${updatedToSent} sent.`,
      applied, updatedToPaid, updatedToSent,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Sync failed" }, { status: 500 });
  }
}

/**
 * DELETE /api/integrations/quickbooks/sync
 * Reset all QB-synced invoice data — clears quickbooksInvoiceId from all orders
 */
export async function DELETE() {
  try {
    const { prisma } = await import("@/lib/prisma");

    // Clear all QB invoice links from financials
    const result = await prisma.orderFinancials.updateMany({
      where: { quickbooksInvoiceId: { not: null } },
      data: { quickbooksInvoiceId: null },
    });

    // Reset invoice statuses that were set by sync back to NOT_INVOICED
    // (only for orders that were changed by quickbooks-sync)
    const recentSyncLogs = await prisma.activityLog.findMany({
      where: { user: "quickbooks-sync" },
      select: { orderId: true },
    });
    const syncedOrderIds = [...new Set(recentSyncLogs.map((l) => l.orderId).filter(Boolean))] as string[];

    if (syncedOrderIds.length > 0) {
      await prisma.order.updateMany({
        where: { id: { in: syncedOrderIds } },
        data: { invoiceStatus: "NOT_INVOICED" },
      });
    }

    // Delete sync activity logs
    await prisma.activityLog.deleteMany({ where: { user: "quickbooks-sync" } });

    return NextResponse.json({
      reset: true,
      financialsCleared: result.count,
      ordersReset: syncedOrderIds.length,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Reset failed" }, { status: 500 });
  }
}

// ─── Shared matching logic ──────────────────────────────

async function buildMatches(): Promise<{ allInvoices: QBInvoice[]; matchResults: ProposedMatch[] }> {
  const { prisma } = await import("@/lib/prisma");
  const { qbFetch, getAllActiveAuths } = await import("@/lib/quickbooks");

  // Pull invoices from EVERY active QB connection (primary + read-only old).
  // Each invoice is tagged with its source realmId so we can later route
  // status checks / updates back to the right company.
  const auths = await getAllActiveAuths();
  const allInvoices: QBInvoice[] = [];

  for (const auth of auths) {
    let startPosition = 1;
    while (true) {
      const query = `SELECT * FROM Invoice STARTPOSITION ${startPosition} MAXRESULTS 100`;
      const res = (await qbFetch(`/query?query=${encodeURIComponent(query)}`, {
        realmId: auth.realmId,
      })) as { QueryResponse: { Invoice?: QBInvoice[] } };
      const invoices = res.QueryResponse?.Invoice || [];
      if (invoices.length === 0) break;
      // Tag each fetched invoice with its source realm. The QBInvoice type
      // already gets stored — we attach realm as a sidecar property so
      // matching can dedupe + downstream code knows which company to use.
      for (const inv of invoices) {
        (inv as QBInvoice & { _sourceRealmId: string })._sourceRealmId = auth.realmId;
      }
      allInvoices.push(...invoices);
      startPosition += invoices.length;
      if (invoices.length < 100) break;
    }
  }

  // Load orders and clients
  const orders = await prisma.order.findMany({
    where: { active: true },
    include: {
      client: { select: { id: true, name: true } },
      financials: true,
      lineItems: { select: { style: true, productType: true, quantity: true, unitPrice: true } },
    },
  });
  const clients = await prisma.client.findMany({
    where: { active: true },
    select: { id: true, name: true, contactEmail: true, quickbooksCustomerId: true },
  });

  // Build lookups
  const orderByNumber = new Map(orders.map((o) => [o.orderNumber.toLowerCase(), o]));
  const clientByName = new Map(clients.map((c) => [c.name.toLowerCase(), c]));
  const clientByQBId = new Map(clients.filter((c) => c.quickbooksCustomerId).map((c) => [c.quickbooksCustomerId!, c]));

  const clientByEmailDomain = new Map<string, (typeof clients)[0]>();
  for (const c of clients) {
    if (c.contactEmail) {
      const domain = c.contactEmail.split("@")[1]?.toLowerCase();
      if (domain && !["gmail.com", "yahoo.com", "hotmail.com", "icloud.com", "me.com", "outlook.com"].includes(domain)) {
        clientByEmailDomain.set(domain, c);
      }
    }
  }

  const ordersByClientId = new Map<string, typeof orders>();
  for (const o of orders) {
    if (!ordersByClientId.has(o.clientId)) ordersByClientId.set(o.clientId, []);
    ordersByClientId.get(o.clientId)!.push(o);
  }

  // Match each invoice — track which orders are already claimed
  const matchResults: ProposedMatch[] = [];
  const claimedOrderIds = new Set<string>();

  // Sort invoices by amount descending so larger invoices get matched first
  const sortedInvoices = [...allInvoices].sort((a, b) => b.TotalAmt - a.TotalAmt);

  for (const invoice of sortedInvoices) {
    const docNumber = invoice.DocNumber || "";
    const customerName = invoice.CustomerRef?.name || "";
    const customerQBId = invoice.CustomerRef?.value || "";
    const isPaid = invoice.Balance === 0 && invoice.TotalAmt > 0;

    let matchedOrder: (typeof orders)[number] | undefined;
    let matchMethod = "";

    // Strategy 1: DocNumber → order number
    const byNumber = orderByNumber.get(docNumber.toLowerCase());
    if (byNumber && !claimedOrderIds.has(byNumber.id)) {
      matchedOrder = byNumber;
      matchMethod = "order number";
    }

    // Strategy 2: QB Customer ID → client → best unclaimed order
    if (!matchedOrder && customerQBId) {
      const client = clientByQBId.get(customerQBId);
      if (client) { matchedOrder = findBestOrder(ordersByClientId.get(client.id) || [], invoice, claimedOrderIds); if (matchedOrder) matchMethod = "QB customer ID"; }
    }

    // Strategy 3: Customer name → client (exact + fuzzy)
    if (!matchedOrder && customerName) {
      const client = clientByName.get(customerName.toLowerCase());
      if (client) { matchedOrder = findBestOrder(ordersByClientId.get(client.id) || [], invoice, claimedOrderIds); if (matchedOrder) matchMethod = "exact client name"; }
      if (!matchedOrder) {
        for (const [name, c] of clientByName) {
          if (name.includes(customerName.toLowerCase()) || customerName.toLowerCase().includes(name)) {
            matchedOrder = findBestOrder(ordersByClientId.get(c.id) || [], invoice, claimedOrderIds);
            if (matchedOrder) { matchMethod = "fuzzy client name"; break; }
          }
        }
      }
    }

    // Strategy 4: Email domain
    if (!matchedOrder && invoice.BillEmail?.Address) {
      const domain = invoice.BillEmail.Address.split("@")[1]?.toLowerCase();
      if (domain) {
        const client = clientByEmailDomain.get(domain);
        if (client) { matchedOrder = findBestOrder(ordersByClientId.get(client.id) || [], invoice, claimedOrderIds); if (matchedOrder) matchMethod = "email domain"; }
      }
    }

    // Claim this order so no other invoice can match it
    if (matchedOrder) {
      claimedOrderIds.add(matchedOrder.id);
    }

    // Calculate date difference
    let dateDiffDays: number | null = null;
    if (matchedOrder && invoice.TxnDate) {
      const invoiceDate = new Date(invoice.TxnDate);
      const orderDate = new Date(matchedOrder.createdAt);
      dateDiffDays = Math.round(Math.abs(invoiceDate.getTime() - orderDate.getTime()) / (1000 * 60 * 60 * 24));
    }

    // Calculate confidence
    const amountDiff = matchedOrder?.financials ? Math.abs(matchedOrder.financials.invoiceTotal - invoice.TotalAmt) : null;
    let confidence: "high" | "medium" | "low" | "none" = "none";
    if (matchedOrder) {
      if (matchMethod === "order number") confidence = "high";
      else if (amountDiff !== null && amountDiff < 1) confidence = "high";
      else if (amountDiff !== null && amountDiff < 50 && dateDiffDays !== null && dateDiffDays < 60) confidence = "medium";
      else confidence = "low";
    }

    // QB invoice line items as readable strings
    const qbLineItems = (invoice.Line || [])
      .filter((l) => l.DetailType === "SalesItemLineDetail" && l.Description)
      .map((l) => `${l.Description}${l.Amount ? ` ($${l.Amount})` : ""}`);

    // Our order line items
    const orderLineItems = matchedOrder?.lineItems?.map((l: { style: string | null; productType: string; quantity: number; unitPrice: number }) =>
      `${l.style || l.productType} x${l.quantity} ($${l.unitPrice * l.quantity})`
    ) || [];

    matchResults.push({
      qbInvoiceId: invoice.Id,
      qbRealmId:
        (invoice as QBInvoice & { _sourceRealmId?: string })._sourceRealmId ||
        "",
      docNumber,
      customerName,
      customerEmail: invoice.BillEmail?.Address || null,
      amount: invoice.TotalAmt,
      balance: invoice.Balance,
      isPaid,
      invoiceDate: invoice.TxnDate || invoice.MetaData?.CreateTime || null,
      dueDate: invoice.DueDate || null,
      lineItems: qbLineItems,
      matchedOrderId: matchedOrder?.id || null,
      matchedOrderNumber: matchedOrder?.orderNumber || null,
      matchedClientName: matchedOrder?.client.name || null,
      matchedOrderTotal: matchedOrder?.financials?.invoiceTotal || null,
      matchedOrderDate: matchedOrder?.createdAt ? new Date(matchedOrder.createdAt).toISOString() : null,
      matchedOrderNotes: matchedOrder?.notes || null,
      matchedOrderLineItems: orderLineItems,
      matchedOrderStatus: matchedOrder?.productionStatus || null,
      matchedInvoiceStatus: matchedOrder?.invoiceStatus || null,
      matchMethod: matchedOrder ? matchMethod : "none",
      amountDiff,
      dateDiffDays,
      confidence,
    });
  }

  return { allInvoices, matchResults };
}

function findBestOrder<T extends { id: string; financials: { invoiceTotal: number; quickbooksInvoiceId: string | null } | null; createdAt: Date; [key: string]: unknown }>(
  clientOrders: T[], invoice: QBInvoice, claimedOrderIds: Set<string>
): T | undefined {
  if (clientOrders.length === 0) return undefined;
  // Exclude already-claimed orders AND orders already linked to a different QB invoice
  const available = clientOrders.filter((o) =>
    !claimedOrderIds.has(o.id) &&
    (!o.financials?.quickbooksInvoiceId || o.financials.quickbooksInvoiceId === invoice.Id)
  );
  // Priority 1: match by amount (within $1)
  const byAmount = available.find((o) => o.financials && Math.abs(o.financials.invoiceTotal - invoice.TotalAmt) < 1);
  if (byAmount) return byAmount;
  // Priority 2: most recent order without a QB link
  const withoutQB = available.filter((o) => !o.financials?.quickbooksInvoiceId);
  if (withoutQB.length > 0) return withoutQB.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  return undefined;
}
