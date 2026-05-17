"use client";

import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Select";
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
import { formatCurrency, formatDate, daysBetween, estimatedShipDate, shipmentTimeliness, deadlineStatus } from "@/lib/utils";
import { AdminOnly } from "@/components/auth/AdminOnly";
import { searchInvoices, type SearchableInvoice } from "@/lib/invoice-search";

interface Order {
  id: string;
  orderNumber: string;
  dealName: string | null;
  isSample: boolean;
  orderType: string;
  productionStatus: string;
  invoiceStatus: string;
  designer: string | null;
  notes: string | null;
  trackingNumber: string | null;
  shippingCarrier: string | null;
  firstContactDate: string | null;
  orderPlacedDate: string | null;
  estimatedShipDate: string | null;
  deliveryDeadline: string | null;
  lastDeadlineReminderSent: string | null;
  actualShipDate: string | null;
  deliveredDate: string | null;
  invoicedDate: string | null;
  invoicePaidDate: string | null;
  specialDeadline: string | null;
  specialDeadlineNote: string | null;
  createdAt: string;
  clientActionRequired: boolean;
  clientActionType: string | null;
  clientActionSince: string | null;
  clientFollowupCount: number;
  clientNextFollowup: string | null;
  client: { id: string; name: string; accountManager: string | null };
  manufacturer: { id: string; name: string; defaultLeadTimeDays: number | null; defaultShippingDays: number | null } | null;
  originalOrder: { id: string; orderNumber: string } | null;
  lineItems: Array<{
    id: string;
    productType: string;
    style: string | null;
    size: string | null;
    trimColor: string | null;
    quantity: number;
    unitCost: number;
    unitPrice: number;
    product: { name: string } | null;
  }>;
  financials: {
    manufacturerCostTotal: number;
    manufacturerAmountPaid: number;
    invoiceTotal: number;
    manufacturerPaid: boolean;
    invoicePaid: boolean;
    invoiceNumber: string | null;
    quickbooksInvoiceId: string | null;
  } | null;
  samples: Array<{
    id: string;
    sampleType: string;
    sampleSource: string;
    direction: string;
    status: string;
    createdAt: string;
    trackingNumber: string | null;
    feedbackNotes: string | null;
    cost: number | null;
  }>;
  activityLogs: Array<{
    id: string;
    eventType: string;
    user: string;
    action: string;
    metadata: unknown;
    createdAt: string;
  }>;
}

const productionOptions = [
  { value: "DESIGN_IN_PROGRESS", label: "Design In Progress" },
  { value: "DESIGN_APPROVED", label: "Waiting for Approval" },
  { value: "SAMPLING", label: "Sampling" },
  { value: "IN_PRODUCTION", label: "In Production" },
  { value: "MANUFACTURER_PAID", label: "Manufacturer Paid" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "ON_HOLD", label: "On Hold" },
  { value: "CANCELLED", label: "Cancelled" },
];

const invoiceOptions = [
  { value: "NOT_INVOICED", label: "Not Invoiced" },
  { value: "INVOICE_DRAFTED", label: "Invoice Drafted" },
  { value: "INVOICE_SENT", label: "Invoice Sent" },
  { value: "INVOICE_OVERDUE", label: "Overdue" },
  { value: "INVOICE_PAID", label: "Paid" },
  { value: "INVOICE_CANCELLED", label: "Cancelled" },
];

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";

const sampleStatusColors: Record<string, BadgeVariant> = {
  REQUESTED: "default",
  IN_PRODUCTION: "blue",
  SHIPPED: "navy",
  DELIVERED: "lavender",
  APPROVED: "success",
  REJECTED: "error",
};

