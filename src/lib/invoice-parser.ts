/**
 * AI-powered invoice parser + QB item mapper.
 *
 * Takes raw text/email/order details and:
 * 1. Uses Claude to extract structured order data
 * 2. Maps to QuickBooks item catalog
 * 3. Flags uncertain fields for human review
 */

// QB item catalog — maps product type + size to QB item ID
export const QB_ITEMS: Record<string, Record<string, { id: string; name: string }>> = {
  short: {
    XS: { id: "5", name: "Short Set - XS" },
    S: { id: "8", name: "Short Set - S" },
    M: { id: "9", name: "Short Set - M" },
    L: { id: "10", name: "Short Set - L" },
    XL: { id: "11", name: "Short Set - XL" },
    XXL: { id: "12", name: "Short Set - XXL" },
  },
  long: {
    XS: { id: "6", name: "Long Set - XS" },
    S: { id: "13", name: "Long Set - S" },
    M: { id: "14", name: "Long Set - M" },
    L: { id: "15", name: "Long Set - L" },
    XL: { id: "16", name: "Long Set - XL" },
    XXL: { id: "17", name: "Long Set - XXL" },
  },
  sweater: { _any: { id: "18", name: "Sweaters" } },
  services: { _any: { id: "1", name: "Services" } },
};

export interface ParsedLineItem {
  description: string;
  productType: string;
  size: string;
  quantity: number;
  unitPrice: number;
  qbItemId: string | null;
  qbItemName: string | null;
  confidence: "high" | "medium" | "low";
}

export interface ParsedInvoice {
  customerName: string;
  customerEmail: string | null;
  customerEmailCc: string | null;
  shippingAddress: {
    line1: string;
    city: string;
    state: string;
    zip: string;
  } | null;
  lineItems: ParsedLineItem[];
  notes: string | null;
  paymentTerms: string | null;
  warnings: string[];
  flags: Array<{
    field: string;
    value: unknown;
    reason: string;
    severity: "error" | "warning" | "info";
  }>;
}

/**
 * Filter out Atelier internal emails and return client emails.
 * First email → To, second → CC.
 */
export function extractClientEmails(emails: string | string[] | null): {
  primary: string | null;
  cc: string | null;
} {
  if (!emails) return { primary: null, cc: null };

  const list = Array.isArray(emails) ? emails : [emails];
  const clientEmails = list
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e && !e.endsWith("@atelier.example"));

  return {
    primary: clientEmails[0] || null,
    cc: clientEmails[1] || null,
  };
}

/**
 * Map a product description + size to a QB item.
 */
export function mapToQBItem(productType: string, size: string): { id: string; name: string } | null {
  const type = productType.toLowerCase();
  let category: string | null = null;

  if (type.includes("label") || type.includes("service") || type.includes("fee") || type.includes("custom")) {
    category = "services";
  } else if (type.includes("short") || (type.includes("pajama") && !type.includes("long"))) {
    category = "short";
  } else if (type.includes("long")) {
    category = "long";
  } else if (type.includes("sweater") || type.includes("crewneck") || type.includes("embroidery") || type.includes("intarsia")) {
    category = "sweater";
  }

  if (!category) return null;

  const sizeMap = QB_ITEMS[category];
  const normalizedSize = size.toUpperCase().trim();
  const item = sizeMap[normalizedSize] || sizeMap["_any"];

  return item || null;
}

/**
 * Validate a parsed invoice and flag problems.
 */
