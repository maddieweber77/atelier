"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";

interface OrderOption {
  id: string;
  orderNumber: string;
  clientName: string;
  manufacturerId: string | null;
}

export default function NewPurchaseOrderPage() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [manufacturers, setManufacturers] = useState<Array<{ id: string; name: string }>>([]);
  const [orders, setOrders] = useState<OrderOption[]>([]);
  const [selectedMfr, setSelectedMfr] = useState("");
  const [selectedOrders, setSelectedOrders] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch("/api/manufacturers").then((r) => r.json()).then(setManufacturers);
    fetch("/api/orders").then((r) => r.json()).then((data) =>
      setOrders(
        data.map((o: { id: string; orderNumber: string; client: { name: string }; manufacturerId: string | null }) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          clientName: o.client.name,
          manufacturerId: o.manufacturerId,
        }))
      )
    );
  }, []);

  // Filter orders to those assigned to the selected manufacturer
  const eligibleOrders = selectedMfr
    ? orders.filter((o) => o.manufacturerId === selectedMfr)
    : [];

  function toggleOrder(orderId: string) {
    setSelectedOrders((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const form = new FormData(e.currentTarget);
    const body = {
      manufacturerId: selectedMfr,
      orderIds: Array.from(selectedOrders),
      shippingCost: form.get("shippingCost") ? Number(form.get("shippingCost")) : 0,
      estimatedReadyDate: form.get("estimatedReadyDate") || undefined,
      notes: form.get("notes") || undefined,
    };

    const res = await fetch("/api/purchase-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Something went wrong");
      setSaving(false);
      return;
    }

    const po = await res.json();
    window.location.href = `/purchase-orders/${po.id}`;
  }

  const mfrOptions = [{ value: "", label: "Select manufacturer..." }, ...manufacturers.map((m) => ({ value: m.id, label: m.name }))];

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl mb-8">New Purchase Order</h1>

      {error && (
        <div className="mb-6 p-3 bg-red-50 text-status-error text-sm rounded-sm border border-status-error/20">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Select
          label="Manufacturer"
          options={mfrOptions}
          value={selectedMfr}
          onChange={(e) => { setSelectedMfr(e.target.value); setSelectedOrders(new Set()); }}
          required
        />

        {selectedMfr && (
          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-3">
              Bundle Orders ({eligibleOrders.length} available)
            </p>
            {eligibleOrders.length === 0 ? (
              <p className="text-sm text-neutral-400">No orders assigned to this manufacturer.</p>
            ) : (
              <div className="space-y-2">
                {eligibleOrders.map((o) => (
                  <label key={o.id} className="flex items-center gap-3 p-2 rounded-sm hover:bg-lavender-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedOrders.has(o.id)}
                      onChange={() => toggleOrder(o.id)}
                      className="accent-navy"
                    />
                    <span className="font-mono text-xs">{o.orderNumber}</span>
                    <span className="text-sm text-neutral-500">{o.clientName}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input name="shippingCost" label="Shipping Cost ($)" type="number" step="0.01" placeholder="0.00" />
          <Input name="estimatedReadyDate" label="Est. Ready Date" type="date" />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs uppercase tracking-widest text-neutral-500">Notes</label>
          <textarea name="notes" rows={3} className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-sm focus:border-blue focus:outline-none focus:ring-2 focus:ring-periwinkle/40" />
        </div>

        <div className="flex gap-3">
          <Button type="submit" disabled={saving || !selectedMfr}>{saving ? "Creating..." : "Create PO"}</Button>
          <Button type="button" variant="secondary" onClick={() => window.history.back()}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
