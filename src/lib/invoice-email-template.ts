/**
 * Branded HTML email template for Atelier invoices.
 */

/** Escape special HTML characters to prevent broken rendering */
function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function generateInvoiceEmail(params: {
  customerFirstName: string;
  invoiceNumber: string;
  total: number;
  lineItems: Array<{ description: string; quantity: number; unitPrice: number }>;
  paymentUrl: string;
  message: string;
}): string {
  const { customerFirstName, invoiceNumber, total, lineItems, paymentUrl, message } = params;

  const safeMessage = escapeHtml(message);
  const safeInvoiceNumber = escapeHtml(invoiceNumber);

  const itemRows = lineItems.map((item) => `
    <tr>
      <td style="padding: 8px 0; border-bottom: 1px solid #f0ece6; font-size: 14px; color: #4a443c;">${escapeHtml(item.description)}</td>
      <td style="padding: 8px 0; border-bottom: 1px solid #f0ece6; font-size: 14px; color: #4a443c; text-align: center;">${item.quantity}</td>
      <td style="padding: 8px 0; border-bottom: 1px solid #f0ece6; font-size: 14px; color: #0A013E; text-align: right;">$${(item.quantity * item.unitPrice).toFixed(2)}</td>
    </tr>
  `).join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #ffffff; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">

    <!-- Logo -->
    <div style="text-align: center; margin-bottom: 40px;">
      <p style="font-family: Georgia, serif; font-size: 36px; color: #1a1a3e; margin: 0;">Atelier</p>
    </div>

    <!-- Message -->
    <div style="margin-bottom: 32px;">
      <p style="font-size: 16px; color: #0A013E; line-height: 1.6; white-space: pre-line;">${safeMessage}</p>
    </div>

    <!-- Invoice box -->
    <div style="background-color: #faf8f5; border: 1px solid #e0dbd3; border-radius: 4px; padding: 24px; margin-bottom: 32px;">
      <div style="display: flex; justify-content: space-between; margin-bottom: 16px;">
        <span style="font-size: 12px; text-transform: uppercase; letter-spacing: 2px; color: #a69d90;">Invoice #${safeInvoiceNumber}</span>
      </div>

      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr>
            <th style="padding: 8px 0; border-bottom: 2px solid #e0dbd3; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #a69d90; text-align: left;">Item</th>
            <th style="padding: 8px 0; border-bottom: 2px solid #e0dbd3; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #a69d90; text-align: center;">Qty</th>
            <th style="padding: 8px 0; border-bottom: 2px solid #e0dbd3; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #a69d90; text-align: right;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${itemRows}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2" style="padding: 12px 0 0; font-size: 16px; font-weight: 600; color: #0A013E; text-align: right;">Total</td>
            <td style="padding: 12px 0 0; font-size: 20px; font-weight: 700; color: #0A013E; text-align: right;">$${total.toFixed(2)}</td>
          </tr>
        </tfoot>
      </table>
    </div>

    <!-- Pay button -->
    <div style="text-align: center; margin-bottom: 40px;">
      <a href="${paymentUrl}" style="display: inline-block; background-color: #0A013E; color: #ffffff; text-decoration: none; padding: 14px 40px; border-radius: 4px; font-size: 16px; font-weight: 600; letter-spacing: 0.5px;">
        View & Pay Invoice
      </a>
      <p style="font-size: 12px; color: #a69d90; margin-top: 12px;">No rush — payment is due upon delivery</p>
    </div>

    <!-- Footer -->
    <div style="border-top: 1px solid #e0dbd3; padding-top: 24px; text-align: center;">
      <p style="font-size: 13px; color: #a69d90; margin: 0;">
        Atelier — Where Comfort Meets Community
      </p>
      <p style="font-size: 12px; color: #c9c1b6; margin: 8px 0 0;">
        admin@atelier.example · (704) 999-7750 · atelier.example
      </p>
    </div>

  </div>
</body>
</html>`;
}
