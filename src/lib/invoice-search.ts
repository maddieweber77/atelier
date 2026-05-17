/**
 * Client-side invoice search logic.
 * Matches invoices by customer name, email address, email domain, or invoice number.
 */

export interface SearchableInvoice {
  qbInvoiceId: string;
  docNumber: string | null;
  customerName: string | null;
  customerEmail: string | null;
  amount: number;
  balance: number;
  isPaid: boolean;
  txnDate: string | null;
  dueDate: string | null;
  emailStatus: string | null;
  shipAddr: { line1: string; city: string; state: string; zip: string } | null;
  qbLineItems: Array<{ description: string; amount: number; quantity: number; unitPrice: number; itemName: string }>;
  memo: string | null;
  createdTime: string | null;
  lastUpdated: string | null;
}

/** Search invoices by customer name, email, email domain, or invoice number */
export function searchInvoices(invoices: SearchableInvoice[], query: string): SearchableInvoice[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];

  return invoices.filter((inv) => {
    // Match on customer name (substring match)
    const name = (inv.customerName || "").toLowerCase();
    if (name && name.includes(q)) return true;

    // Match on email address (substring match)
    const email = (inv.customerEmail || "").toLowerCase();
    if (email && email.includes(q)) return true;

    // Match on email domain (e.g., searching "brushcreek" matches "info@brushcreekranch.com")
    const domain = email.split("@")[1] || "";
    if (domain && domain.includes(q)) return true;

    // Match on invoice number
    const docNum = (inv.docNumber || "").toLowerCase();
    if (docNum && docNum.includes(q)) return true;

    return false;
  });
}