export function validateAndFlag(invoice: ParsedInvoice, customerMatch: "exact" | "domain" | "fuzzy" | "none"): void {
  // Customer flags
  if (customerMatch === "none") {
    invoice.flags.push({
      field: "customerName",
      value: invoice.customerName,
      reason: "Customer not found in QuickBooks — will create new",
      severity: "warning",
    });
  } else if (customerMatch === "fuzzy") {
    invoice.flags.push({
      field: "customerName",
      value: invoice.customerName,
      reason: "Fuzzy name match — please verify",
      severity: "info",
    });
  } else if (customerMatch === "domain") {
    invoice.flags.push({
      field: "customerName",
      value: invoice.customerName,
      reason: "Matched by email domain — please verify name",
      severity: "info",
    });
  }

  // Line item flags
  for (const item of invoice.lineItems) {
    if (!item.qbItemId) {
      invoice.flags.push({
        field: "lineItem",
        value: `${item.description}`,
        reason: "No matching QB product — will use generic 'Services'",
        severity: "warning",
      });
    }
    if (item.unitPrice === 0) {
      invoice.flags.push({
        field: "unitPrice",
        value: `${item.description}: $0`,
        reason: "Price is $0 — is this intentional?",
        severity: "warning",
      });
    }
    if (item.quantity <= 0) {
      invoice.flags.push({
        field: "quantity",
        value: `${item.description}: ${item.quantity}`,
        reason: "Invalid quantity",
        severity: "error",
      });
    }
  }

  // Validation errors
  if (!invoice.customerName?.trim()) {
    invoice.flags.push({ field: "customerName", value: "", reason: "Customer name is required", severity: "error" });
  }
  if (invoice.lineItems.length === 0) {
    invoice.flags.push({ field: "lineItems", value: 0, reason: "No line items found", severity: "error" });
  }
}

/**
 * Parse raw text using Claude API.
 */
export async function parseInvoiceWithAI(
  content: string,
  clientNames: string[],
  apiKey: string
): Promise<ParsedInvoice> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      system: `You are an order parser for Atelier, a luxury custom pajama and sweater company.

Products and standard prices:
- Women's Short Sleeve Pajama Set: $70/set (sizes XS-XXL)
- Women's Long Sleeve Pajama Set: $70/set (sizes XS-XXL)
- Men's Short Sleeve Pajama Set: $70/set (sizes XS-XXL)
- Men's Long Sleeve Pajama Set: $70/set (sizes XS-XXL)
- Children's Pajama Set: $50/set (sizes 2Y-12Y)
- Embroidery Sweater: $85/sweater (sizes XS-XXL)
- Intarsia Knit Sweater: $80/sweater (sizes XS-XXL)
- Private/Custom Label: $100 flat fee

Known clients:
${clientNames.slice(0, 50).map((n) => `- ${n}`).join("\n")}

Extract the order into this exact JSON structure:
{
  "customerName": "string",
  "customerEmails": ["array of all email addresses found in the text, or empty array"],
  "shippingAddress": { "line1": "", "city": "", "state": "", "zip": "" } or null,
  "lineItems": [
    {
      "description": "human readable description",
      "productType": "short_sleeve_pj | long_sleeve_pj | sweater | label_fee | other",
      "size": "XS | S | M | L | XL | XXL | N/A",
      "quantity": number,
      "unitPrice": number,
      "confidence": "high | medium | low"
    }
  ],
  "notes": "any special instructions or null",
  "paymentTerms": "e.g. Net 30, Due on delivery, or null",
  "warnings": ["list of things you're uncertain about"]
}

Create separate line items for each size. If the style isn't specified (short vs long sleeve), default to short sleeve.
If price isn't mentioned, use the standard price.`,
      messages: [{ role: "user", content: `Parse this into an invoice:\n\n${content}` }],
    }),
  });

  if (!response.ok) {
    throw new Error(`Claude API error ${response.status}: ${await response.text()}`);
  }

  const result = await response.json();
  const text = result.content?.[0]?.text || "";
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("AI response did not contain valid JSON");

  const parsed = JSON.parse(jsonMatch[0]);

  // Map line items to QB items
  const lineItems: ParsedLineItem[] = (parsed.lineItems || []).map((item: Record<string, unknown>) => {
    const qbItem = mapToQBItem(item.productType as string, item.size as string);
    return {
      description: item.description || "",
      productType: item.productType || "other",
      size: item.size || "N/A",
      quantity: item.quantity || 0,
      unitPrice: item.unitPrice || 0,
      qbItemId: qbItem?.id || null,
      qbItemName: qbItem?.name || null,
      confidence: item.confidence || "medium",
    };
  });

  // Extract client emails — filter out @atelier.example, first → To, second → CC
  // Supports both the new array format and legacy single-string format
  const rawEmails = parsed.customerEmails || parsed.customerEmail || null;
  const { primary, cc } = extractClientEmails(rawEmails);

  return {
    customerName: parsed.customerName || "",
    customerEmail: primary,
    customerEmailCc: cc,
    shippingAddress: parsed.shippingAddress || null,
    lineItems,
    notes: parsed.notes || null,
    paymentTerms: parsed.paymentTerms || null,
    warnings: parsed.warnings || [],
    flags: [],
  };
}
