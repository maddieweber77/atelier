"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { formatCurrency } from "@/lib/utils";

export default function NewOrderPageWrapper() {
  return (
    <Suspense fallback={<p className="text-neutral-400">Loading...</p>}>
      <NewOrderPage />
    </Suspense>
  );
}

interface LineItem {
  key: number;
  productId: string;
  productType: string;
  style: string;
  size: string;
  trimColor: string;
  quantity: number;
  unitCost: number;
  unitPrice: number;
}

const productTypeOptions = [
  { value: "PAJAMAS", label: "Pajamas" },
  { value: "SWEATER", label: "Sweater" },
  { value: "POLO", label: "Polo" },
  { value: "DRESS", label: "Dress" },
  { value: "ROBE", label: "Robe" },
  { value: "OTHER", label: "Other" },
];

let keyCounter = 0;

function NewOrderPage() {
  const searchParams = useSearchParams();
  const preselectedClientId = searchParams.get("clientId") || "";

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string; productType: string; baseCost: number; basePrice: number }>>([]);
  const [manufacturers, setManufacturers] = useState<Array<{ id: string; name: string }>>([]);
  const [clientId, setClientId] = useState(preselectedClientId);
  const [dealName, setDealName] = useState("");
  const [lineItems, setLineItems] = useState<LineItem[]>([
    { key: keyCounter++, productId: "", productType: "PAJAMAS", style: "", size: "", trimColor: "", quantity: 1, unitCost: 0, unitPrice: 0 },
  ]);

  useEffect(() => {
    Promise.all([
      fetch("/api/clients").then((r) => r.json()),
      fetch("/api/products").then((r) => r.json()),
      fetch("/api/manufacturers").then((r) => r.json()),
    ]).then(([c, p, m]) => {
      setClients(c);
      setProducts(p);
      setManufacturers(m);
    });
  }, []);

  function updateLineItem(key: number, field: string, value: string | number) {
    setLineItems((items) =>
      items.map((item) => {
        if (item.key !== key) return item;
        const updated = { ...item, [field]: value };

        // Auto-fill pricing when product is selected
        if (field === "productId" && value) {
          const product = products.find((p) => p.id === value);
          if (product) {
            updated.productType = product.productType;
            updated.unitCost = product.baseCost;
            updated.unitPrice = product.basePrice;
          }
        }
        return updated;
      })
    );
  }

  function addLineItem() {
    setLineItems((items) => [
      ...items,
      { key: keyCounter++, productId: "", productType: "PAJAMAS", style: "", size: "", trimColor: "", quantity: 1, unitCost: 0, unitPrice: 0 },
    ]);
  }

  function removeLineItem(key: number) {
    setLineItems((items) => items.filter((i) => i.key !== key));
  }

  const totalCost = lineItems.reduce((sum, i) => sum + i.unitCost * i.quantity, 0);
  const totalRevenue = lineItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const form = new FormData(e.currentTarget);
    const body = {
      clientId,
      dealName: dealName.trim(),
      designer: form.get("designer") as string || undefined,
      manufacturerId: form.get("manufacturerId") as string || undefined,
      poNumber: form.get("poNumber") as string || undefined,
      notes: form.get("notes") as string || undefined,
      lineItems: lineItems
        .filter((i) => i.quantity > 0)
        .map((i) => ({
          productId: i.productId || undefined,
          productType: i.productType,
          style: i.style || undefined,
          size: i.size || undefined,
          trimColor: i.trimColor || undefined,
          quantity: i.quantity,
          unitCost: i.unitCost,
          unitPrice: i.unitPrice,
        })),
    };

    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      try {
        const data = await res.json();
        setError(data.error || "Something went wrong");
      } catch {
        setError("Something went wrong");
      }
      setSaving(false);
      return;
    }

    const order = await res.json();
    window.location.href = `/orders/${order.id}`;
  }

  const clientOptions = [{ value: "", label: "Select client..." }, ...clients.map((c) => ({ value: c.id, label: c.name }))];
  const mfrOptions = [{ value: "", label: "None" }, ...manufacturers.map((m) => ({ value: m.id, label: m.name }))];
  const productOptions = [{ value: "", label: "Custom item" }, ...products.map((p) => ({ value: p.id, label: `${p.name} (${formatCurrency(p.basePrice)})` }))];

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl">New Order</h1>
        <Button variant="secondary" onClick={() => (window.location.href = "/orders/new/ai-intake")}>
          AI Intake
        </Button>
      </div>

      {error && (
        <div className="mb-6 p-3 bg-red-50 text-status-error text-sm rounded-sm border border-status-error/20">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Header fields */}
        <div className="bg-white border border-neutral-200 rounded-sm p-6 space-y-4">
          <Select label="Client" options={clientOptions} value={clientId} onChange={(e) => setClientId(e.target.value)} required />
          <Input label="Deal Name" value={dealName} onChange={(e) => setDealName(e.target.value)} placeholder="e.g., Spring Sweaters Sample" required />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input name="designer" label="Designer" placeholder="Designer name" />
            <Select name="manufacturerId" label="Manufacturer" options={mfrOptions} />
            <Input name="poNumber" label="Client PO #" />
          </div>
        </div>

        {/* Line items */}
        <div className="bg-white border border-neutral-200 rounded-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg">Line Items</h2>
            <Button type="button" variant="secondary" size="sm" onClick={addLineItem}>
              + Add Item
            </Button>
          </div>

          <div className="space-y-4">
            {lineItems.map((item) => (
              <div key={item.key} className="border border-neutral-100 rounded-sm p-4 bg-neutral-50/50">
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 mb-3">
                  <div className="col-span-2">
                    <Select
                      label="Product"
                      options={productOptions}
                      value={item.productId}
                      onChange={(e) => updateLineItem(item.key, "productId", e.target.value)}
                    />
                  </div>
                  <Select
                    label="Type"
                    options={productTypeOptions}
                    value={item.productType}
                    onChange={(e) => updateLineItem(item.key, "productType", e.target.value)}
                  />
                  <Input
                    label="Style"
                    value={item.style}
                    onChange={(e) => updateLineItem(item.key, "style", e.target.value)}
                    placeholder="Long Sleeve"
                  />
                  <Input
                    label="Size"
                    value={item.size}
                    onChange={(e) => updateLineItem(item.key, "size", e.target.value)}
                    placeholder="M"
                  />
                  <Input
                    label="Trim"
                    value={item.trimColor}
                    onChange={(e) => updateLineItem(item.key, "trimColor", e.target.value)}
                    placeholder="Navy"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                  <Input
                    label="Qty"
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) => updateLineItem(item.key, "quantity", Number(e.target.value))}
                  />
                  <Input
                    label="Unit Cost ($)"
                    type="number"
                    step="0.01"
                    value={item.unitCost}
                    onChange={(e) => updateLineItem(item.key, "unitCost", Number(e.target.value))}
                  />
                  <Input
                    label="Unit Price ($)"
                    type="number"
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) => updateLineItem(item.key, "unitPrice", Number(e.target.value))}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-mono">{formatCurrency(item.unitPrice * item.quantity)}</span>
                    {lineItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLineItem(item.key)}
                        className="text-xs text-status-error hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="mt-6 pt-4 border-t border-neutral-200 flex justify-end gap-8 text-sm">
            <div>
              <span className="text-neutral-500">Cost: </span>
              <span className="font-mono">{formatCurrency(totalCost)}</span>
            </div>
            <div>
              <span className="text-neutral-500">Revenue: </span>
              <span className="font-mono font-medium">{formatCurrency(totalRevenue)}</span>
            </div>
            <div>
              <span className="text-neutral-500">Margin: </span>
              <span className="font-mono text-status-success">
                {totalRevenue > 0 ? `${(((totalRevenue - totalCost) / totalRevenue) * 100).toFixed(0)}%` : "—"}
              </span>
            </div>
          </div>
        </div>

        {/* Notes */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs uppercase tracking-widest text-neutral-500">Notes</label>
          <textarea name="notes" rows={3} className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-sm focus:border-navy focus:outline-none focus:ring-1 focus:ring-lavender/30" />
        </div>

        <div className="flex gap-3">
          <Button type="submit" disabled={saving || !clientId || !dealName.trim()}>
            {saving ? "Creating..." : "Create Order"}
          </Button>
          <Button type="button" variant="secondary" onClick={() => window.history.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
