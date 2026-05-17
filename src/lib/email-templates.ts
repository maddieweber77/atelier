/**
 * Email templates for automated notifications.
 * All emails are sent from admin@atelier.example via Gmail API.
 * Tone: warm, personal, on-brand — not transactional.
 */

interface TemplateVars {
  contactName: string;
  orderNumber: string;
  productSummary: string;
  invoiceNumber?: string;
  invoiceTotal?: string;
  trackingUrl?: string;
  estimatedDate?: string;
  paymentTerms?: string;
  accountManager: string;
}

export function invoiceReminder30(vars: TemplateVars): { subject: string; body: string } {
  return {
    subject: `Just a friendly follow-up on invoice #${vars.invoiceNumber || vars.orderNumber}`,
    body: `Hi ${vars.contactName},

Just a friendly follow-up on invoice #${vars.invoiceNumber || vars.orderNumber} for your ${vars.productSummary} order. Let us know if you need anything from our end to process payment.

Payment terms: ${vars.paymentTerms || "Per agreement"}
Amount: ${vars.invoiceTotal || "See invoice"}

Best,
${vars.accountManager}
Atelier`,
  };
}

export function invoiceReminder45(vars: TemplateVars): { subject: string; body: string } {
  return {
    subject: `Following up on outstanding invoice #${vars.invoiceNumber || vars.orderNumber}`,
    body: `Hi ${vars.contactName},

Following up on the outstanding balance for order #${vars.orderNumber}. Please let us know the expected payment timeline.

Amount: ${vars.invoiceTotal || "See invoice"}

Best,
${vars.accountManager}
Atelier`,
  };
}

export function orderShipped(vars: TemplateVars): { subject: string; body: string } {
  return {
    subject: `Your Atelier order has shipped — tracking info inside`,
    body: `Hi ${vars.contactName},

Great news — your ${vars.productSummary} has shipped!

Order: #${vars.orderNumber}
${vars.trackingUrl ? `Track your shipment: ${vars.trackingUrl}` : ""}
${vars.estimatedDate ? `Estimated arrival: ${vars.estimatedDate}` : ""}

We'll follow up when it's close to arriving. Let us know if you have any questions.

Best,
${vars.accountManager}
Atelier`,
  };
}

export function orderArrivingToday(vars: TemplateVars): { subject: string; body: string } {
  return {
    subject: `Your Atelier order arrives today`,
    body: `Hi ${vars.contactName},

Your ${vars.productSummary} is arriving today!

Order: #${vars.orderNumber}
${vars.trackingUrl ? `Track delivery: ${vars.trackingUrl}` : ""}

We hope your guests and members love them. Let us know how they turn out.

Best,
${vars.accountManager}
Atelier`,
  };
}

export function reorderCheckin(vars: TemplateVars & { clientName: string }): { subject: string; body: string } {
  return {
    subject: `How are the ${vars.productSummary} doing at ${vars.clientName}?`,
    body: `Hi ${vars.contactName},

It's been about two months since your ${vars.productSummary} arrived — wanted to check in and see how they've been received by your guests/members.

A few things we can help with if useful:

- Marketing assets — professional photos, social media content, or display signage to help move product
- A reorder — happy to get another run going with the same specs, or we can adjust sizes/quantities based on what's selling

Just reply here and we'll take care of it.

Best,
${vars.accountManager}
Atelier`,
  };
}

export function invoiceDeliveryResend(vars: TemplateVars): { subject: string; body: string } {
  return {
    subject: `Invoice #${vars.invoiceNumber || vars.orderNumber} — your order has arrived`,
    body: `Hi ${vars.contactName},

Just confirming your ${vars.productSummary} has been delivered. Attached is your invoice (#${vars.invoiceNumber || vars.orderNumber}) for ${vars.invoiceTotal || "the agreed amount"}.

Payment terms: ${vars.paymentTerms || "Per agreement"}

Let us know if you have any questions about the order.

Best,
${vars.accountManager}
Atelier`,
  };
}
