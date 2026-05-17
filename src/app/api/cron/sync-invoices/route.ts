export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkInvoiceStatus } from "@/lib/quickbooks";
import { logActivity } from "@/lib/order-helpers";
import { jsonResponse, errorResponse } from "@/lib/api-helpers";

/**
 * GET /api/cron/sync-invoices
 *
 * Batch-syncs all linked unpaid invoices with QuickBooks.
 * Designed to run on a schedule (every 15 minutes via Vercel Cron).
 *
 * Only checks invoices that are NOT yet marked as paid, keeping the
 * workload small. Protected by CRON_SECRET to prevent unauthorized calls.
 */
export async function GET(request: NextRequest) {
  // Verify cron secret (skip in development)
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return errorResponse("Unauthorized", 401);
    }
  }

  // Find all orders with linked invoices that aren't paid yet
  const unpaidLinked = await prisma.orderFinancials.findMany({
    where: {
      quickbooksInvoiceId: { not: null },
      invoicePaid: false,
    },
    include: {
      order: { select: { id: true, clientId: true, invoiceStatus: true, active: true } },
    },
  });

  // Skip inactive (soft-deleted) orders
  const toCheck = unpaidLinked.filter((f) => f.order.active);

  const results: Array<{
    orderId: string;
    qbInvoiceId: string;
    status: "updated" | "unchanged" | "error";
    changes?: string[];
    error?: string;
  }> = [];

  for (const fin of toCheck) {
    const qbInvoiceId = fin.quickbooksInvoiceId!;
    try {
      const qbStatus = await checkInvoiceStatus(qbInvoiceId);
      const changes: string[] = [];

      // Check if invoice was paid
      if (qbStatus.isPaid && !fin.invoicePaid) {
        await prisma.orderFinancials.update({
          where: { id: fin.id },
          data: {
            invoicePaid: true,
            invoicePaidDate: new Date(),
            invoiceTotal: qbStatus.totalAmt,
          },
        });
        await prisma.order.update({
          where: { id: fin.orderId },
          data: { invoiceStatus: "INVOICE_PAID" },
        });
        await logActivity({
          orderId: fin.orderId,
          clientId: fin.order.clientId,
          eventType: "INVOICE_CHANGE",
          user: "system",
          action: "Invoice marked as paid (cron sync)",
          metadata: { qb_invoice_id: qbInvoiceId, balance: qbStatus.balance, total: qbStatus.totalAmt },
        });
        changes.push("paid");
      }

      // Check if amount changed
      if (Math.abs(qbStatus.totalAmt - fin.invoiceTotal) >= 0.01) {
        await prisma.orderFinancials.update({
          where: { id: fin.id },
          data: { invoiceTotal: qbStatus.totalAmt },
        });
        changes.push(`amount: $${fin.invoiceTotal} → $${qbStatus.totalAmt}`);
      }

      results.push({
        orderId: fin.orderId,
        qbInvoiceId,
        status: changes.length > 0 ? "updated" : "unchanged",
        changes: changes.length > 0 ? changes : undefined,
      });
    } catch (err) {
      results.push({
        orderId: fin.orderId,
        qbInvoiceId,
        status: "error",
        error: err instanceof Error ? err.message : "Unknown error",
      });
    }
  }

  const updated = results.filter((r) => r.status === "updated").length;
  const errors = results.filter((r) => r.status === "error").length;

  return jsonResponse({
    checked: results.length,
    updated,
    errors,
    results,
  });
}
