export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { jsonResponse, errorResponse } from "@/lib/api-helpers";
import { verifyWebhookSignature, checkInvoiceStatus } from "@/lib/quickbooks";
import { logActivity } from "@/lib/order-helpers";

/**
 * POST /api/integrations/quickbooks/webhook — receive QB webhook notifications
 *
 * QB webhooks are batched (~every 5 min). Each notification tells us WHAT changed
 * but not the full payload — we fetch the entity to get details.
 */
export async function POST(request: NextRequest) {
  const payload = await request.text();
  const signature = request.headers.get("intuit-signature") || "";
  const verifierToken = process.env.QB_WEBHOOK_VERIFIER_TOKEN;

  if (!verifierToken) {
    return errorResponse("Webhook verifier not configured", 500);
  }

  // Verify signature
  if (!verifyWebhookSignature(payload, signature, verifierToken)) {
    return errorResponse("Invalid signature", 401);
  }

  const data = JSON.parse(payload);

  // Process each event notification
  for (const eventNotification of data.eventNotifications || []) {
    for (const entity of eventNotification.dataChangeEvent?.entities || []) {
      if (entity.name === "Invoice" || entity.name === "Payment") {
        await handleInvoiceEvent(entity);
      }
    }
  }

  return jsonResponse({ ok: true });
}

async function handleInvoiceEvent(entity: { name: string; id: string; operation: string }) {
  // Find orders that reference this QB invoice
  const financials = await prisma.orderFinancials.findMany({
    where: { quickbooksInvoiceId: entity.id },
    include: { order: true },
  });

  for (const fin of financials) {
    try {
      const status = await checkInvoiceStatus(entity.id);

      if (status.isPaid && !fin.invoicePaid) {
        // Invoice just got paid
        await prisma.orderFinancials.update({
          where: { id: fin.id },
          data: {
            invoicePaid: true,
            invoicePaidDate: new Date(),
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
          user: "quickbooks",
          action: `Invoice paid (QB webhook)`,
          metadata: {
            field: "invoice_status",
            from: fin.order.invoiceStatus,
            to: "INVOICE_PAID",
            qb_invoice_id: entity.id,
          },
        });
      }
    } catch (err) {
      console.error(`Failed to process QB invoice ${entity.id}:`, err);
    }
  }
}
