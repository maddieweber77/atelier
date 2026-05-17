export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

/**
 * POST /api/integrations/quickbooks/create-from-unmatched
 *
 * For each paid QB invoice that has no matching order, create an order
 * in our database and link it to the right client. This backfills
 * historical data so client profiles show complete order history.
 */
export async function POST() {
  try {
    const { prisma } = await import("@/lib/prisma");
    const { qbFetch, getAllActiveAuths } = await import("@/lib/quickbooks");
    const { logActivity } = await import("@/lib/order-helpers");

    // Fetch ALL invoices across ALL connected QB companies. Each invoice
    // gets tagged with its source realmId so we know which company owns it.
    const auths = await getAllActiveAuths();
    const allInvoices: Array<QBInvoice & { _sourceRealmId: string }> = [];

    for (const auth of auths) {
      let startPosition = 1;
      while (true) {
        const query = `SELECT * FROM Invoice STARTPOSITION ${startPosition} MAXRESULTS 100`;
        const res = (await qbFetch(`/query?query=${encodeURIComponent(query)}`, {
          realmId: auth.realmId,
        })) as { QueryResponse: { Invoice?: QBInvoice[] } };
        const invoices = res.QueryResponse?.Invoice || [];
        if (invoices.length === 0) break;
        for (const inv of invoices) {
          allInvoices.push({ ...inv, _sourceRealmId: auth.realmId });
        }
        startPosition += invoices.length;
        if (invoices.length < 100) break;
      }
    }

    // Get existing QB invoice IDs already linked to orders
    const existingLinks = await prisma.orderFinancials.findMany({
      where: { quickbooksInvoiceId: { not: null } },
      select: { quickbooksInvoiceId: true },
    });
    const linkedInvoiceIds = new Set(existingLinks.map((l) => l.quickbooksInvoiceId));

    // Get all clients for matching
    const clients = await prisma.client.findMany({
      where: { active: true },
      select: { id: true, name: true, contactEmail: true, quickbooksCustomerId: true },
    });

    const clientByName = new Map(clients.map((c) => [c.name.toLowerCase(), c]));
    const clientByQBId = new Map(
      clients.filter((c) => c.quickbooksCustomerId).map((c) => [c.quickbooksCustomerId!, c])
    );
    const clientByEmailDomain = new Map<string, (typeof clients)[0]>();
    for (const c of clients) {
      if (c.contactEmail) {
        const domain = c.contactEmail.split("@")[1]?.toLowerCase();
        if (domain && !["gmail.com", "yahoo.com", "hotmail.com", "icloud.com", "me.com", "outlook.com"].includes(domain)) {
          clientByEmailDomain.set(domain, c);
        }
      }
    }

    // Get next order number sequence
    const lastOrder = await prisma.order.findFirst({
      where: { orderNumber: { startsWith: "ORD-" } },
      orderBy: { orderNumber: "desc" },
    });
    let nextSeq = 1;
    if (lastOrder) {
      const num = parseInt(lastOrder.orderNumber.split("-").pop() || "0", 10);
      nextSeq = num + 1;
    }

    // Filter to paid invoices that aren't already linked
    const unmatched = allInvoices.filter(
      (inv) => inv.Balance === 0 && inv.TotalAmt > 0 && !linkedInvoiceIds.has(inv.Id)
    );

    let created = 0;
    let skipped = 0;
    const skippedDetails: string[] = [];

    for (const invoice of unmatched) {
      const customerName = invoice.CustomerRef?.name || "";
      const customerQBId = invoice.CustomerRef?.value || "";
      const email = invoice.BillEmail?.Address || "";

      // Find matching client
      let client = clientByQBId.get(customerQBId) || null;
      if (!client) client = clientByName.get(customerName.toLowerCase()) || null;
      if (!client) {
        // Fuzzy name match
        for (const [name, c] of clientByName) {
          if (name.includes(customerName.toLowerCase()) || customerName.toLowerCase().includes(name)) {
            client = c;
            break;
          }
        }
      }
      if (!client && email) {
        const domain = email.split("@")[1]?.toLowerCase();
        if (domain) client = clientByEmailDomain.get(domain) || null;
      }

      if (!client) {
        skipped++;
        skippedDetails.push(`Invoice #${invoice.DocNumber || invoice.Id} — "${customerName}" ($${invoice.TotalAmt}) — no client match`);
        continue;
      }

      // Build line item descriptions from QB
      const qbLines = (invoice.Line || [])
        .filter((l) => l.DetailType === "SalesItemLineDetail" && l.Description)
        .map((l) => l.Description || "");

      const year = invoice.TxnDate
        ? new Date(invoice.TxnDate).getFullYear()
        : new Date().getFullYear();
      const orderNumber = `ORD-${year}-${String(nextSeq).padStart(4, "0")}`;
      nextSeq++;

      // Create order
      const order = await prisma.order.create({
        data: {
          clientId: client.id,
          orderNumber,
          orderType: "NEW",
          productionStatus: "DELIVERED",
          invoiceStatus: "INVOICE_PAID",
          intakeSource: "QUICKBOOKS",
          notes: `Auto-created from QB Invoice #${invoice.DocNumber || invoice.Id}. Customer: ${customerName}. Items: ${qbLines.join("; ") || "see QB"}`,
          designFiles: [],
        },
      });

      // Create a line item from the invoice total
      const productType = detectProductType(qbLines.join(" "));
      await prisma.orderLineItem.create({
        data: {
          orderId: order.id,
          productType,
          style: qbLines[0] || `QB Invoice #${invoice.DocNumber}`,
          quantity: 1,
          unitCost: invoice.TotalAmt * 0.4,
          unitPrice: invoice.TotalAmt,
        },
      });

      // Create financials linked to QB
      await prisma.orderFinancials.create({
        data: {
          orderId: order.id,
          manufacturerCostTotal: invoice.TotalAmt * 0.4,
          invoiceTotal: invoice.TotalAmt,
          invoiceSent: true,
          invoiceSentDate: invoice.TxnDate ? new Date(invoice.TxnDate) : null,
          invoicePaid: true,
          invoicePaidDate: invoice.MetaData?.LastUpdatedTime ? new Date(invoice.MetaData.LastUpdatedTime) : new Date(),
          invoiceNumber: invoice.DocNumber || null,
          quickbooksInvoiceId: invoice.Id,
          quickbooksRealmId:
            (invoice as QBInvoice & { _sourceRealmId?: string })
              ._sourceRealmId || null,
        },
      });

      await logActivity({
        orderId: order.id,
        clientId: client.id,
        eventType: "SYSTEM",
        user: "quickbooks-import",
        action: `Order created from QB Invoice #${invoice.DocNumber || invoice.Id} ($${invoice.TotalAmt})`,
        metadata: {
          qb_invoice_id: invoice.Id,
          doc_number: invoice.DocNumber,
          customer_name: customerName,
          amount: invoice.TotalAmt,
        },
      });

      created++;
    }

    return NextResponse.json({
      summary: `Created ${created} orders from paid QB invoices. ${skipped} skipped (no client match).`,
      created,
      skipped,
      skippedDetails: skippedDetails.slice(0, 50),
      totalInvoices: allInvoices.length,
      paidUnmatched: unmatched.length,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}

function detectProductType(text: string): "PAJAMAS" | "SWEATER" | "POLO" | "DRESS" | "ROBE" | "OTHER" {
  const lower = text.toLowerCase();
  if (lower.includes("pajama") || lower.includes("pjs") || lower.includes("matchbox")) return "PAJAMAS";
  if (lower.includes("sweater") || lower.includes("crewneck")) return "SWEATER";
  if (lower.includes("polo")) return "POLO";
  if (lower.includes("robe")) return "ROBE";
  if (lower.includes("dress") || lower.includes("swimsuit")) return "DRESS";
  return "OTHER";
}

interface QBInvoice {
  Id: string;
  DocNumber?: string;
  TxnDate?: string;
  DueDate?: string;
  TotalAmt: number;
  Balance: number;
  CustomerRef?: { value: string; name: string };
  BillEmail?: { Address: string };
  Line?: Array<{ DetailType?: string; Description?: string; Amount?: number }>;
  MetaData?: { CreateTime?: string; LastUpdatedTime?: string };
}
