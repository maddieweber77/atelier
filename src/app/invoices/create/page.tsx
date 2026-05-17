"use client";

import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { formatCurrency } from "@/lib/utils";

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";

interface ParsedLineItem {
  description: string;
  productType: string;
  size: string;
  quantity: number;
  unitPrice: number;
  qbItemId: string | null;
  qbItemName: string | null;
  confidence: "high" | "medium" | "low";
}

interface Flag {
  field: string;
  value: unknown;
  reason: string;
  severity: "error" | "warning" | "info";
}

interface ParseResult {
  parsed: {
    customerName: string;
    customerEmail: string | null;
    customerEmailCc: string | null;
    shippingAddress: { line1: string; city: string; state: string; zip: string } | null;
    lineItems: ParsedLineItem[];
    notes: string | null;
    paymentTerms: string | null;
    warnings: string[];
    flags: Flag[];
  };
  customerMatch: {
    status: "exact" | "domain" | "fuzzy" | "none";
    qbCustomerId: string | null;
    qbCustomerName: string | null;
  };
  total: number;
  hasErrors: boolean;
  hasWarnings: boolean;
}

const flagBadge: Record<string, BadgeVariant> = { error: "error", warning: "warning", info: "default" };

// Standard product options for invoice line items — must match QB catalog
const STANDARD_PRODUCTS = [
  { label: "Short Set - XS", productType: "short_sleeve_pj", size: "XS", qbItemId: "5", qbItemName: "Short Set - XS" },
  { label: "Short Set - S", productType: "short_sleeve_pj", size: "S", qbItemId: "8", qbItemName: "Short Set - S" },
  { label: "Short Set - M", productType: "short_sleeve_pj", size: "M", qbItemId: "9", qbItemName: "Short Set - M" },
  { label: "Short Set - L", productType: "short_sleeve_pj", size: "L", qbItemId: "10", qbItemName: "Short Set - L" },
  { label: "Short Set - XL", productType: "short_sleeve_pj", size: "XL", qbItemId: "11", qbItemName: "Short Set - XL" },
  { label: "Short Set - XXL", productType: "short_sleeve_pj", size: "XXL", qbItemId: "12", qbItemName: "Short Set - XXL" },
  { label: "Long Set - XS", productType: "long_sleeve_pj", size: "XS", qbItemId: "6", qbItemName: "Long Set - XS" },
  { label: "Long Set - S", productType: "long_sleeve_pj", size: "S", qbItemId: "13", qbItemName: "Long Set - S" },
  { label: "Long Set - M", productType: "long_sleeve_pj", size: "M", qbItemId: "14", qbItemName: "Long Set - M" },
  { label: "Long Set - L", productType: "long_sleeve_pj", size: "L", qbItemId: "15", qbItemName: "Long Set - L" },
  { label: "Long Set - XL", productType: "long_sleeve_pj", size: "XL", qbItemId: "16", qbItemName: "Long Set - XL" },
  { label: "Long Set - XXL", productType: "long_sleeve_pj", size: "XXL", qbItemId: "17", qbItemName: "Long Set - XXL" },
  { label: "Sweaters", productType: "sweater", size: "", qbItemId: "18", qbItemName: "Sweaters" },
  { label: "Services", productType: "services", size: "", qbItemId: "1", qbItemName: "Services" },
];

