export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

/**
 * GET /api/orders/[id]/suggested-invoices
 *
 * Returns QB invoices ranked by how likely they match this order.
 * Shows ALL fields from both our order and QB invoice.
 */
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id: orderId } = await params;
    const { prisma } = await import("@/lib/prisma");
    const { qbFetch } = await import("@/lib/quickbooks");
    const { isGenericDomain, scoreName } = await import("@/lib/customer-matching");

    // Get the order with all details
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        client: true,
        financials: true,
        lineItems: { select: { style: true, productType: true, quantity: true, unitPrice: true, unitCost: true } },
      },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // Get all QB invoices that aren't already linked to other orders
    const linkedInvoiceIds = new Set(
      (await prisma.orderFinancials.findMany({
        where: { quickbooksInvoiceId: { not: null }, orderId: { not: orderId } },
        select: { quickbooksInvoiceId: true },
      })).map((f) => f.quickbooksInvoiceId)
    );

    // Fetch all invoices from QB
    let startPosition = 1;
    const allInvoices: QBInvoice[] = [];
    while (true) {
      const query = `SELECT * FROM Invoice STARTPOSITION ${startPosition} MAXRESULTS 100`;
      const res = await qbFetch(`/query?query=${encodeURIComponent(query)}`) as {
        QueryResponse: { Invoice?: QBInvoice[] };
      };
      const invoices = res.QueryResponse?.Invoice || [];
      if (invoices.length === 0) break;
      allInvoices.push(...invoices);
      startPosition += invoices.length;
      if (invoices.length < 100) break;
    }

    // Filter out already-linked invoices
    const available = allInvoices.filter((inv) => !linkedInvoiceIds.has(inv.Id));

    // Score each invoice for this order
    const clientName = order.client.name.toLowerCase();
    const clientEmail = order.client.contactEmail?.toLowerCase() || "";
    const clientDomain = clientEmail.split("@")[1] || "";
    const orderTotal = order.financials?.invoiceTotal || 0;
    const orderDate = new Date(order.createdAt);

    const scored = available.map((inv) => {
      const invCustomer = (inv.CustomerRef?.name || "").toLowerCase();
      const invEmail = (inv.BillEmail?.Address || "").toLowerCase();
      const invDomain = invEmail.split("@")[1] || "";
      const invDate = inv.TxnDate ? new Date(inv.TxnDate) : null;

      let score = 0;
      const reasons: string[] = [];

      // Name match — use scored word overlap instead of substring
      if (invCustomer && clientName) {
        if (invCustomer === clientName) {
          score += 50;
          reasons.push("Exact client name match");
        } else {
          const nameScore = scoreName(clientName, invCustomer);
          if (nameScore >= 0.8) {
            score += 40;
            reasons.push("Strong client name match");
          } else if (nameScore >= 0.5) {
            score += 25;
            reasons.push("Partial client name match");
          }
        }
      }

      // Email domain match — skip generic domains (gmail, yahoo, etc.)
      if (clientDomain && invDomain && clientDomain === invDomain && !isGenericDomain(clientDomain)) {
        score += 25;
        reasons.push("Email domain match");
      }

      // Amount match
      const amountDiff = Math.abs(inv.TotalAmt - orderTotal);
      if (amountDiff < 1) {
        score += 40;
        reasons.push("Exact amount match");
      } else if (amountDiff < 100) {
        score += 20;
        reasons.push(`Amount close ($${amountDiff.toFixed(0)} diff)`);
      } else if (amountDiff < 500) {
        score += 5;
        reasons.push(`Amount somewhat close ($${amountDiff.toFixed(0)} diff)`);
      }

      // Date proximity
      let dateDiffDays: number | null = null;
      if (invDate) {
        dateDiffDays = Math.round(Math.abs(invDate.getTime() - orderDate.getTime()) / (1000 * 60 * 60 * 24));
        if (dateDiffDays < 30) {
          score += 15;
          reasons.push(`${dateDiffDays} days apart`);
        } else if (dateDiffDays < 90) {
          score += 5;
          reasons.push(`${dateDiffDays} days apart`);
        }
      }

      // QB line items
      const qbLineItems = (inv.Line || [])
        .filter((l) => l.DetailType === "SalesItemLineDetail" && l.Description)
        .map((l) => ({
          description: l.Description || "",
          amount: l.Amount || 0,
          quantity: l.SalesItemLineDetail?.Qty || 0,
          unitPrice: l.SalesItemLineDetail?.UnitPrice || 0,
          itemName: l.SalesItemLineDetail?.ItemRef?.name || "",
        }));

      return {
        // QB Invoice — ALL fields
        qbInvoiceId: inv.Id,
        docNumber: inv.DocNumber || null,
        customerName: inv.CustomerRef?.name || null,
        customerQBId: inv.CustomerRef?.value || null,
        customerEmail: inv.BillEmail?.Address || null,
        amount: inv.TotalAmt,
        balance: inv.Balance,
        isPaid: inv.Balance === 0 && inv.TotalAmt > 0,
        txnDate: inv.TxnDate || null,
        dueDate: inv.DueDate || null,
        shipDate: inv.ShipDate || null,
        emailStatus: inv.EmailStatus || null,
        shipAddr: inv.ShipAddr ? {
          line1: inv.ShipAddr.Line1 || "",
          city: inv.ShipAddr.City || "",
          state: inv.ShipAddr.CountrySubDivisionCode || "",
          zip: inv.ShipAddr.PostalCode || "",
        } : null,
        qbLineItems,
        memo: inv.CustomerMemo?.value || null,
        createdTime: inv.MetaData?.CreateTime || null,
        lastUpdated: inv.MetaData?.LastUpdatedTime || null,

        // Match scoring
        score,
        reasons,
        amountDiff,
        dateDiffDays,
      };
    });

    // Sort by score descending, take top 5 suggestions
    const topMatches = scored
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    // Our order details
    const orderDetails = {
      id: order.id,
      orderNumber: order.orderNumber,
      clientName: order.client.name,
      clientEmail: order.client.contactEmail,
      clientPhone: order.client.contactPhone,
      accountManager: order.client.accountManager,
      orderType: order.orderType,
      productionStatus: order.productionStatus,
      invoiceStatus: order.invoiceStatus,
      orderTotal,
      orderDate: order.createdAt,
      notes: order.notes,
      designer: order.designer,
      lineItems: order.lineItems.map((l) => ({
        style: l.style,
        productType: l.productType,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        unitCost: l.unitCost,
        lineTotal: l.unitPrice * l.quantity,
      })),
    };

    // Return ALL available invoices with searchable fields for client-side search
    const allInvoicesSearchable = scored.map((inv) => ({
      qbInvoiceId: inv.qbInvoiceId,
      docNumber: inv.docNumber,
      customerName: inv.customerName,
      customerEmail: inv.customerEmail,
      amount: inv.amount,
      balance: inv.balance,
      isPaid: inv.isPaid,
      txnDate: inv.txnDate,
      dueDate: inv.dueDate,
      emailStatus: inv.emailStatus,
      shipAddr: inv.shipAddr,
      qbLineItems: inv.qbLineItems,
      memo: inv.memo,
      createdTime: inv.createdTime,
      lastUpdated: inv.lastUpdated,
    }));

    return NextResponse.json({
      order: orderDetails,
      suggestedInvoices: topMatches,
      allInvoices: allInvoicesSearchable,
      totalQBInvoices: allInvoices.length,
      availableInvoices: available.length,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}

interface QBInvoice {
  Id: string;
  DocNumber?: string;
  TxnDate?: string;
  DueDate?: string;
  ShipDate?: string;
  TotalAmt: number;
  Balance: number;
  CustomerRef?: { value: string; name: string };
  BillEmail?: { Address: string };
  ShipAddr?: { Line1?: string; City?: string; CountrySubDivisionCode?: string; PostalCode?: string };
  CustomerMemo?: { value: string };
  EmailStatus?: string;
  Line?: Array<{
    DetailType?: string;
    Description?: string;
    Amount?: number;
    SalesItemLineDetail?: { Qty?: number; UnitPrice?: number; ItemRef?: { name?: string } };
  }>;
  MetaData?: { CreateTime?: string; LastUpdatedTime?: string };
}
