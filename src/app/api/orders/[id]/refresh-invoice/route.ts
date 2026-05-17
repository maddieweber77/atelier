export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/orders/[id]/refresh-invoice
 *
 * Checks the linked QB invoice's current status and updates the order
 * if anything has changed (e.g., invoice was paid since last check).
 * Returns { updated: boolean, changes: string[] } so the UI knows whether to refresh.
 */
export async function POST(_request: NextRequest, { params }: Params) {
  try {
    const { id: orderId } = await params;
    const { prisma } = await import("@/lib/prisma");
    const { checkInvoiceStatus } = await import("@/lib/quickbooks");
    const { logActivity } = await import("@/lib/order-helpers");

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { financials: true },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (!order.financials?.quickbooksInvoiceId) {
      return NextResponse.json({ error: "No invoice linked to this order" }, { status: 400 });
    }

    const qbInvoiceId = order.financials.quickbooksInvoiceId;
    const status = await checkInvoiceStatus(qbInvoiceId);
    const changes: string[] = [];

    // Check if payment status changed
    if (status.isPaid && !order.financials.invoicePaid) {
      await prisma.orderFinancials.update({
        where: { id: order.financials.id },
        data: {
          invoicePaid: true,
          invoicePaidDate: new Date(),
          invoiceTotal: status.totalAmt,
        },
      });
      await prisma.order.update({
        where: { id: orderId },
        data: { invoiceStatus: "INVOICE_PAID" },
      });
      await logActivity({
        orderId,
        clientId: order.clientId,
        eventType: "INVOICE_CHANGE",
        user: "system",
        action: `Invoice marked as paid (synced from QuickBooks)`,
        metadata: { qb_invoice_id: qbInvoiceId, balance: status.balance, total: status.totalAmt },
      });
      changes.push("Invoice marked as paid");
    }

    // Check if amount changed
    if (Math.abs(status.totalAmt - order.financials.invoiceTotal) >= 0.01) {
      await prisma.orderFinancials.update({
        where: { id: order.financials.id },
        data: { invoiceTotal: status.totalAmt },
      });
      changes.push(`Invoice total updated: $${order.financials.invoiceTotal} → $${status.totalAmt}`);
    }

    // Check if previously paid invoice was reopened (e.g., refund)
    if (!status.isPaid && order.financials.invoicePaid) {
      await prisma.orderFinancials.update({
        where: { id: order.financials.id },
        data: {
          invoicePaid: false,
          invoicePaidDate: null,
          invoiceTotal: status.totalAmt,
        },
      });
      await prisma.order.update({
        where: { id: orderId },
        data: { invoiceStatus: "INVOICE_SENT" },
      });
      await logActivity({
        orderId,
        clientId: order.clientId,
        eventType: "INVOICE_CHANGE",
        user: "system",
        action: `Invoice reopened (balance: $${status.balance}, synced from QuickBooks)`,
        metadata: { qb_invoice_id: qbInvoiceId, balance: status.balance, total: status.totalAmt },
      });
      changes.push("Invoice reopened (was paid, now has balance)");
    }

    return NextResponse.json({
      updated: changes.length > 0,
      changes,
      currentStatus: {
        isPaid: status.isPaid,
        balance: status.balance,
        totalAmt: status.totalAmt,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to check invoice status" }, { status: 500 });
  }
}
