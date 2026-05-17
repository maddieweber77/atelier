"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { formatDate, formatCurrency, daysBetween, estimatedShipDate, shipmentTimeliness } from "@/lib/utils";
import { ProductionStatusBadge } from "@/components/StatusBadge";
import {
  Table, TableHeader, TableHead, TableBody, TableRow, TableCell,
} from "@/components/ui/Table";

interface Manufacturer {
  id: string;
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  country: string | null;
  productTypes: string[];
  defaultLeadTimeDays: number | null;
  defaultShippingDays: number | null;
  paymentTerms: string | null;
  currency: string;
  notes: string | null;
  active: boolean;
  products: Array<{ id: string; name: string; productType: string }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    productionStatus: string;
    orderPlacedDate: string | null;
    estimatedShipDate: string | null;
    actualShipDate: string | null;
    deliveredDate: string | null;
    specialDeadline: string | null;
    createdAt: string;
    client: { id: string; name: string };
    financials: { invoiceTotal: number } | null;
  }>;
}

export default function ManufacturerDetailPage() {
  const params = useParams();
  const [mfr, setMfr] = useState<Manufacturer | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`/api/manufacturers/${params.id}`)
      .then((res) => res.json())
      .then(setMfr);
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
      country: form.get("country") || null,
      currency: form.get("currency") || "USD",
      defaultLeadTimeDays: form.get("defaultLeadTimeDays") ? Number(form.get("defaultLeadTimeDays")) : null,
      defaultShippingDays: form.get("defaultShippingDays") ? Number(form.get("defaultShippingDays")) : null,
      paymentTerms: form.get("paymentTerms") || null,
      notes: form.get("notes") || null,
    };

    const res = await fetch(`/api/manufacturers/${params.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const updated = await res.json();
    setMfr({ ...mfr!, ...updated });
    setEditing(false);
    setSaving(false);
  }

  if (!mfr) {
    return <p className="text-neutral-400">Loading...</p>;
  }

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl">{mfr.name}</h1>
        <Button variant="secondary" onClick={() => setEditing(!editing)}>
          {editing ? "Cancel" : "Edit"}
        </Button>
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="space-y-5">
          <Input name="name" label="Name" defaultValue={mfr.name} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input name="contactName" label="Contact" defaultValue={mfr.contactName || ""} />
            <Input name="contactEmail" label="Email" defaultValue={mfr.contactEmail || ""} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input name="contactPhone" label="Phone" defaultValue={mfr.contactPhone || ""} />
            <Input name="country" label="Country" defaultValue={mfr.country || ""} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input name="currency" label="Currency" defaultValue={mfr.currency} />
            <Input name="defaultLeadTimeDays" label="Lead Time" type="number" defaultValue={mfr.defaultLeadTimeDays || ""} />
            <Input name="defaultShippingDays" label="Ship Time" type="number" defaultValue={mfr.defaultShippingDays || ""} />
          </div>
          <Input name="paymentTerms" label="Payment Terms" defaultValue={mfr.paymentTerms || ""} />
          <div className="flex flex-col gap-1.5">
            <label className="text-xs uppercase tracking-widest text-neutral-500">Notes</label>
            <textarea name="notes" rows={3} defaultValue={mfr.notes || ""} className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-sm focus:border-navy focus:outline-none focus:ring-1 focus:ring-lavender/30" />
          </div>
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Changes"}</Button>
        </form>
      ) : (
        <div className="space-y-6">
          <DetailSection title="Contact">
            <DetailRow label="Name" value={mfr.contactName} />
            <DetailRow label="Email" value={mfr.contactEmail} />
            <DetailRow label="Phone" value={mfr.contactPhone} />
          </DetailSection>

          <DetailSection title="Details">
            <DetailRow label="Country" value={mfr.country} />
            <DetailRow label="Currency" value={mfr.currency} />
            <DetailRow label="Lead Time" value={mfr.defaultLeadTimeDays ? `${mfr.defaultLeadTimeDays} days` : null} />
            <DetailRow label="Shipping Time" value={mfr.defaultShippingDays ? `${mfr.defaultShippingDays} days` : null} />
            <DetailRow label="Payment Terms" value={mfr.paymentTerms} />
          </DetailSection>

          {mfr.notes && (
            <DetailSection title="Notes">
              <p className="text-sm text-neutral-600">{mfr.notes}</p>
            </DetailSection>
          )}

          {mfr.products?.length > 0 && (
            <DetailSection title="Products">
              <div className="flex flex-wrap gap-2">
                {mfr.products.map((p) => (
                  <a key={p.id} href={`/products/${p.id}`} className="no-underline">
                    <Badge variant="lavender">{p.name}</Badge>
                  </a>
                ))}
              </div>
            </DetailSection>
          )}

          {/* Portal Invite */}
          <InviteSection manufacturerId={mfr.id} />

          {/* Production Dashboard */}
          <ProductionDashboard orders={mfr.orders || []} leadTimeDays={mfr.defaultLeadTimeDays} />
        </div>
      )}
    </div>
  );
}

function ProductionDashboard({ orders, leadTimeDays }: {
  orders: Manufacturer["orders"];
  leadTimeDays: number | null;
}) {
  const inProduction = orders.filter((o) =>
    ["IN_PRODUCTION", "MANUFACTURER_PAID"].includes(o.productionStatus)
  );
  const allActive = orders.filter((o) =>
    !["CANCELLED", "ON_HOLD"].includes(o.productionStatus)
  );

  return (
    <div className="bg-white border border-neutral-200 rounded-sm p-5">
      <h3 className="text-sm font-sans font-medium uppercase tracking-widest text-neutral-400 mb-4">
        Production Dashboard
      </h3>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-4">
        <div className="text-center p-3 border border-neutral-100 rounded-sm">
          <p className="text-2xl font-serif text-navy">{inProduction.length}</p>
          <p className="text-xs text-neutral-400">In Production</p>
        </div>
        <div className="text-center p-3 border border-neutral-100 rounded-sm">
          <p className="text-2xl font-serif text-navy">{orders.filter((o) => o.productionStatus === "SHIPPED").length}</p>
          <p className="text-xs text-neutral-400">Shipped</p>
        </div>
        <div className="text-center p-3 border border-neutral-100 rounded-sm">
          <p className="text-2xl font-serif text-navy">{orders.filter((o) => o.productionStatus === "DELIVERED").length}</p>
          <p className="text-xs text-neutral-400">Delivered</p>
        </div>
        <div className="text-center p-3 border border-neutral-100 rounded-sm">
          <p className="text-2xl font-serif text-navy">{allActive.length}</p>
          <p className="text-xs text-neutral-400">Total Orders</p>
        </div>
      </div>

      {/* In-production orders table */}
      {inProduction.length > 0 && (
        <div className="mt-4">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">Currently In Production</p>
          <Table>
            <TableHeader>
              <TableHead>Order</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Days In Production</TableHead>
              <TableHead>Est. Ship</TableHead>
              <TableHead>Status</TableHead>
            </TableHeader>
            <TableBody>
              {inProduction.map((order) => {
                const estShip = order.estimatedShipDate
                  || (order.orderPlacedDate && leadTimeDays
                    ? estimatedShipDate(order.orderPlacedDate, leadTimeDays)?.toISOString()
                    : null);
                const daysInProd = daysBetween(order.orderPlacedDate || order.createdAt, new Date().toISOString());
                const timeliness = shipmentTimeliness(estShip, order.actualShipDate);

                return (
                  <TableRow key={order.id} onClick={() => window.location.href = `/orders/${order.id}`}>
                    <TableCell className="font-mono text-xs font-medium">{order.orderNumber}</TableCell>
                    <TableCell>{order.client.name}</TableCell>
                    <TableCell>
                      <span className="font-mono">{daysInProd ?? "—"}</span>
                      <span className="text-neutral-400 text-xs ml-1">days</span>
                    </TableCell>
                    <TableCell className="text-neutral-500">{formatDate(estShip || null)}</TableCell>
                    <TableCell>
                      {timeliness.status === "late" ? (
                        <Badge variant="error">{timeliness.daysDiff}d late</Badge>
                      ) : timeliness.status === "on_time" ? (
                        <Badge variant="success">{timeliness.daysDiff}d until ship</Badge>
                      ) : (
                        <Badge variant="default">—</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* All orders history */}
      {orders.length > 0 && (
        <div className="mt-6">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">All Orders ({orders.length})</p>
          <Table>
            <TableHeader>
              <TableHead>Order</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Created</TableHead>
            </TableHeader>
            <TableBody>
              {orders.slice(0, 20).map((order) => (
                <TableRow key={order.id} onClick={() => window.location.href = `/orders/${order.id}`}>
                  <TableCell className="font-mono text-xs">{order.orderNumber}</TableCell>
                  <TableCell>{order.client.name}</TableCell>
                  <TableCell><ProductionStatusBadge status={order.productionStatus} /></TableCell>
                  <TableCell className="text-right font-mono">{order.financials ? formatCurrency(order.financials.invoiceTotal) : "—"}</TableCell>
                  <TableCell className="text-neutral-500">{formatDate(order.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-neutral-200 rounded-sm p-5">
      <h3 className="text-sm font-sans font-medium uppercase tracking-widest text-neutral-400 mb-3">{title}</h3>
      <div className="space-y-2">{children}</div>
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

function InviteSection({ manufacturerId }: { manufacturerId: string }) {
  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError("");
    setInviteUrl("");

    try {
      const res = await fetch(`/api/manufacturers/${manufacturerId}/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name: name || undefined }),
      });
      const data = await res.json();
      if (res.ok) {
        setInviteUrl(data.inviteUrl);
        setEmail("");
        setName("");
      } else {
        setError(data.error || "Failed to create invite");
      }
    } catch {
      setError("Something went wrong");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="bg-white border border-neutral-200 rounded-sm p-5">
      <h3 className="text-sm font-sans font-medium uppercase tracking-widest text-neutral-400 mb-3">
        Manufacturer Portal
      </h3>

      {!showForm && !inviteUrl && (
        <Button variant="secondary" size="sm" onClick={() => setShowForm(true)}>
          Invite to Portal
        </Button>
      )}

      {showForm && !inviteUrl && (
        <form onSubmit={handleInvite} className="space-y-3 max-w-md">
          <Input
            id="invite-email"
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="contact@manufacturer.com"
            required
          />
          <Input
            id="invite-name"
            label="Name (optional)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Their name"
          />
          {error && <p className="text-sm text-status-error">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={sending}>
              {sending ? "Sending..." : "Create Invite"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {inviteUrl && (
        <div className="space-y-2">
          <p className="text-sm text-status-success font-medium">Invite created!</p>
          <p className="text-xs text-neutral-500">
            Copy and send this link to the manufacturer. It expires in 7 days.
          </p>
          <div className="flex gap-2 items-center">
            <input
              readOnly
              value={inviteUrl}
              className="flex-1 text-xs px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-sm font-mono"
              onClick={(e) => (e.target as HTMLInputElement).select()}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                navigator.clipboard.writeText(inviteUrl);
              }}
            >
              Copy
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setInviteUrl("");
              setShowForm(false);
            }}
          >
            Done
          </Button>
        </div>
      )}
    </div>
  );
}
