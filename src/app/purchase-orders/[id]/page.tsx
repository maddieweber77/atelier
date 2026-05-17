"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { formatCurrency, formatDate } from "@/lib/utils";

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";

interface PurchaseOrder {
  id: string;
  poNumber: string;
  status: string;
  totalUnits: number;
  totalCost: number;
  shippingCost: number;
  landedCostTotal: number;
  estimatedReadyDate: string | null;
  actualShipDate: string | null;
  trackingNumber: string | null;
  shippingCarrier: string | null;
  notes: string | null;
  orderIds: string[];
  manufacturer: { id: string; name: string };
}

const statusOptions = [
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Sent" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "IN_PRODUCTION", label: "In Production" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "RECEIVED", label: "Received" },
];

const statusBadge: Record<string, BadgeVariant> = {
  DRAFT: "default",
  SENT: "lavender",
  CONFIRMED: "blue",
  IN_PRODUCTION: "navy",
  SHIPPED: "success",
  RECEIVED: "success",
};

export default function PurchaseOrderDetailPage() {
  const params = useParams();
  const [po, setPO] = useState<PurchaseOrder | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`/api/purchase-orders/${params.id}`).then((r) => r.json()).then(setPO);
  }, [params.id]);

  async function updateStatus(newStatus: string) {
    await fetch(`/api/purchase-orders/${params.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    fetch(`/api/purchase-orders/${params.id}`).then((r) => r.json()).then(setPO);
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const form = new FormData(e.currentTarget);
    await fetch(`/api/purchase-orders/${params.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shippingCost: Number(form.get("shippingCost")) || 0,
        trackingNumber: form.get("trackingNumber") || null,
        shippingCarrier: form.get("shippingCarrier") || null,
        estimatedReadyDate: form.get("estimatedReadyDate") || null,
        actualShipDate: form.get("actualShipDate") || null,
        notes: form.get("notes") || null,
      }),
    });
    fetch(`/api/purchase-orders/${params.id}`).then((r) => r.json()).then(setPO);
    setEditing(false);
    setSaving(false);
  }

  if (!po) return <p className="text-neutral-400">Loading...</p>;

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl">{po.poNumber}</h1>
          <p className="text-sm text-neutral-500 mt-1">{po.manufacturer.name}</p>
        </div>
        <Button variant="secondary" onClick={() => setEditing(!editing)}>
          {editing ? "Cancel" : "Edit"}
        </Button>
      </div>

      {/* Status */}
      <div className="bg-white border border-periwinkle/30 rounded-sm p-5 mb-8">
        <p className="text-xs uppercase tracking-widest text-neutral-400 mb-3">Status</p>
        <Select options={statusOptions} value={po.status} onChange={(e) => updateStatus(e.target.value)} />
      </div>

      {/* Financials */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-6 mb-8">
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Units</p>
          <p className="text-xl font-serif">{po.totalUnits}</p>
        </div>
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Cost</p>
          <p className="text-xl font-serif">{formatCurrency(po.totalCost)}</p>
        </div>
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Shipping</p>
          <p className="text-xl font-serif">{formatCurrency(po.shippingCost)}</p>
        </div>
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Landed Total</p>
          <p className="text-xl font-serif text-navy">{formatCurrency(po.landedCostTotal)}</p>
        </div>
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="bg-white border border-neutral-200 rounded-sm p-6 space-y-4 mb-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input name="shippingCost" label="Shipping Cost ($)" type="number" step="0.01" defaultValue={po.shippingCost} />
            <Input name="estimatedReadyDate" label="Est. Ready Date" type="date" defaultValue={po.estimatedReadyDate?.split("T")[0] || ""} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input name="shippingCarrier" label="Carrier" defaultValue={po.shippingCarrier || ""} placeholder="e.g., DHL, FedEx" />
            <Input name="trackingNumber" label="Tracking #" defaultValue={po.trackingNumber || ""} />
          </div>
          <Input name="actualShipDate" label="Actual Ship Date" type="date" defaultValue={po.actualShipDate?.split("T")[0] || ""} />
          <div className="flex flex-col gap-1.5">
            <label className="text-xs uppercase tracking-widest text-neutral-500">Notes</label>
            <textarea name="notes" rows={3} defaultValue={po.notes || ""} className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-sm focus:border-blue focus:outline-none focus:ring-2 focus:ring-periwinkle/40" />
          </div>
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Changes"}</Button>
        </form>
      ) : (
        <div className="bg-white border border-neutral-200 rounded-sm p-5 space-y-3 mb-8">
          <DetailRow label="Est. Ready" value={formatDate(po.estimatedReadyDate)} />
          <DetailRow label="Ship Date" value={formatDate(po.actualShipDate)} />
          <DetailRow label="Carrier" value={po.shippingCarrier} />
          <DetailRow label="Tracking" value={po.trackingNumber} />
          <DetailRow label="Orders Bundled" value={`${(po.orderIds as string[]).length} orders`} />
        </div>
      )}

      {po.notes && !editing && (
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">Notes</p>
          <p className="text-sm text-neutral-600">{po.notes}</p>
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-neutral-500">{label}</span>
      <span className="text-navy">{value || "—"}</span>
    </div>
  );
}
