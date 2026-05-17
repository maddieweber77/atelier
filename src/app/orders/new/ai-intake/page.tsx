"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { formatCurrency } from "@/lib/utils";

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

interface ParseResult {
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

export default function AIIntakePage() {
  const [inputText, setInputText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [result, setResult] = useState<ParseResult | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  async function handleParse() {
    if (!inputText.trim()) return;
    setParsing(true);
    setError("");
    setResult(null);

    try {
      const res = await fetch("/api/orders/ai-parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "text", content: inputText }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Parsing failed");
        setParsing(false);
        return;
      }

      setResult(await res.json());
    } catch (err) {
      setError("Failed to connect to AI service");
    }
    setParsing(false);
  }

  async function handleCreate() {
    if (!result?.parsed_order) return;
    setCreating(true);

    const body = {
      clientId: result.parsed_order.client_id,
      poNumber: result.parsed_order.po_number,
      notes: result.parsed_order.notes,
      intakeSource: "AI_PARSED",
      lineItems: result.parsed_order.line_items.map((item) => ({
        productId: item.product_id || undefined,
        productType: item.product_type || "PAJAMAS",
        style: item.style,
        size: item.size,
        quantity: item.quantity,
        trimColor: item.trim_color || undefined,
        unitPrice: item.unit_price || undefined,
        unitCost: item.unit_price ? item.unit_price * 0.43 : undefined,
      })),
    };

    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      const order = await res.json();
      window.location.href = `/orders/${order.id}`;
    }
    setCreating(false);
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-3xl mb-2">AI Order Intake</h1>
      <p className="text-sm text-neutral-500 mb-8">
        Paste an email, text message, or order details and AI will parse it into a draft order for you to review.
      </p>

      {/* Input */}
      <div className="mb-6">
        <textarea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={'Paste order details here...\n\nExample: "Deer Valley needs 24 long sleeve pajama sets - 6 S, 8 M, 6 L, 4 XL - navy trim"'}
          rows={6}
          className="w-full px-4 py-3 text-sm bg-white border border-neutral-300 rounded-sm focus:border-blue focus:outline-none focus:ring-2 focus:ring-periwinkle/40 resize-none"
        />
        <div className="flex gap-3 mt-3">
          <Button onClick={handleParse} disabled={parsing || !inputText.trim()}>
            {parsing ? "Parsing..." : "Parse with AI"}
          </Button>
          <Button variant="secondary" onClick={() => (window.location.href = "/orders/new")}>
            Manual Entry
          </Button>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-3 bg-red-50 text-status-error text-sm rounded-sm border border-status-error/20">
          {error}
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="space-y-6">
          {/* Confidence + warnings */}
          <div className="flex items-center gap-3">
            <Badge variant={result.confidence > 0.8 ? "success" : result.confidence > 0.5 ? "warning" : "error"}>
              {Math.round(result.confidence * 100)}% confidence
            </Badge>
            {result.warnings.length > 0 && (
              <span className="text-xs text-status-warning">
                {result.warnings.length} warning{result.warnings.length > 1 ? "s" : ""}
              </span>
            )}
          </div>

          {result.warnings.length > 0 && (
            <div className="bg-amber-50/50 border border-status-warning/20 rounded-sm p-4">
              <p className="text-xs uppercase tracking-widest text-status-warning mb-2">Warnings</p>
              <ul className="text-sm text-neutral-600 space-y-1">
                {result.warnings.map((w, i) => (
                  <li key={i}>- {w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Parsed order */}
          <div className="bg-white border border-periwinkle/30 rounded-sm p-6 space-y-4">
            <h2 className="text-lg">Parsed Order</h2>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-neutral-400">Client: </span>
                <span className="font-medium">
                  {result.parsed_order.client_name}
                  {!result.parsed_order.client_id && (
                    <Badge variant="warning" className="ml-2">Not matched</Badge>
                  )}
                </span>
              </div>
              {result.parsed_order.po_number && (
                <div>
                  <span className="text-neutral-400">PO #: </span>
                  <span>{result.parsed_order.po_number}</span>
                </div>
              )}
            </div>

            {/* Line items */}
            <div className="border border-neutral-100 rounded-sm">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs uppercase tracking-widest text-neutral-400">
                    <th className="px-3 py-2 text-left">Product</th>
                    <th className="px-3 py-2 text-left">Size</th>
                    <th className="px-3 py-2 text-left">Trim</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {result.parsed_order.line_items.map((item, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2">
                        {item.product_name || item.style}
                        {!item.product_id && <Badge variant="warning" className="ml-2 text-[10px]">custom</Badge>}
                      </td>
                      <td className="px-3 py-2">{item.size || "—"}</td>
                      <td className="px-3 py-2 text-neutral-500">{item.trim_color || "—"}</td>
                      <td className="px-3 py-2 text-right">{item.quantity}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {item.unit_price ? formatCurrency(item.unit_price) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {result.parsed_order.notes && (
              <p className="text-sm text-neutral-500">Notes: {result.parsed_order.notes}</p>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <Button
              onClick={handleCreate}
              disabled={creating || !result.parsed_order.client_id}
            >
              {creating ? "Creating..." : "Create Order from Draft"}
            </Button>
            <Button variant="secondary" onClick={() => {
              // Open manual form pre-filled with parsed data
              const params = new URLSearchParams();
              if (result.parsed_order.client_id) params.set("clientId", result.parsed_order.client_id);
              window.location.href = `/orders/new?${params}`;
            }}>
              Edit in Form
            </Button>
            <Button variant="ghost" onClick={() => setResult(null)}>
              Start Over
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