export default function OrderDetailPage() {
  const params = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [noteText, setNoteText] = useState("");

  useEffect(() => {
    fetchOrder();
  }, [params.id]);

  async function fetchOrder() {
    const res = await fetch(`/api/orders/${params.id}`);
    setOrder(await res.json());
  }

  async function updateStatus(field: string, value: string) {
    await fetch(`/api/orders/${params.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value, _user: "demo-admin" }),
    });
    fetchOrder();
  }

  async function addNote() {
    if (!noteText.trim()) return;
    await fetch(`/api/orders/${params.id}/activity`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user: "demo-admin", action: noteText }),
    });
    setNoteText("");
    fetchOrder();
  }

  async function deleteOrder() {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${order?.orderNumber}? This cannot be undone.`
    );
    if (!confirmed) return;
    const res = await fetch(`/api/orders/${params.id}`, { method: "DELETE" });
    if (res.ok) {
      window.location.href = "/orders";
    }
  }

  if (!order) return <p className="text-neutral-400">Loading...</p>;

  const margin =
    order.financials && order.financials.invoiceTotal > 0
      ? ((order.financials.invoiceTotal - order.financials.manufacturerCostTotal) / order.financials.invoiceTotal) * 100
      : 0;

  const totalUnits = order.lineItems.reduce((sum, li) => sum + li.quantity, 0);
  const impliedUnitCost =
    order.financials && totalUnits > 0
      ? order.financials.manufacturerCostTotal / totalUnits
      : null;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-3xl">{order.orderNumber}</h1>
            {order.orderType === "REORDER" && <Badge variant="blue">Reorder</Badge>}
            <button
              type="button"
              onClick={async () => {
                await fetch(`/api/orders/${order.id}`, {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ isSample: !order.isSample }),
                });
                fetchOrder();
              }}
              className={`inline-flex items-center px-3 py-1 text-xs font-semibold rounded-sm transition-colors ${
                order.isSample
                  ? "bg-lavender-50 text-navy border border-navy/30 hover:bg-lavender-100"
                  : "bg-periwinkle-50 text-blue border border-blue/40 hover:bg-periwinkle-100"
              }`}
              title={
                order.isSample
                  ? "This deal is a sample — click to mark as a full deal"
                  : "Click to mark this deal as a sample"
              }
            >
              {order.isSample ? "✓ Sample" : "+ Mark as sample"}
            </button>
          </div>
          <EditableDealName orderId={order.id} value={order.dealName} onSave={fetchOrder} />
          <p className="text-neutral-500">
            <a href={`/clients/${order.client.id}`} className="hover:text-navy">{order.client.name}</a>
            {order.designer && <> &middot; Designer: {order.designer}</>}
            {order.client.accountManager && <> &middot; AM: {order.client.accountManager}</>}
          </p>
          {order.originalOrder && (
            <p className="text-xs text-neutral-400 mt-1">
              Reorder of <a href={`/orders/${order.originalOrder.id}`}>{order.originalOrder.orderNumber}</a>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const res = await fetch(`/api/orders/${order.id}/reorder`, { method: "POST" });
              if (res.ok) {
                const newOrder = await res.json();
                window.location.href = `/orders/${newOrder.id}`;
              }
            }}
          >
            Reorder
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={deleteOrder}
            className="text-status-error hover:bg-red-50"
          >
            Delete
          </Button>
        </div>
      </div>

      {/* Key dates banner — prominent, top-of-page */}
      <KeyDatesBanner
        orderPlacedDate={order.orderPlacedDate}
        deliveryDeadline={order.deliveryDeadline}
      />

      {/* Dual status bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 mb-8">
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-3">Production Status</p>
          <Select
            options={productionOptions}
            value={order.productionStatus}
            onChange={(e) => updateStatus("productionStatus", e.target.value)}
          />
        </div>
        <div className="bg-white border border-neutral-200 rounded-sm p-5">
          <p className="text-xs uppercase tracking-widest text-neutral-400 mb-3">Invoice Status</p>
          <p className="text-sm mt-1">
            <InvoiceStatusBadge status={order.invoiceStatus} />
            <span className="text-xs text-neutral-400 ml-2">Synced from QuickBooks</span>
          </p>
        </div>
      </div>

      {/* Client Action */}
      <ClientActionPanel order={order} onRefresh={fetchOrder} />

      {/* Financials */}
      {order.financials && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-6 mb-8">
          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Mfr Cost</p>
            <MfrCostInput
              orderId={order.id}
              initialValue={order.financials.manufacturerCostTotal}
              onSave={fetchOrder}
            />
            {impliedUnitCost !== null && (
              <p className="text-xs text-neutral-400 mt-1">
                {formatCurrency(impliedUnitCost)}/unit ({totalUnits} units)
              </p>
            )}
          </div>
          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Mfr Paid</p>
            <MfrAmountPaidInput
              orderId={order.id}
              initialValue={order.financials.manufacturerAmountPaid}
              costTotal={order.financials.manufacturerCostTotal}
              onSave={fetchOrder}
            />
          </div>
          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Client Total</p>
            <p className="text-xl font-serif">{formatCurrency(order.financials.invoiceTotal)}</p>
          </div>
          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Margin</p>
            <p className="text-xl font-serif text-status-success">{margin.toFixed(0)}%</p>
          </div>
          <div className="bg-white border border-neutral-200 rounded-sm p-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">Shipping</p>
            <p className="text-sm">
              {order.trackingNumber ? (
                <>{order.shippingCarrier}: {order.trackingNumber}</>
              ) : (
                <span className="text-neutral-400">No tracking yet</span>
              )}
            </p>
          </div>
        </div>
      )}

      {/* Timeline & Key Dates */}
      <OrderTimeline order={order} onRefresh={fetchOrder} />

      {/* Invoice Link */}
      <InvoiceLinkPanel order={order} onRefresh={fetchOrder} />

      {/* Line items */}
      <div className="bg-white border border-neutral-200 rounded-sm mb-8">
        <div className="px-5 py-4 border-b border-neutral-100">
          <h2 className="text-lg">Line Items</h2>
        </div>
        <Table>
          <TableHeader>
            <TableHead>Product</TableHead>
            <TableHead>Style</TableHead>
            <TableHead>Size</TableHead>
            <TableHead>Trim</TableHead>
            <TableHead className="text-right">Qty</TableHead>
            <TableHead className="text-right">Cost</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead className="text-right">Line Total</TableHead>
          </TableHeader>
          <TableBody>
            {order.lineItems.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">{item.product?.name || item.productType.toLowerCase()}</TableCell>
                <TableCell className="text-neutral-500">{item.style || "—"}</TableCell>
                <TableCell>{item.size || "—"}</TableCell>
                <TableCell className="text-neutral-500">
                      <EditableTrimColor orderId={order.id} lineItemId={item.id} value={item.trimColor} onSave={fetchOrder} />
                    </TableCell>
                <TableCell className="text-right">{item.quantity}</TableCell>
                <TableCell className="text-right font-mono text-neutral-500">{formatCurrency(item.unitCost)}</TableCell>
                <TableCell className="text-right font-mono">{formatCurrency(item.unitPrice)}</TableCell>
                <TableCell className="text-right font-mono font-medium">{formatCurrency(item.unitPrice * item.quantity)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Samples */}
      {order.samples.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-sm mb-8">
          <div className="px-5 py-4 border-b border-neutral-100">
            <h2 className="text-lg">Samples</h2>
          </div>
          <div className="p-5 space-y-3">
            {order.samples.map((sample) => (
              <div key={sample.id} className="flex items-center justify-between border border-neutral-100 rounded-sm p-3">
                <div className="flex items-center gap-3">
                  <Badge variant={sampleStatusColors[sample.status] || "default"}>{sample.status.toLowerCase()}</Badge>
                  <span className="text-sm">
                    {sample.sampleType.toLowerCase()} &middot; {sample.sampleSource.toLowerCase()} &middot; {sample.direction === "TO_CLIENT" ? "→ Client" : "← Manufacturer"}
                  </span>
                </div>
                <span className="text-xs text-neutral-400">{formatDate(sample.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Activity log */}
      <div className="bg-white border border-neutral-200 rounded-sm">
        <div className="px-5 py-4 border-b border-neutral-100">
          <h2 className="text-lg">Activity</h2>
        </div>
        <div className="p-5">
          {/* Add note */}
          <div className="flex gap-3 mb-6">
            <input
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addNote()}
              placeholder="Add a note..."
              className="flex-1 px-3 py-2 text-sm border border-neutral-300 rounded-sm focus:border-navy focus:outline-none focus:ring-1 focus:ring-lavender/30"
            />
            <Button size="sm" onClick={addNote}>Add</Button>
          </div>

          {/* Log entries */}
          <div className="space-y-3">
            {order.activityLogs.length === 0 ? (
              <p className="text-sm text-neutral-400">No activity yet.</p>
            ) : (
              order.activityLogs.map((log) => {
                const isMfg = !!(log.metadata && typeof log.metadata === "object" && (log.metadata as Record<string, unknown>).source === "manufacturer_portal");
                return (
                  <div key={log.id} className={`flex items-start gap-3 text-sm ${isMfg ? "border-l-2 border-status-error pl-3" : ""}`}>
                    <span className="text-neutral-400 text-xs whitespace-nowrap mt-0.5">
                      {formatDate(log.createdAt)}
                    </span>
                    {isMfg && <Badge variant="error">Mfg</Badge>}
                    <span className="text-neutral-600">{log.action}</span>
                    <span className="text-neutral-400 text-xs ml-auto">{log.user}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderTimeline({ order, onRefresh }: { order: Order; onRefresh: () => void }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const autoEstimatedShip = estimatedShipDate(order.orderPlacedDate, order.manufacturer?.defaultLeadTimeDays);
  const effectiveEstimatedShip = order.estimatedShipDate || autoEstimatedShip;

  const daysToShip = daysBetween(order.orderPlacedDate, order.actualShipDate);
  const daysToDeliver = daysBetween(order.actualShipDate, order.deliveredDate);
  const timeliness = shipmentTimeliness(effectiveEstimatedShip, order.actualShipDate);
  const deadline = deadlineStatus(order.specialDeadline);

  async function saveDate(field: string, value: string) {
    setSaving(true);
    await fetch(`/api/orders/${order.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value || null }),
    });
    setSaving(false);
    onRefresh();
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const form = new FormData(e.currentTarget);
    // Only send the 3 fields actually in the form. The PATCH endpoint
    // treats undefined as "don't change" (vs null = "clear it"), so
    // omitting the other date fields preserves their existing values.
    await fetch(`/api/orders/${order.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderPlacedDate: form.get("orderPlacedDate") || null,
        deliveryDeadline: form.get("deliveryDeadline") || null,
        specialDeadlineNote: form.get("specialDeadlineNote") || null,
      }),
    });
    setSaving(false);
    setEditing(false);
    onRefresh();
  }

  const fmtD = (d: string | null) => d ? d.split("T")[0] : "";

  return (
    <div className="bg-white border border-neutral-200 rounded-sm p-5 mb-8">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-sans font-medium uppercase tracking-widest text-neutral-400">Timeline & Key Dates</h3>
        <Button size="sm" variant="ghost" onClick={() => setEditing(!editing)}>
          {editing ? "Cancel" : "Edit Dates"}
        </Button>
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div><label className="text-xs text-neutral-400">Order Placed</label><input type="date" name="orderPlacedDate" defaultValue={fmtD(order.orderPlacedDate)} className="w-full mt-1 px-2 py-1.5 text-sm border border-neutral-300 rounded-sm" /></div>
          <div><label className="text-xs text-neutral-400">Delivery Deadline <span className="text-neutral-300">(drop-dead)</span></label><input type="date" name="deliveryDeadline" defaultValue={fmtD(order.deliveryDeadline)} className="w-full mt-1 px-2 py-1.5 text-sm border border-neutral-300 rounded-sm" /></div>
          <div><label className="text-xs text-neutral-400">Deadline Note</label><input type="text" name="specialDeadlineNote" defaultValue={order.specialDeadlineNote || ""} placeholder="e.g., Holiday rush, client event date" className="w-full mt-1 px-2 py-1.5 text-sm border border-neutral-300 rounded-sm" /></div>
          <div className="col-span-3"><Button type="submit" size="sm" disabled={saving}>{saving ? "Saving..." : "Save Dates"}</Button></div>
        </form>
      ) : (
        <>
          {/* Simplified view — only the dates an admin actually works with. */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-sm">
            <DateCell label="Order Placed" value={order.orderPlacedDate} />
            {order.deliveryDeadline ? (
              <DeliveryDeadlineCell
                deadline={order.deliveryDeadline}
                lastReminder={order.lastDeadlineReminderSent}
                orderId={order.id}
                onRefresh={onRefresh}
              />
            ) : (
              <div>
                <p className="text-xs text-neutral-400">Delivery Deadline</p>
                <p className="text-sm text-neutral-400 italic mt-1">
                  Auto-fills when order moves to In Production
                </p>
              </div>
            )}
            <div>
              <p className="text-xs text-neutral-400">Deadline Note</p>
              <p className="text-sm text-navy mt-1">
                {order.specialDeadlineNote || <span className="text-neutral-400">—</span>}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function DateCell({ label, value, auto }: { label: string; value: string | null; auto?: boolean }) {
  return (
    <div>
      <p className="text-xs text-neutral-400">{label}{auto ? " (auto)" : ""}</p>
      <p className="text-sm text-navy">{formatDate(value)}</p>
    </div>
  );
}

const actionTypeOptions = [
  { value: "DESIGN_FEEDBACK", label: "Design Feedback" },
  { value: "DESIGN_APPROVAL", label: "Design Approval" },
  { value: "SAMPLE_FEEDBACK", label: "Sample Feedback" },
  { value: "SIZE_CONFIRMATION", label: "Size Confirmation" },
  { value: "PO_SIGNOFF", label: "PO Sign-off" },
  { value: "PAYMENT", label: "Payment" },
  { value: "SHIPPING_INFO", label: "Shipping Info" },
  { value: "OTHER", label: "Other" },
];

function ClientActionPanel({ order, onRefresh }: { order: Order; onRefresh: () => void }) {
  const [actionType, setActionType] = useState("DESIGN_FEEDBACK");
  const [loading, setLoading] = useState(false);

  async function markWaiting() {
    setLoading(true);
    await fetch(`/api/orders/${order.id}/waiting-on-client`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actionType, _user: "demo-admin" }),
    });
    setLoading(false);
    onRefresh();
  }

  async function logFollowup() {
    setLoading(true);
    await fetch(`/api/orders/${order.id}/log-followup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: "email", _user: "demo-admin" }),
    });
    setLoading(false);
    onRefresh();
  }

  async function clientResponded() {
    setLoading(true);
    await fetch(`/api/orders/${order.id}/client-responded`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _user: "demo-admin" }),
    });
    setLoading(false);
    onRefresh();
  }

  if (order.clientActionRequired) {
    const daysSince = order.clientActionSince
      ? Math.floor((Date.now() - new Date(order.clientActionSince).getTime()) / (1000 * 60 * 60 * 24))
      : 0;
    const isOverdue = order.clientNextFollowup ? new Date(order.clientNextFollowup) < new Date() : false;

    return (
      <div className={`border rounded-sm p-5 mb-8 ${isOverdue ? "border-status-error/30 bg-red-50/30" : "border-status-warning/30 bg-amber-50/30"}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <Badge variant={isOverdue ? "error" : "warning"}>
              Waiting on Client
            </Badge>
            <span className="text-sm text-neutral-600">
              {order.clientActionType?.replace(/_/g, " ").toLowerCase()} &middot; {daysSince} days &middot; {order.clientFollowupCount} follow-ups
            </span>
          </div>
          {order.clientNextFollowup && (
            <span className={`text-xs ${isOverdue ? "text-status-error font-medium" : "text-neutral-400"}`}>
              {isOverdue ? "Follow-up overdue" : `Next: ${formatDate(order.clientNextFollowup)}`}
            </span>
          )}
        </div>
        <div className="flex gap-3">
          <Button size="sm" variant="secondary" onClick={logFollowup} disabled={loading}>
            Log Follow-up
          </Button>
          <Button size="sm" onClick={clientResponded} disabled={loading}>
            Client Responded
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="border border-neutral-200 rounded-sm p-5 mb-8">
      <div className="flex items-center gap-3">
        <Select
          options={actionTypeOptions}
          value={actionType}
          onChange={(e) => setActionType(e.target.value)}
        />
        <Button size="sm" variant="secondary" onClick={markWaiting} disabled={loading}>
          Mark Waiting on Client
        </Button>
      </div>
    </div>
  );
}

interface SuggestedInvoice {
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
  score: number;
  reasons: string[];
  amountDiff: number;
  dateDiffDays: number | null;
}

function InvoiceLinkPanel({ order, onRefresh }: { order: Order; onRefresh: () => void }) {
  const [linking, setLinking] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestedInvoice[] | null>(null);
  const [allInvoices, setAllInvoices] = useState<SearchableInvoice[] | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<SearchableInvoice | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const hasAutoRefreshed = useRef(false);

  // Auto-refresh invoice status from QB when page loads (if invoice is linked)
  useEffect(() => {
    if (order.financials?.quickbooksInvoiceId && !hasAutoRefreshed.current) {
      hasAutoRefreshed.current = true;
      refreshInvoiceStatus();
    }
  }, [order.financials?.quickbooksInvoiceId]);

  async function refreshInvoiceStatus() {
    setRefreshing(true);
    setSyncMessage(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/refresh-invoice`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        if (data.updated) {
          setSyncMessage(data.changes.join(", "));
          onRefresh();
        }
      }
    } catch {
      // Silent fail on auto-refresh — not critical
    }
    setRefreshing(false);
  }

  const noInvoiceStatuses = ["DESIGN_IN_PROGRESS", "DESIGN_APPROVED", "SAMPLING", "ON_HOLD", "CANCELLED"];
  const canLink = !noInvoiceStatuses.includes(order.productionStatus);

  const hasInvoice = !!order.financials?.quickbooksInvoiceId;

  async function loadInvoices() {
    if (allInvoices) return; // already loaded
    setLoading(true);
    setError("");
    const res = await fetch(`/api/orders/${order.id}/suggested-invoices`);
    if (res.ok) {
      const data = await res.json();
      setSuggestions(data.suggestedInvoices || []);
      setAllInvoices(data.allInvoices || []);
    } else {
      setError("Failed to load invoices from QuickBooks");
    }
    setLoading(false);
  }

  async function linkInvoice(qbId: string) {
    setLinking(true);
    setError("");
    const res = await fetch(`/api/orders/${order.id}/link-invoice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quickbooksInvoiceId: qbId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to link");
    } else {
      setSearchQuery("");
      setSelectedInvoice(null);
      setShowDropdown(false);
      onRefresh();
    }
    setLinking(false);
  }

  async function unlinkInvoice() {
    if (!confirm("Unlink this QB invoice from this order?")) return;
    setLinking(true);
    await fetch(`/api/orders/${order.id}/link-invoice`, { method: "DELETE" });
    onRefresh();
    setLinking(false);
  }

  const searchResults = allInvoices ? searchInvoices(allInvoices, searchQuery) : [];

  const invoiceNumber = order.financials?.invoiceNumber;
  const invoiceTotal = order.financials?.invoiceTotal;
  const isPaid = order.invoiceStatus === "INVOICE_PAID";

  return (
    <div className={`border rounded-sm p-5 mb-8 ${hasInvoice ? "border-periwinkle/40 bg-periwinkle-50/20" : "border-neutral-200 bg-white"}`}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs uppercase tracking-widest text-neutral-400">QuickBooks Invoice</p>
        {hasInvoice && (
          <Badge variant={isPaid ? "success" : "blue"}>{isPaid ? "Paid" : "Sent"}</Badge>
        )}
      </div>

      {hasInvoice ? (
        <div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-3">
            <div>
              <p className="text-xs text-neutral-400">Invoice #</p>
              <p className="text-sm font-mono font-medium">{invoiceNumber || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-400">Amount</p>
              <p className="text-sm font-medium">{invoiceTotal ? formatCurrency(invoiceTotal) : "—"}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-400">QB Invoice ID</p>
              <p className="text-sm font-mono text-neutral-500">{order.financials?.quickbooksInvoiceId}</p>
            </div>
          </div>
          {syncMessage && (
            <p className="text-xs text-status-success mb-2">Synced: {syncMessage}</p>
          )}
          <div className="flex gap-3">
            <a
              href={`https://app.qbo.intuit.com/app/invoice?txnId=${order.financials?.quickbooksInvoiceId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="no-underline"
            >
              <Button size="sm" variant="secondary" type="button">View in QuickBooks</Button>
            </a>
            <Button size="sm" variant="ghost" onClick={() => refreshInvoiceStatus()} disabled={refreshing}>
              {refreshing ? "Syncing..." : "Refresh from QB"}
            </Button>
            <Button size="sm" variant="ghost" onClick={unlinkInvoice} disabled={linking}>
              Unlink Invoice
            </Button>
          </div>
        </div>
      ) : !canLink ? (
        <p className="text-sm text-neutral-400">
          Cannot link an invoice while order is in &ldquo;{order.productionStatus.replace(/_/g, " ").toLowerCase()}&rdquo;.
          Order must be in production or later.
        </p>
      ) : (
        <div>
          <p className="text-sm text-neutral-500 mb-3">No QuickBooks invoice linked to this order.</p>

          {/* Search input */}
          <div className="relative">
            <input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSelectedInvoice(null);
                setShowDropdown(true);
              }}
              onFocus={() => {
                loadInvoices();
                setShowDropdown(true);
              }}
              placeholder={loading ? "Loading invoices from QuickBooks..." : "Search by customer name, email, or invoice #..."}
              disabled={loading && !allInvoices}
              className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-sm focus:border-blue focus:outline-none focus:ring-2 focus:ring-periwinkle/40"
            />

            {/* Dropdown results */}
            {showDropdown && allInvoices && (
              <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-neutral-200 rounded-sm shadow-lg max-h-[400px] overflow-y-auto">
                {/* Auto-suggestions (when no search query) */}
                {!searchQuery.trim() && suggestions && suggestions.length > 0 && (
                  <div>
                    <div className="px-3 py-2 bg-lavender-50/50 border-b border-neutral-100">
                      <p className="text-xs font-medium text-navy">Suggested matches</p>
                    </div>
                    {suggestions.map((inv) => (
                      <InvoiceDropdownItem
                        key={inv.qbInvoiceId}
                        invoice={inv}
                        reasons={inv.reasons}
                        onSelect={() => setSelectedInvoice(inv)}
                        selected={selectedInvoice?.qbInvoiceId === inv.qbInvoiceId}
                      />
                    ))}
                  </div>
                )}

                {/* Search results */}
                {searchQuery.trim() && (
                  <div>
                    {searchResults.length === 0 ? (
                      <div className="px-3 py-4 text-center">
                        <p className="text-sm text-neutral-400">No invoices match &ldquo;{searchQuery}&rdquo;</p>
                      </div>
                    ) : (
                      <>
                        <div className="px-3 py-2 bg-neutral-50 border-b border-neutral-100">
                          <p className="text-xs text-neutral-400">{searchResults.length} result{searchResults.length !== 1 ? "s" : ""}</p>
                        </div>
                        {searchResults.slice(0, 20).map((inv) => (
                          <InvoiceDropdownItem
                            key={inv.qbInvoiceId}
                            invoice={inv}
                            onSelect={() => setSelectedInvoice(inv)}
                            selected={selectedInvoice?.qbInvoiceId === inv.qbInvoiceId}
                          />
                        ))}
                        {searchResults.length > 20 && (
                          <div className="px-3 py-2 text-center border-t border-neutral-100">
                            <p className="text-xs text-neutral-400">Showing 20 of {searchResults.length} — refine your search</p>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* Prompt to type when empty and no suggestions */}
                {!searchQuery.trim() && (!suggestions || suggestions.length === 0) && (
                  <div className="px-3 py-4 text-center">
                    <p className="text-sm text-neutral-400">Type to search by customer name, email, or invoice #</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Click outside to close dropdown */}
          {showDropdown && (
            <div className="fixed inset-0 z-40" onClick={() => setShowDropdown(false)} />
          )}

          {error && <p className="text-xs text-status-error mt-2">{error}</p>}

          {/* Selected invoice detail + link button */}
          {selectedInvoice && (
            <div className="mt-4 border border-periwinkle/40 rounded-sm p-4 bg-periwinkle-50/10">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">Invoice #{selectedInvoice.docNumber || "—"}</span>
                  <Badge variant={selectedInvoice.isPaid ? "success" : "blue"}>
                    {selectedInvoice.isPaid ? "Paid" : `${formatCurrency(selectedInvoice.balance)} due`}
                  </Badge>
                </div>
                <div className="flex gap-2">
                  <a
                    href={`https://app.qbo.intuit.com/app/invoice?txnId=${selectedInvoice.qbInvoiceId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="no-underline"
                  >
                    <Button size="sm" variant="ghost" type="button">View in QB</Button>
                  </a>
                  <Button size="sm" onClick={() => linkInvoice(selectedInvoice.qbInvoiceId)} disabled={linking}>
                    {linking ? "Linking..." : "Link This Invoice"}
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-sm">
                <Row label="Customer" value={selectedInvoice.customerName} />
                <Row label="Amount" value={formatCurrency(selectedInvoice.amount)} bold />
                <Row label="Email" value={selectedInvoice.customerEmail} />
                <Row label="Balance" value={formatCurrency(selectedInvoice.balance)} />
                <Row label="Invoice Date" value={selectedInvoice.txnDate ? new Date(selectedInvoice.txnDate).toLocaleDateString() : null} />
                <Row label="Due Date" value={selectedInvoice.dueDate ? new Date(selectedInvoice.dueDate).toLocaleDateString() : null} />
                {selectedInvoice.shipAddr && (
                  <Row label="Ship To" value={`${selectedInvoice.shipAddr.line1}, ${selectedInvoice.shipAddr.city} ${selectedInvoice.shipAddr.state} ${selectedInvoice.shipAddr.zip}`} />
                )}
              </div>
              {selectedInvoice.qbLineItems.length > 0 && (
                <div className="mt-3 pt-3 border-t border-neutral-100">
                  <p className="text-xs text-neutral-400 mb-1">Line Items:</p>
                  {selectedInvoice.qbLineItems.map((li, i) => (
                    <div key={i} className="text-xs text-neutral-600 flex justify-between">
                      <span>{li.description || li.itemName}</span>
                      <span className="font-mono">{li.quantity > 0 ? `${li.quantity} x $${li.unitPrice}` : ""} = ${li.amount}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function InvoiceDropdownItem({
  invoice,
  reasons,
  onSelect,
  selected,
}: {
  invoice: SearchableInvoice;
  reasons?: string[];
  onSelect: () => void;
  selected: boolean;
}) {
  const domain = (invoice.customerEmail || "").split("@")[1] || "";
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      className={`w-full text-left px-3 py-2.5 border-b border-neutral-100 last:border-b-0 hover:bg-lavender-50/30 transition-colors ${
        selected ? "bg-lavender-50/50" : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-neutral-800 truncate">{invoice.customerName || "Unknown"}</span>
            {invoice.docNumber && (
              <span className="text-xs font-mono text-neutral-400">#{invoice.docNumber}</span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            {invoice.customerEmail && (
              <span className="text-xs text-neutral-400 truncate">{invoice.customerEmail}</span>
            )}
            {!invoice.customerEmail && domain && (
              <span className="text-xs text-neutral-400">{domain}</span>
            )}
          </div>
          {reasons && reasons.length > 0 && (
            <div className="flex gap-1 mt-1">
              {reasons.map((r, i) => (
                <span key={i} className="text-[10px] bg-periwinkle-50 text-navy px-1.5 py-0.5 rounded">{r}</span>
              ))}
            </div>
          )}
        </div>
        <div className="text-right ml-3 flex-shrink-0">
          <p className="text-sm font-mono font-medium">{formatCurrency(invoice.amount)}</p>
          <Badge variant={invoice.isPaid ? "success" : "blue"}>
            {invoice.isPaid ? "Paid" : "Unpaid"}
          </Badge>
        </div>
      </div>
    </button>
  );
}

function EditableDealName({ orderId, value, onSave }: { orderId: string; value: string | null; onSave: () => void }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(value || "");

  async function save() {
    await fetch(`/api/orders/${orderId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dealName: val || null }),
    });
    setEditing(false);
    onSave();
  }

  if (editing) {
    return (
      <input
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && save()}
        autoFocus
        className="w-64 px-2 py-1 text-sm border border-blue rounded-sm focus:outline-none mb-1"
        placeholder="e.g., Spring Sweaters Sample"
      />
    );
  }

  return (
    <p
      onClick={() => setEditing(true)}
      className="text-sm text-neutral-400 cursor-pointer hover:text-navy hover:underline mb-1"
    >
      {value || "+ Add deal name"}
    </p>
  );
}

function EditableTrimColor({ orderId, lineItemId, value, onSave }: { orderId: string; lineItemId: string; value: string | null; onSave: () => void }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(value || "");

  async function save() {
    await fetch(`/api/orders/${orderId}/line-items/${lineItemId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trimColor: val || null }),
    });
    setEditing(false);
    onSave();
  }

  if (editing) {
    return (
      <input
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && save()}
        autoFocus
        className="w-24 px-1 py-0.5 text-xs border border-blue rounded-sm focus:outline-none"
        placeholder="e.g., Navy"
      />
    );
  }

  return (
    <span onClick={(e) => { e.stopPropagation(); setEditing(true); }} className="cursor-pointer hover:text-navy hover:underline">
      {value || "—"}
    </span>
  );
}

function KeyDatesBanner({
  orderPlacedDate,
  deliveryDeadline,
}: {
  orderPlacedDate: string | null;
  deliveryDeadline: string | null;
}) {
  // Target delivery urgency color
  let targetColor = "text-navy";
  let urgencyLabel = "";
  if (deliveryDeadline) {
    const days = Math.floor(
      (new Date(deliveryDeadline).getTime() - new Date().getTime()) /
        (24 * 60 * 60 * 1000),
    );
    if (days < 0) {
      targetColor = "text-status-error";
      urgencyLabel = `${Math.abs(days)} days overdue`;
    } else if (days <= 7) {
      targetColor = "text-status-error";
      urgencyLabel = `${days} day${days === 1 ? "" : "s"} away`;
    } else if (days <= 21) {
      targetColor = "text-status-warning";
      urgencyLabel = `${days} days away`;
    } else {
      urgencyLabel = `${days} days away`;
    }
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
      <div className="bg-white border border-neutral-200 rounded-sm p-4 sm:p-5">
        <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">
          Order Placed
        </p>
        <p className="text-xl sm:text-2xl font-serif text-navy">
          {orderPlacedDate ? formatDate(orderPlacedDate) : "—"}
        </p>
      </div>
      <div
        className={`bg-white border rounded-sm p-4 sm:p-5 ${
          deliveryDeadline &&
          (() => {
            const d = Math.floor(
              (new Date(deliveryDeadline).getTime() - new Date().getTime()) /
                (24 * 60 * 60 * 1000),
            );
            return d <= 21;
          })()
            ? "border-status-error/40 bg-red-50/30"
            : "border-periwinkle/30"
        }`}
      >
        <p className="text-xs uppercase tracking-widest text-blue/70 mb-2">
          Target Delivery
        </p>
        {deliveryDeadline ? (
          <>
            <p className={`text-xl sm:text-2xl font-serif font-bold ${targetColor}`}>
              {formatDate(deliveryDeadline)}
            </p>
            <p className={`text-xs mt-1 ${targetColor}`}>{urgencyLabel}</p>
          </>
        ) : (
          <p className="text-sm text-neutral-400 italic">
            Not set yet — auto-fills when the order moves to In Production
          </p>
        )}
      </div>
    </div>
  );
}

function DeliveryDeadlineCell({
  deadline,
  lastReminder,
  orderId,
  onRefresh,
}: {
  deadline: string;
  lastReminder: string | null;
  orderId: string;
  onRefresh: () => void;
}) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const days = Math.floor(
    (new Date(deadline).getTime() - new Date().getTime()) /
      (24 * 60 * 60 * 1000),
  );
  const color =
    days < 0
      ? "text-status-error"
      : days <= 7
        ? "text-status-error"
        : days <= 21
          ? "text-status-warning"
          : "text-navy";

  async function sendReminder() {
    setSending(true);
    setError(null);
    const r = await fetch(`/api/orders/${orderId}/send-deadline-reminder`, {
      method: "POST",
    });
    setSending(false);
    if (r.ok) {
      onRefresh();
    } else {
      const data = await r.json().catch(() => ({}));
      setError(data.error || "Failed to send");
    }
  }

  return (
    <div>
      <p className="text-xs text-neutral-400">Delivery Deadline</p>
      <p className={`font-medium ${color}`}>{formatDate(deadline)}</p>
      <p className="text-xs text-neutral-400">
        {days < 0 ? `${Math.abs(days)}d overdue` : `${days}d away`}
      </p>
      <p className="text-[10px] text-neutral-400 mt-0.5">
        Last reminder:{" "}
        {lastReminder ? formatDate(lastReminder) : "never"}
      </p>
      <AdminOnly>
        <button
          type="button"
          onClick={sendReminder}
          disabled={sending}
          className="text-[11px] text-blue hover:underline mt-1 disabled:opacity-50"
        >
          {sending ? "Sending..." : "Send reminder now"}
        </button>
      </AdminOnly>
      {error && <p className="text-[10px] text-status-error mt-1">{error}</p>}
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string | null | undefined; bold?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-neutral-400 text-xs">{label}</span>
      <span className={`text-xs ${bold ? "font-medium text-navy" : "text-neutral-700"}`}>{value || "—"}</span>
    </div>
  );
}

function MfrAmountPaidInput({ orderId, initialValue, costTotal, onSave }: { orderId: string; initialValue: number; costTotal: number; onSave: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(initialValue || ""));
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    await fetch(`/api/orders/${orderId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manufacturerAmountPaid: Number(value) || 0 }),
    });
    setSaving(false);
    setEditing(false);
    onSave();
  }

  const amountPaid = initialValue || 0;
  const owed = costTotal - amountPaid;
  const isPaidInFull = amountPaid >= costTotal && costTotal > 0;

  if (!editing) {
    return (
      <div>
        <button onClick={() => setEditing(true)} className="text-xl font-serif hover:text-blue transition-colors cursor-pointer">
          {formatCurrency(amountPaid)}
        </button>
        {costTotal > 0 && (
          <p className={`text-xs mt-1 ${isPaidInFull ? "text-status-success" : "text-status-warning"}`}>
            {isPaidInFull ? "Paid in full" : `${formatCurrency(owed)} owed`}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-lg">$</span>
      <input
        autoFocus
        type="number"
        step="0.01"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
        className="w-28 px-2 py-1 text-lg font-serif border border-blue rounded-sm focus:outline-none"
      />
      <Button size="sm" onClick={save} disabled={saving}>
        {saving ? "..." : "Save"}
      </Button>
      <button onClick={() => setEditing(false)} className="text-xs text-neutral-400 hover:text-neutral-600">Cancel</button>
    </div>
  );
}

function MfrCostInput({ orderId, initialValue, onSave }: { orderId: string; initialValue: number; onSave: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(initialValue || ""));
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    await fetch(`/api/orders/${orderId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manufacturerCostTotal: Number(value) || 0 }),
    });
    setSaving(false);
    setEditing(false);
    onSave();
  }

  if (!editing) {
    return (
      <button onClick={() => setEditing(true)} className="text-xl font-serif hover:text-blue transition-colors cursor-pointer">
        {formatCurrency(initialValue)}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-lg">$</span>
      <input
        autoFocus
        type="number"
        step="0.01"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
        className="w-28 px-2 py-1 text-lg font-serif border border-blue rounded-sm focus:outline-none"
      />
      <Button size="sm" onClick={save} disabled={saving}>
        {saving ? "..." : "Save"}
      </Button>
      <button onClick={() => setEditing(false)} className="text-xs text-neutral-400 hover:text-neutral-600">Cancel</button>
    </div>
  );
}
