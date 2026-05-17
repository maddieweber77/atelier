export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { generateInvoiceEmail } from "@/lib/invoice-email-template";

/**
 * POST /api/invoices/send-email
 * Sends a branded HTML invoice email via Gmail (or creates a draft if send fails).
 * Body: { to, subject, message, cc?, invoice: { customerFirstName, invoiceNumber, total, lineItems, paymentUrl } }
 */
export async function POST(request: NextRequest) {
  try {
    const { to, subject, message, cc, invoice } = await request.json();

    if (!to || !subject || !message) {
      return NextResponse.json({ error: "to, subject, and message are required" }, { status: 400 });
    }

    // Get Gmail access token from auth session
    const { auth } = await import("@/lib/auth");
    const session = await auth();
    const token = (session as unknown as Record<string, unknown> | null)?.accessToken as string;

    if (!token) {
      return NextResponse.json({ error: "Not authenticated with Gmail" }, { status: 401 });
    }

    // Build HTML body using the branded template if invoice data is provided
    const htmlBody = invoice
      ? generateInvoiceEmail({
          customerFirstName: invoice.customerFirstName || "there",
          invoiceNumber: invoice.invoiceNumber || "",
          total: invoice.total || 0,
          lineItems: invoice.lineItems || [],
          paymentUrl: invoice.paymentUrl || "",
          message,
        })
      : `<html><body><p style="white-space: pre-line;">${message}</p></body></html>`;

    // Create the email in RFC 2822 format with HTML content
    const email = [
      `To: ${to}`,
      ...(cc ? [`Cc: ${cc}`] : []),
      `Subject: ${subject}`,
      `MIME-Version: 1.0`,
      `Content-Type: text/html; charset=utf-8`,
      "",
      htmlBody,
    ].join("\r\n");

    // Base64url encode
    const encodedEmail = Buffer.from(email)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

    // Try sending directly via Gmail first
    try {
      const sendRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          raw: encodedEmail,
        }),
      });

      if (sendRes.ok) {
        const sent = await sendRes.json();
        return NextResponse.json({
          success: true,
          messageId: sent.id,
          method: "sent",
          message: "Branded email sent via Gmail",
        });
      }

      // Send failed — consume the response body before moving on
      await sendRes.text();
    } catch {
      // Send request itself failed (network error, etc.) — fall through to draft
    }

    // Fall back to creating a draft (this is what worked before)
    const draftRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/drafts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: { raw: encodedEmail },
      }),
    });

    if (!draftRes.ok) {
      const err = await draftRes.text();
      return NextResponse.json({ error: "Gmail draft failed", details: err }, { status: 500 });
    }

    const draft = await draftRes.json();

    return NextResponse.json({
      success: true,
      draftId: draft.id,
      method: "draft",
      message: "Email saved as Gmail draft — open Gmail to review and send it",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
