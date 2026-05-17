export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/invoices/send
 * Send a QB invoice via email to the customer.
 * Body: { qbInvoiceId: string, customerEmail: string }
 *
 * customerEmail supports comma-separated addresses (no spaces):
 * e.g., "buyer@store.com,manager@store.com"
 *
 * QB's ?sendTo= parameter accepts comma-separated emails and sends
 * the invoice to ALL of them. This is more reliable than BillEmailCc,
 * which the QB API does not consistently honor.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { qbInvoiceId, customerEmail } = body;

    if (!qbInvoiceId) {
      return NextResponse.json({ error: "qbInvoiceId is required" }, { status: 400 });
    }

    if (!customerEmail) {
      return NextResponse.json({ error: "customerEmail is required — QB needs a recipient to send to" }, { status: 400 });
    }

    const { qbFetch } = await import("@/lib/quickbooks");

    // QB API: send invoice via email
    // ?sendTo= supports comma-separated emails (no spaces, max 100 chars total)
    const sendPath = `/invoice/${qbInvoiceId}/send?sendTo=${encodeURIComponent(customerEmail)}`;

    const result = await qbFetch(sendPath, {
      method: "POST",
    }) as Record<string, unknown>;

    // QB returns the updated Invoice on success, but returns a fault object on failure
    if (result.fault || result.Fault) {
      const fault = (result.fault || result.Fault) as { error?: Array<{ message?: string }>; type?: string };
      const message = fault.error?.[0]?.message || fault.type || "QB returned an error";
      return NextResponse.json({ error: `QuickBooks error: ${message}` }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      message: "Invoice sent via QuickBooks email",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to send" }, { status: 500 });
  }
}
