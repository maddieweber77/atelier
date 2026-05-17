import { prisma } from "@/lib/prisma";

interface ParsedLineItem {
  product_name: string;
  product_id: string | null;
  product_type: string;
  style: string;
  size: string;
  quantity: number;
  trim_color: string | null;
  unit_price: number | null;
}

interface ParsedOrder {
  confidence: number;
  parsed_order: {
    client_name: string;
    client_id: string | null;
    po_number: string | null;
    line_items: ParsedLineItem[];
    shipping_address: Record<string, string> | null;
    notes: string | null;
    raw_text: string;
  };
  warnings: string[];
}

/**
 * Parse order input using Claude API.
 */
export async function parseOrderWithAI(input: {
  type: "text" | "image";
  content: string;
}): Promise<ParsedOrder> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY not configured");

  // Fetch current clients and products for matching context
  const [clients, products] = await Promise.all([
    prisma.client.findMany({
      where: { active: true },
      select: { id: true, name: true },
    }),
    prisma.product.findMany({
      where: { active: true },
      select: { id: true, name: true, productType: true, basePrice: true, availableSizes: true },
    }),
  ]);

  const systemPrompt = `You are an order parser for Atelier, a luxury custom pajama and sweater company.

CLIENTS (name → id):
${clients.map((c) => `- "${c.name}" → ${c.id}`).join("\n")}

PRODUCTS (name → id, type, price, sizes):
${products.map((p) => `- "${p.name}" → ${p.id}, ${p.productType}, $${p.basePrice}, sizes: ${JSON.stringify(p.availableSizes)}`).join("\n")}

Parse the input into a structured order. Return JSON with this exact shape:
{
  "confidence": 0.0-1.0,
  "client_name": "exact or fuzzy matched client name",
  "client_id": "uuid or null if no match",
  "po_number": "client PO if mentioned, or null",
  "line_items": [
    {
      "product_name": "product name",
      "product_id": "uuid or null",
      "product_type": "PAJAMAS|SWEATER|POLO|DRESS|ROBE|OTHER",
      "style": "style description",
      "size": "XS|S|M|L|XL|XXL or custom",
      "quantity": number,
      "trim_color": "color or null",
      "unit_price": number or null
    }
  ],
  "shipping_address": { "street": "", "city": "", "state": "", "zip": "" } or null,
  "notes": "any additional notes from the input",
  "raw_text": "the original text input",
  "warnings": ["list of things you weren't sure about"]
}

If a size breakdown is given (e.g., "6S, 8M, 6L, 4XL"), create separate line items for each size.
Match client names fuzzily — "DV" = Deer Valley, "The Plaza" = The Plaza, etc.
Match products to the catalog when possible. Default product_type to PAJAMAS if unclear.`;

  const messages: Array<{ role: string; content: unknown }> = [];

  if (input.type === "image") {
    messages.push({
      role: "user",
      content: [
        {
          type: "image",
          source: { type: "base64", media_type: "image/png", data: input.content },
        },
        { type: "text", text: "Parse this into an order." },
      ],
    });
  } else {
    messages.push({
      role: "user",
      content: `Parse this into an order:\n\n${input.content}`,
    });
  }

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
      system: systemPrompt,
      messages,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Anthropic API error ${response.status}: ${err}`);
  }

  const result = await response.json();
  const text = result.content?.[0]?.text || "";

  // Extract JSON from response
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("AI response did not contain valid JSON");
  }

  const parsed = JSON.parse(jsonMatch[0]);

  return {
    confidence: parsed.confidence || 0.5,
    parsed_order: {
      client_name: parsed.client_name || "",
      client_id: parsed.client_id || null,
      po_number: parsed.po_number || null,
      line_items: (parsed.line_items || []).map((item: ParsedLineItem) => ({
        product_name: item.product_name || "",
        product_id: item.product_id || null,
        product_type: item.product_type || "PAJAMAS",
        style: item.style || "",
        size: item.size || "",
        quantity: item.quantity || 1,
        trim_color: item.trim_color || null,
        unit_price: item.unit_price || null,
      })),
      shipping_address: parsed.shipping_address || null,
      notes: parsed.notes || null,
      raw_text: input.type === "text" ? input.content : "(image input)",
    },
    warnings: parsed.warnings || [],
  };
}
