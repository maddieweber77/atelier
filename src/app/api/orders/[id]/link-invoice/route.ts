export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/orders/[id]/link-invoice
 * Manually link a QB invoice to an order.
 * Body: { quickbooksInvoiceId: string }
 *
 * Rules:
 * - One order can only have one invoice
 * - One invoice can only be linked to one order
 */
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { id: orderId } = await params;
    const body = await request.json();
    const qbInvoiceId = body?.quickbooksInvoiceId;

    if (!qbInvoiceId) {
      return NextResponse.json({ error: "quickbooksInvoiceId is required" }, { status: 400 });
    }

    const { prisma } = await import("@/lib/prisma");
    const { qbFetch } = await import("@/lib/quickbooks");
    const { logActivity } = await import("@/lib/order-helpers");

    // Check order exists
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { financials: true },
    });
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // Rule: cannot link invoice to orders that aren't ready for invoicing
    const noInvoiceStatuses = ["DESIGN_IN_PROGRESS", "DESIGN_APPROVED", "SAMPLING", "ON_HOLD", "CANCELLED"];
    if (noInvoiceStatuses.includes(order.productionStatus)) {
      return NextResponse.json({
        error: `Cannot link invoice — order is in "${order.productionStatus.replace(/_/g, " ").toLowerCase()}". Must be in production or later.`,
      }, { status: 400 });
    }

    // Rule: check if this invoice is already linked to a DIFFERENT order
    const existingLink = await prisma.orderFinancials.findFirst({
      where: {
        quickbooksInvoiceId: qbInvoiceId,
        orderId: { not: orderId },
      },
      include: { order: { select: { orderNumber: true } } },
    });
    if (existingLink) {
      return NextResponse.json({
        error: `This invoice is already linked to order ${existingLink.order.orderNumber}`,
      }, { status: 409 });
    }

    // Fetch the invoice from QB to get details
    const invoiceRes = await qbFetch(`/invoice/${qbInvoiceId}`) as {
      Invoice: {
        Id: string;
        DocNumber?: string;
        TotalAmt: number;
        Balance: number;
        TxnDate?: string;
        Line?: Array<{ Description?: string; DetailType?: string }>;
      };
    };
    const inv = invoiceRes.Invoice;
    const isPaid = inv.Balance === 0 && inv.TotalAmt > 0;

    // Update financials
    if (order.financials) {
      await prisma.orderFinancials.update({
        where: { id: order.financials.id },
        data: {
          quickbooksInvoiceId: inv.Id,
          invoiceNumber: inv.DocNumber || null,
          invoiceTotal: inv.TotalAmt,
          invoiceSent: true,
          invoicePaid: isPaid,
          invoicePaidDate: isPaid ? new Date() : null,
        },
      });
    } else {
      await prisma.orderFinancials.create({
        data: {
          orderId,
          quickbooksInvoiceId: inv.Id,
          invoiceNumber: inv.DocNumber || null,
          invoiceTotal: inv.TotalAmt,
          invoiceSent: true,
          invoicePaid: isPaid,
          invoicePaidDate: isPaid ? new Date() : null,
        },
      });
    }

    // Update order invoice status
    await prisma.order.update({
      where: { id: orderId },
      data: { invoiceStatus: isPaid ? "INVOICE_PAID" : "INVOICE_SENT" },
    });

    await logActivity({
      orderId,
      clientId: order.clientId,
      eventType: "INVOICE_CHANGE",
      user: "manual",
      action: `Manually linked QB Invoice #${inv.DocNumber || inv.Id} ($${inv.TotalAmt}) — ${isPaid ? "PAID" : "SENT"}`,
      metadata: { qb_invoice_id: inv.Id, doc_number: inv.DocNumber, amount: inv.TotalAmt },
    });

    return NextResponse.json({
      success: true,
      invoiceNumber: inv.DocNumber,
      amount: inv.TotalAmt,
      isPaid,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}

/**
 * DELETE /api/orders/[id]/link-invoice
 * Unlink the QB invoice from this order.
 */
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const { id: orderId } = await params;
    const { prisma } = await import("@/lib/prisma");

    const financials = await prisma.orderFinancials.findUnique({ where: { orderId } });
    if (!financials?.quickbooksInvoiceId) {
      return NextResponse.json({ error: "No invoice linked to this order" }, { status: 400 });
    }

    await prisma.orderFinancials.update({
      where: { id: financials.id },
      data: { quickbooksInvoiceId: null, invoiceNumber: null },
    });

    return NextResponse.json({ success: true, unlinked: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