export default function CreateInvoicePage() {
  const [inputText, setInputText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [result, setResult] = useState<ParseResult | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{ docNumber: string; total: number; id: string } | null>(null);
  const [emailTo, setEmailTo] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [orders, setOrders] = useState<Array<{ id: string; orderNumber: string; clientName: string }>>([]);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderDropdownOpen, setOrderDropdownOpen] = useState(false);
  const [orderLineItems, setOrderLineItems] = useState<Array<{ id: string; style: string | null; size: string | null; quantity: number; unitPrice: number; productType: string }> | null>(null);
  const [showOverridePrompt, setShowOverridePrompt] = useState(false);
  const [overrideConfirmed, setOverrideConfirmed] = useState<boolean | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [productSearchIndex, setProductSearchIndex] = useState<number | null>(null);
  const [productSearchText, setProductSearchText] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/orders").then((r) => r.json()).then((data) =>
      setOrders(
        data
          .filter((o: { financials: { quickbooksInvoiceId: string | null } | null }) =>
            !o.financials?.quickbooksInvoiceId
          )
          .map((o: { id: string; orderNumber: string; client: { name: string } }) => ({
            id: o.id, orderNumber: o.orderNumber, clientName: o.client.name,
          }))
      )
    );
  }, []);

  async function handleParse() {
    if (!inputText.trim()) return;
    setParsing(true);
    setError("");
    setResult(null);
    setCreated(null);

    const res = await fetch("/api/invoices/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: inputText }),
    });

    if (res.ok) {
      const data = await res.json();
      // Merge primary + CC into one customerEmail field so the user sees all emails
      if (data.parsed.customerEmailCc) {
        data.parsed.customerEmail = [data.parsed.customerEmail, data.parsed.customerEmailCc]
          .filter(Boolean)
          .join(", ");
        data.parsed.customerEmailCc = null;
      }
      setResult(data);
      // Auto-select matching order
      if (data.parsed.customerName) {
        const match = orders.find((o) =>
          o.clientName.toLowerCase().includes(data.parsed.customerName.toLowerCase()) ||
          data.parsed.customerName.toLowerCase().includes(o.clientName.toLowerCase())
        );
        if (match) selectOrder(match.id);
      }
    } else {
      const data = await res.json();
      setError(data.error || "Failed to parse");
    }
    setParsing(false);
  }

  async function handleFileUpload(file: File) {
    setParsing(true);
    setError("");

    if (file.type === "text/plain" || file.type === "text/csv" || file.name.endsWith(".txt") || file.name.endsWith(".csv")) {
      const text = await file.text();
      setInputText(text);
      setParsing(false);
      return;
    }

    // For Excel, extract text server-side
    if (file.name.endsWith(".xlsx") || file.name.endsWith(".xls")) {
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/invoices/extract-text", { method: "POST", body: formData });
        if (res.ok) {
          const { text } = await res.json();
          setInputText(text);
        } else {
          const { error: errMsg } = await res.json();
          setError(errMsg || "Couldn't parse Excel file");
        }
      } catch {
        setError("Couldn't parse Excel file. Try copy-pasting the cells instead.");
      }
      setParsing(false);
      return;
    }

    if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/invoices/extract-text", { method: "POST", body: formData });
        if (res.ok) {
          const { text } = await res.json();
          setInputText(text);
        } else {
          const { error: errMsg } = await res.json();
          setError(errMsg || "Couldn't extract text from PDF");
        }
      } catch {
        setError("Failed to upload PDF. Try copy-pasting the text instead.");
      }
      setParsing(false);
      return;
    }

    // Try reading as text
    try {
      const text = await file.text();
      setInputText(text);
    } catch {
      setError("Couldn't read this file. Please copy-paste the content as text.");
    }
    setParsing(false);
  }

  async function selectOrder(orderId: string) {
    setSelectedOrderId(orderId);
    setOverrideConfirmed(null);
    setShowOverridePrompt(false);
    if (!orderId) { setOrderLineItems(null); return; }
    try {
      const res = await fetch(`/api/orders/${orderId}`);
      if (res.ok) {
        const order = await res.json();
        setOrderLineItems(order.lineItems || []);
        // Check if line items differ from invoice
        if (result && order.lineItems?.length > 0) {
          const orderTotal = order.lineItems.reduce((s: number, li: { quantity: number; unitPrice: number }) => s + li.quantity * li.unitPrice, 0);
          const invoiceTotal = result.parsed.lineItems.reduce((s, li) => s + li.quantity * li.unitPrice, 0);
          const orderQty = order.lineItems.reduce((s: number, li: { quantity: number }) => s + li.quantity, 0);
          const invoiceQty = result.parsed.lineItems.reduce((s, li) => s + li.quantity, 0);
          if (Math.abs(orderTotal - invoiceTotal) > 1 || orderQty !== invoiceQty) {
            setShowOverridePrompt(true);
          }
        }
      }
    } catch { /* silently fail line item fetch */ }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileUpload(file);
  }

  function updateLineItem(index: number, field: string, value: string | number) {
    if (!result) return;
    const updated = { ...result };
    const items = [...updated.parsed.lineItems];
    items[index] = { ...items[index], [field]: value };
    updated.parsed.lineItems = items;
    updated.total = items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
    setResult(updated);
  }

  function removeLineItem(index: number) {
    if (!result) return;
    const updated = { ...result };
    updated.parsed.lineItems = updated.parsed.lineItems.filter((_, i) => i !== index);
    updated.total = updated.parsed.lineItems.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
    setResult(updated);
  }

  function addLineItem() {
    if (!result) return;
    const updated = { ...result };
    updated.parsed.lineItems = [...updated.parsed.lineItems, {
      description: "", productType: "short_sleeve_pj", size: "M", quantity: 1, unitPrice: 70,
      qbItemId: "9", qbItemName: "Short Set - M", confidence: "high" as const,
    }];
    updated.total = updated.parsed.lineItems.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
    setResult(updated);
  }

  async function handleCreate() {
    if (!result) return;
    setCreating(true);
    setError("");

    const res = await fetch("/api/invoices/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: result.parsed.customerName,
        customerEmail: result.parsed.customerEmail,
        qbCustomerId: result.customerMatch.qbCustomerId,
        shippingAddress: result.parsed.shippingAddress,
        lineItems: result.parsed.lineItems,
        notes: result.parsed.notes,
        orderId: selectedOrderId || undefined,
        overrideOrderLineItems: overrideConfirmed === true,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      setCreated({ docNumber: data.invoice.docNumber, total: data.invoice.total, id: data.invoice.id });
      setEmailTo(result.parsed.customerEmail || "");
    } else {
      setError((await res.json()).error || "Failed to create");
    }
    setCreating(false);
  }

  // Recompute flags/errors based on current editable state (not stale parse-time flags)
  const liveFlags = result
    ? result.parsed.flags.filter((f) => {
        // Remove "customer name required" if user has filled it in
        if (f.field === "customerName" && result.parsed.customerName?.trim()) return false;
        // Remove "no line items" if user has added some
        if (f.field === "lineItems" && result.parsed.lineItems.length > 0) return false;
        // Remove "zero quantity" flags if quantities are now > 0
        if (f.field === "quantity" && result.parsed.lineItems.every((li) => li.quantity > 0)) return false;
        return true;
      })
    : [];
  const liveHasErrors = liveFlags.some((f) => f.severity === "error");

  const filteredOrders = orders.filter((o) => {
    if (!orderSearch.trim()) return true;
    const q = orderSearch.toLowerCase();
    return o.orderNumber.toLowerCase().includes(q) || o.clientName.toLowerCase().includes(q);
  });

  const selectedOrder = orders.find((o) => o.id === selectedOrderId);

  return (
    <div className="max-w-4xl">
      <h1 className="text-3xl mb-2">Create Invoice</h1>
      <p className="text-sm text-neutral-500 mb-8">
        Paste an email, drop a file, or type order details. AI will parse it into a QuickBooks invoice.
      </p>

      {/* Input area */}
      {!result && !created && (
        <div>
          <div
            className={`border-2 border-dashed rounded-sm p-6 mb-4 transition-colors text-center ${
              dragOver ? "border-blue bg-periwinkle-50" : "border-neutral-300"
            }`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <p className="text-sm text-neutral-500 mb-2">
              {dragOver ? "Drop file here..." : "Drag & drop a file here, or"}
            </p>
            <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
              Choose File
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv,.pdf,.xlsx,.xls"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
            />
            <p className="text-xs text-neutral-400 mt-2">Supports .txt, .csv, .xlsx, .pdf</p>
          </div>

          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">Or paste text:</p>
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={'Paste order details, email thread, size breakdown...\n\nExample:\n"Brush Creek Ranch wants 50 women\'s short sleeve sets:\nXS-8, S-10, M-12, L-10, XL-8, XXL-2\nPrivate label ($100). Ship to: 66 Brush Creek Ranch Rd, Saratoga WY 82331"'}
            rows={8}
            className="w-full px-4 py-3 text-sm bg-white border border-neutral-300 rounded-sm focus:border-blue focus:outline-none focus:ring-2 focus:ring-periwinkle/40 resize-none mb-4"
          />
          <Button onClick={handleParse} disabled={parsing || !inputText.trim()}>
            {parsing ? "Analyzing with AI..." : "Parse & Preview Invoice"}
          </Button>
        </div>
      )}

      {error && (
        <div className="my-4 p-3 bg-red-50 text-status-error text-sm rounded-sm border border-status-error/20">{error}</div>
      )}

      {/* Invoice Created — Send via QB */}
      {created && !sent && (
        <div className="space-y-6">
          <div className="bg-white border border-status-success/30 rounded-sm p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-lg font-serif text-navy">Invoice #{created.docNumber || "—"} Created</p>
                <p className="text-sm text-neutral-500">{formatCurrency(created.total)}</p>
              </div>
              <a
                href={`https://app.qbo.intuit.com/app/invoice?txnId=${created.id}`}
                target="_blank" rel="noopener noreferrer"
              >
                <Button variant="ghost" size="sm">View in QB</Button>
              </a>
            </div>
          </div>

          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-3">Send Invoice via QuickBooks</p>
            <div>
              <label className="text-xs text-neutral-400">Send to <span className="text-neutral-300">(separate multiple emails with commas)</span></label>
              <input
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                placeholder="buyer@store.com,manager@store.com"
                className="w-full mt-1 px-3 py-2 text-sm border border-neutral-300 rounded-sm focus:border-blue focus:outline-none"
              />
            </div>
          </div>

          <div className="flex gap-3">
            <Button
              onClick={async () => {
                setSending(true);
                setError("");
                // Remove spaces around commas — QB requires no-space format
                const cleanedEmails = emailTo.split(",").map((e) => e.trim()).filter(Boolean).join(",");
                const res = await fetch("/api/invoices/send", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    qbInvoiceId: created.id,
                    customerEmail: cleanedEmails || undefined,
                  }),
                });
                if (res.ok) {
                  setSent(true);
                } else {
                  setError((await res.json()).error || "Failed to send");
                }
                setSending(false);
              }}
              disabled={sending || !emailTo.trim()}
            >
              {sending ? "Sending..." : !emailTo.trim() ? "Enter an email to send" : "Send Invoice via QuickBooks"}
            </Button>
            <Button variant="secondary" onClick={() => { setSent(true); }}>
              Skip — Don&apos;t Send Yet
            </Button>
          </div>
        </div>
      )}

      {/* All done */}
      {sent && (
        <div className="bg-white border border-status-success/30 rounded-sm p-8 text-center">
          <p className="text-2xl font-serif text-navy mb-2">{created ? "Invoice Sent!" : "Done!"}</p>
          <p className="text-sm text-neutral-500 mb-4">
            Invoice #{created?.docNumber || "—"} for {formatCurrency(created?.total || 0)}
          </p>
          <div className="flex gap-3 justify-center">
            <a href={`https://app.qbo.intuit.com/app/invoice?txnId=${created?.id}`} target="_blank" rel="noopener noreferrer">
              <Button variant="secondary">View in QuickBooks</Button>
            </a>
            <Button variant="ghost" onClick={() => { setCreated(null); setResult(null); setInputText(""); setSent(false); setEmailTo(""); }}>
              Create Another
            </Button>
          </div>
        </div>
      )}

      {/* Preview */}
      {result && !created && (
        <div className="space-y-6">
          {/* Flags — recalculated based on current field values */}
          {liveFlags.length > 0 && (
            <div className="bg-white border border-status-warning/30 rounded-sm p-4">
              <p className="text-sm font-medium mb-2">Review Required</p>
              {liveFlags.map((flag, i) => (
                <div key={i} className="flex items-start gap-2 text-sm mb-1">
                  <Badge variant={flagBadge[flag.severity]}>{flag.severity}</Badge>
                  <span className="text-neutral-600">{flag.reason}</span>
                </div>
              ))}
            </div>
          )}

          {/* Customer — editable */}
          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-3">Customer</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-neutral-400">Name</label>
                <input
                  value={result.parsed.customerName}
                  onChange={(e) => setResult({ ...result, parsed: { ...result.parsed, customerName: e.target.value } })}
                  className="w-full mt-1 px-3 py-2 text-sm border border-neutral-300 rounded-sm focus:border-blue focus:outline-none"
                />
                {result.customerMatch.status !== "none" && (
                  <p className="text-xs text-status-success mt-1">QB: {result.customerMatch.qbCustomerName}</p>
                )}
              </div>
              <div>
                <label className="text-xs text-neutral-400">Email(s) <span className="text-neutral-300">— comma-separate for multiple</span></label>
                <input
                  value={result.parsed.customerEmail || ""}
                  onChange={(e) => setResult({ ...result, parsed: { ...result.parsed, customerEmail: e.target.value || null, customerEmailCc: null } })}
                  placeholder="buyer@store.com, manager@store.com"
                  className="w-full mt-1 px-3 py-2 text-sm border border-neutral-300 rounded-sm focus:border-blue focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Link to order — required */}
          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Link to Order</p>
            <p className="text-xs text-neutral-400 mb-3">Only orders without an existing invoice are shown.</p>

            {selectedOrder ? (
              <div className="flex items-center justify-between p-3 bg-periwinkle-50/30 border border-periwinkle/30 rounded-sm">
                <span className="text-sm">
                  <span className="font-mono text-navy">{selectedOrder.orderNumber}</span>
                  <span className="text-neutral-500 ml-2">— {selectedOrder.clientName}</span>
                </span>
                <button
                  onClick={() => { selectOrder(""); setOrderSearch(""); }}
                  className="text-xs text-status-error hover:underline"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="relative">
                <input
                  value={orderSearch}
                  onChange={(e) => { setOrderSearch(e.target.value); setOrderDropdownOpen(true); }}
                  onFocus={() => setOrderDropdownOpen(true)}
                  placeholder="Search by order number or client name..."
                  className={`w-full px-3 py-2 text-sm border rounded-sm focus:outline-none focus:ring-2 focus:ring-periwinkle/40 ${
                    !selectedOrderId ? "border-neutral-300 focus:border-blue" : "border-neutral-300"
                  }`}
                />
                {orderDropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setOrderDropdownOpen(false)} />
                    <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-neutral-200 rounded-sm shadow-lg max-h-60 overflow-y-auto">
                      {filteredOrders.length === 0 ? (
                        <p className="text-sm text-neutral-400 p-3">No matching orders found</p>
                      ) : (
                        filteredOrders.map((o) => (
                          <button
                            key={o.id}
                            onClick={() => {
                              selectOrder(o.id);
                              setOrderSearch("");
                              setOrderDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-lavender-50/50 transition-colors border-b border-neutral-100 last:border-0"
                          >
                            <span className="font-mono text-navy">{o.orderNumber}</span>
                            <span className="text-neutral-500 ml-2">— {o.clientName}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {!selectedOrderId && (
              <p className="text-xs text-status-error mt-2">An order must be selected before creating the invoice.</p>
            )}

            {/* Override prompt — when invoice line items differ from order */}
            {showOverridePrompt && orderLineItems && selectedOrderId && (
              <div className="mt-4 p-4 bg-amber-50/50 border border-status-warning/30 rounded-sm">
                <p className="text-sm font-medium text-navy mb-2">Order details differ from this invoice</p>
                <div className="grid grid-cols-2 gap-4 text-xs mb-3">
                  <div>
                    <p className="uppercase tracking-widest text-neutral-400 mb-1">Current Order</p>
                    {orderLineItems.map((li, i) => (
                      <p key={i} className="text-neutral-600">
                        {li.quantity}x {li.style || li.productType}{li.size ? ` (${li.size})` : ""} — {formatCurrency(li.unitPrice)}
                      </p>
                    ))}
                    <p className="font-medium mt-1 text-neutral-700">
                      Total: {formatCurrency(orderLineItems.reduce((s, li) => s + li.quantity * li.unitPrice, 0))}
                    </p>
                  </div>
                  <div>
                    <p className="uppercase tracking-widest text-neutral-400 mb-1">Invoice</p>
                    {result?.parsed.lineItems.map((li, i) => (
                      <p key={i} className="text-neutral-600">
                        {li.quantity}x {li.description} — {formatCurrency(li.unitPrice)}
                      </p>
                    ))}
                    <p className="font-medium mt-1 text-neutral-700">
                      Total: {formatCurrency(result?.total || 0)}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-neutral-600 mb-3">Would you like to update the order to match this invoice?</p>
                <div className="flex gap-3">
                  <Button
                    size="sm"
                    onClick={() => { setOverrideConfirmed(true); setShowOverridePrompt(false); }}
                  >
                    Yes, Update Order
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => { setOverrideConfirmed(false); setShowOverridePrompt(false); }}
                  >
                    No, Keep As Is
                  </Button>
                </div>
              </div>
            )}

            {overrideConfirmed === true && (
              <p className="mt-2 text-xs text-status-success">Order line items will be updated to match this invoice.</p>
            )}
            {overrideConfirmed === false && (
              <p className="mt-2 text-xs text-neutral-400">Order line items will not be changed.</p>
            )}
          </div>

          {/* Line Items — editable */}
          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs uppercase tracking-widest text-neutral-400">Line Items</p>
              <Button size="sm" variant="secondary" onClick={addLineItem}>+ Add Item</Button>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-xs uppercase tracking-widest text-neutral-400">
                  <th className="py-2 text-left">Product</th>
                  <th className="py-2 text-right w-16">Qty</th>
                  <th className="py-2 text-right w-20">Price</th>
                  <th className="py-2 text-right w-24">Total</th>
                  <th className="py-2 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {result.parsed.lineItems.map((item, i) => {
                  const isSearching = productSearchIndex === i;
                  const filtered = STANDARD_PRODUCTS.filter((p) =>
                    !productSearchText.trim() || p.label.toLowerCase().includes(productSearchText.toLowerCase())
                  );
                  return (
                    <tr key={i}>
                      <td className="py-2 relative">
                        {isSearching ? (
                          <div className="relative">
                            <input
                              autoFocus
                              value={productSearchText}
                              onChange={(e) => setProductSearchText(e.target.value)}
                              placeholder="Search products..."
                              className="w-full px-2 py-1 text-sm border border-blue rounded-sm focus:outline-none"
                            />
                            <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-neutral-200 rounded-sm shadow-lg max-h-48 overflow-y-auto">
                              {filtered.map((p) => (
                                <button
                                  key={p.label}
                                  onClick={() => {
                                    if (!result) return;
                                    const updated = { ...result };
                                    const items = [...updated.parsed.lineItems];
                                    items[i] = {
                                      ...items[i],
                                      description: p.label,
                                      productType: p.productType,
                                      size: p.size,
                                      qbItemId: p.qbItemId,
                                      qbItemName: p.qbItemName,
                                      confidence: "high",
                                    };
                                    updated.parsed.lineItems = items;
                                    updated.total = items.reduce((sum, li) => sum + li.quantity * li.unitPrice, 0);
                                    setResult(updated);
                                    setProductSearchIndex(null);
                                    setProductSearchText("");
                                  }}
                                  className="w-full text-left px-3 py-1.5 text-sm hover:bg-lavender-50/50 transition-colors border-b border-neutral-100 last:border-0"
                                >
                                  {p.label}
                                </button>
                              ))}
                              {filtered.length === 0 && (
                                <p className="px-3 py-2 text-xs text-neutral-400">No matching products</p>
                              )}
                            </div>
                            <div className="fixed inset-0 z-10" onClick={() => { setProductSearchIndex(null); setProductSearchText(""); }} />
                          </div>
                        ) : (
                          <button
                            onClick={() => { setProductSearchIndex(i); setProductSearchText(""); }}
                            className="w-full text-left px-1 py-0.5 text-sm border border-transparent hover:border-neutral-200 rounded-sm cursor-pointer"
                          >
                            {item.description || <span className="text-neutral-400">Select product...</span>}
                          </button>
                        )}
                      </td>
                      <td className="py-2">
                        <input type="number" value={item.quantity} onChange={(e) => updateLineItem(i, "quantity", Number(e.target.value))}
                          className="w-full px-1 py-0.5 text-sm text-right border border-transparent hover:border-neutral-200 focus:border-blue rounded-sm focus:outline-none" />
                      </td>
                      <td className="py-2">
                        <input type="number" step="0.01" value={item.unitPrice} onChange={(e) => updateLineItem(i, "unitPrice", Number(e.target.value))}
                          className="w-full px-1 py-0.5 text-sm text-right border border-transparent hover:border-neutral-200 focus:border-blue rounded-sm focus:outline-none" />
                      </td>
                      <td className="py-2 text-right font-mono">{formatCurrency(item.quantity * item.unitPrice)}</td>
                      <td className="py-2">
                        <button onClick={() => removeLineItem(i)} className="text-xs text-status-error hover:underline">×</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-neutral-200">
                  <td colSpan={3} className="py-3 text-right font-medium">Total</td>
                  <td className="py-3 text-right font-mono text-lg text-navy font-medium">{formatCurrency(result.total)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Notes — editable */}
          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">Invoice Memo</p>
            <textarea
              value={result.parsed.notes || ""}
              onChange={(e) => setResult({ ...result, parsed: { ...result.parsed, notes: e.target.value || null } })}
              rows={2}
              className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-sm focus:border-blue focus:outline-none"
              placeholder="e.g., No payment due until delivery"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <Button onClick={handleCreate} disabled={creating || liveHasErrors || !selectedOrderId || showOverridePrompt}>
              {creating ? "Creating in QuickBooks..." : "Create Invoice in QuickBooks"}
            </Button>
            <Button variant="secondary" onClick={() => setResult(null)}>Edit Input</Button>
            <Button variant="ghost" onClick={() => { setResult(null); setInputText(""); }}>Start Over</Button>
          </div>
        </div>
      )}
    </div>
  );
}
