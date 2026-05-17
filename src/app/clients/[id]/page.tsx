"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/Table";
import {
  ProductionStatusBadge,
  InvoiceStatusBadge,
} from "@/components/StatusBadge";
import { formatCurrency, formatDate } from "@/lib/utils";
import { AdminOnly } from "@/components/auth/AdminOnly";

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";

interface Client {
  id: string;
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  shippingAddress: { street?: string; city?: string; state?: string; zip?: string } | null;
  pipelineStage: string;
  accountManager: string | null;
  paymentTerms: string | null;
  defaultDiscountPct: number | null;
  notes: string | null;
  excludeFromStats: boolean;
  orders: Array<{
    id: string;
    orderNumber: string;
    productionStatus: string;
    invoiceStatus: string;
    createdAt: string;
    financials: { invoiceTotal: number } | null;
  }>;
  creditNotes: Array<{
    id: string;
    creditNumber: string;
    amount: number;
    reason: string;
    status: string;
  }>;
  activityLogs: Array<{
    id: string;
    eventType: string;
    action: string;
    user: string;
    metadata: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

const pipelineBadge: Record<string, { label: string; variant: BadgeVariant }> = {
  PROSPECT: { label: "Prospect", variant: "lavender" },
  SAMPLING: { label: "Sampling", variant: "blue" },
  ACTIVE: { label: "Active", variant: "success" },
  INACTIVE: { label: "Inactive", variant: "default" },
  CHURNED: { label: "Churned", variant: "error" },
};

const accountManagerOptions = [
  { value: "", label: "None" },
  { value: "Alex", label: "Alex" },
  { value: "Jordan", label: "Jordan" },
  { value: "Sam", label: "Sam" },
];

const pipelineOptions = [
  { value: "PROSPECT", label: "Prospect" },
  { value: "SAMPLING", label: "Sampling" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "CHURNED", label: "Churned" },
];

export default function ClientDetailPage() {
  const params = useParams();
  const [client, setClient] = useState<Client | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`/api/clients/${params.id}`)
      .then((r) => r.json())
      .then(setClient);
  }, [params.id]);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const form = new FormData(e.currentTarget);
    const body = {
      name: form.get("name"),
      contactName: form.get("contactName") || null,
      contactEmail: form.get("contactEmail") || null,
      contactPhone: form.get("contactPhone") || null,
      pipelineStage: form.get("pipelineStage"),
      accountManager: form.get("accountManager") || null,
      paymentTerms: form.get("paymentTerms") || null,
      shippingAddress: {
        street: form.get("street") || "",
        city: form.get("city") || "",
        state: form.get("state") || "",
        zip: form.get("zip") || "",
      },
      notes: form.get("notes") || null,
    };
    const res = await fetch(`/api/clients/${params.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const updated = await res.json();
      // Refetch full client with relations
      fetch(`/api/clients/${params.id}`).then((r) => r.json()).then(setClient);
      setEditing(false);
    }
    setSaving(false);
  }

  if (!client) return <p className="text-neutral-400">Loading...</p>;

  const stage = pipelineBadge[client.pipelineStage] || { label: client.pipelineStage, variant: "default" as BadgeVariant };
  const addr = client.shippingAddress;
  const totalInvoiced = client.orders.reduce((sum, o) => sum + (o.financials?.invoiceTotal || 0), 0);

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl">{client.name}</h1>
          <div className="flex items-center gap-3 mt-2 flex-wrap">
            <Badge variant={stage.variant}>{stage.label}</Badge>
            {client.accountManager && (
              <span className="text-sm text-neutral-500">
                Managed by {client.accountManager}
              </span>
            )}
            {client.excludeFromStats && (
              <Badge variant="lavender">Excluded from analytics</Badge>
            )}
          </div>
          <AdminOnly>
            <ExcludeFromStatsToggle
              clientId={client.id}
              current={client.excludeFromStats}
              onSaved={() =>
                fetch(`/api/clients/${client.id}`)
                  .then((r) => r.json())
                  .then(setClient)
              }
            />
          </AdminOnly>
        </div>
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => setEditing(!editing)}>
            {editing ? "Cancel" : "Edit"}
          </Button>
          <Button onClick={() => (window.location.href = `/orders/new?clientId=${client.id}`)}>
            + New Order
          </Button>
        </div>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-neutral-200 rounded-sm p-6 mb-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input name="name" label="Client Name" defaultValue={client.name} required />
            <Select name="pipelineStage" label="Pipeline Stage" options={pipelineOptions} defaultValue={client.pipelineStage} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input name="contactName" label="Contact Name" defaultValue={client.contactName || ""} />
            <Input name="contactEmail" label="Email" defaultValue={client.contactEmail || ""} />
            <Input name="contactPhone" label="Phone" defaultValue={client.contactPhone || ""} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select name="accountManager" label="Account Manager" options={accountManagerOptions} defaultValue={client.accountManager || ""} />
            <Input name="paymentTerms" label="Payment Terms" defaultValue={client.paymentTerms || ""} />
          </div>
          <p className="text-xs uppercase tracking-widest text-neutral-500">Shipping Address</p>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="col-span-2"><Input name="street" placeholder="Street" defaultValue={addr?.street || ""} /></div>
            <Input name="city" placeholder="City" defaultValue={addr?.city || ""} />
            <div className="grid grid-cols-2 gap-3">
              <Input name="state" placeholder="State" defaultValue={addr?.state || ""} />
              <Input name="zip" placeholder="ZIP" defaultValue={addr?.zip || ""} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs uppercase tracking-widest text-neutral-500">Notes</label>
            <textarea name="notes" rows={3} defaultValue={client.notes || ""} className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-sm focus:border-blue focus:outline-none focus:ring-2 focus:ring-periwinkle/40" />
          </div>
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Changes"}</Button>
        </form>
      )}

      {/* Info cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 mb-8">
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">Contact</p>
          <p className="text-sm font-medium">{client.contactName || "—"}</p>
          {client.contactEmail && <p className="text-sm text-neutral-500">{client.contactEmail}</p>}
          {client.contactPhone && <p className="text-sm text-neutral-500">{client.contactPhone}</p>}
        </div>
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">Shipping Address</p>
          {addr?.street ? (
            <div className="text-sm">
              <p>{addr.street}</p>
              <p>{[addr.city, addr.state, addr.zip].filter(Boolean).join(", ")}</p>
            </div>
          ) : (
            <p className="text-sm text-neutral-400">No address on file</p>
          )}
        </div>
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">Financials</p>
          <p className="text-sm">Payment: {client.paymentTerms || "—"}</p>
          <p className="text-sm">Total Invoiced: {formatCurrency(totalInvoiced)}</p>
          <p className="text-sm">Orders: {client.orders.length}</p>
        </div>
      </div>

      {/* Orders table */}
      <div className="bg-white border border-neutral-200 rounded-sm mb-8">
        <div className="px-5 py-4 border-b border-neutral-100">
          <h2 className="text-lg">Orders</h2>
        </div>
        <Table>
          <TableHeader>
            <TableHead>Order #</TableHead>
            <TableHead>Production</TableHead>
            <TableHead>Invoice</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead>Created</TableHead>
          </TableHeader>
          <TableBody>
            {client.orders.length === 0 ? (
              <TableRow>
                <TableCell className="text-neutral-400 text-center py-6" colSpan={5}>No orders yet.</TableCell>
              </TableRow>
            ) : (
              client.orders.map((order) => (
                <TableRow key={order.id} onClick={() => (window.location.href = `/orders/${order.id}`)}>
                  <TableCell className="font-mono text-xs font-medium">{order.orderNumber}</TableCell>
                  <TableCell><ProductionStatusBadge status={order.productionStatus} /></TableCell>
                  <TableCell><InvoiceStatusBadge status={order.invoiceStatus} /></TableCell>
                  <TableCell className="text-right font-mono">{order.financials ? formatCurrency(order.financials.invoiceTotal) : "—"}</TableCell>
                  <TableCell className="text-neutral-500">{formatDate(order.createdAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Credit notes */}
      {client.creditNotes.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-sm">
          <div className="px-5 py-4 border-b border-neutral-100">
            <h2 className="text-lg">Credit Notes</h2>
          </div>
          <Table>
            <TableHeader>
              <TableHead>Credit #</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
            </TableHeader>
            <TableBody>
              {client.creditNotes.map((cn) => (
                <TableRow key={cn.id}>
                  <TableCell className="font-mono text-xs">{cn.creditNumber}</TableCell>
                  <TableCell>{cn.reason}</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(cn.amount)}</TableCell>
                  <TableCell><Badge>{cn.status.toLowerCase()}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Email Communications */}
      {client.activityLogs && client.activityLogs.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-sm mb-8">
          <div className="px-5 py-4 border-b border-neutral-100">
            <h2 className="text-lg">Email Communications</h2>
          </div>
          <div className="p-5 space-y-3">
            {client.activityLogs.map((log) => {
              const meta = log.metadata as Record<string, string> | null;
              return (
                <div key={log.id} className="flex items-start gap-3 text-sm border-b border-neutral-50 pb-2">
                  <span className={`text-xs px-2 py-0.5 rounded ${meta?.direction === "received" ? "bg-periwinkle-50 text-navy" : "bg-neutral-100 text-neutral-500"}`}>
                    {meta?.direction === "received" ? "Received" : "Sent"}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{log.action}</p>
                    {meta?.snippet && (
                      <p className="text-xs text-neutral-400 truncate mt-0.5">{meta.snippet}</p>
                    )}
                  </div>
                  <span className="text-xs text-neutral-400 whitespace-nowrap">{formatDate(log.createdAt)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {client.notes && (
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">Notes</p>
          <p className="text-sm text-neutral-600">{client.notes}</p>
        </div>
      )}
    </div>
  );
}

function ExcludeFromStatsToggle({
  clientId,
  current,
  onSaved,
}: {
  clientId: string;
  current: boolean;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);

  async function toggle() {
    setSaving(true);
    const r = await fetch(`/api/clients/${clientId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ excludeFromStats: !current }),
    });
    setSaving(false);
    if (r.ok) onSaved();
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={saving}
      className="mt-2 text-xs text-neutral-400 hover:text-navy underline transition-colors disabled:opacity-50"
    >
      {saving
        ? "Saving..."
        : current
          ? "Include this client in analytics"
          : "Exclude from analytics (personal/friend)"}
    </button>
  );
}
