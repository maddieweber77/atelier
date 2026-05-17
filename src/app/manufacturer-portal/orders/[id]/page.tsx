"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ProductionStatusBadge } from "@/components/StatusBadge";
import { PaymentStatusBadge } from "@/components/manufacturer-portal/PaymentStatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/Table";
import { formatCurrency, formatDate } from "@/lib/utils";

interface OrderFinancials {
  manufacturerCostTotal: number;
  manufacturerPaid: boolean;
  manufacturerPaidDate: string | null;
  manufacturerPaymentRef: string | null;
  manufacturerAmountPaid: number;
}

interface LineItem {
  id: string;
  productType: string;
  style: string | null;
  size: string | null;
  trimColor: string | null;
  quantity: number;
  unitCost: number;
  notes: string | null;
}

interface ActivityNote {
  id: string;
  user: string;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

interface MfgOrderDetail {
  id: string;
  orderNumber: string;
  dealName: string | null;
  productionStatus: string;
  inProductionDate: string | null;
  estimatedShipDate: string | null;
  actualShipDate: string | null;
  trackingNumber: string | null;
  shippingCarrier: string | null;
  manufacturerOrderRef: string | null;
  createdAt: string;
  client: { name: string };
  lineItems: LineItem[];
  financials: OrderFinancials | null;
  activityLogs: ActivityNote[];
}

export default function ManufacturerOrderDetailPage() {
  const params = useParams();
  const orderId = params.id as string;

  const [order, setOrder] = useState<MfgOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);

  // Editable fields
  const [editingShipDate, setEditingShipDate] = useState(false);
  const [newShipDate, setNewShipDate] = useState("");
  const [mfgRef, setMfgRef] = useState("");
  const [noteText, setNoteText] = useState("");

  // Ship modal state
  const [showShipModal, setShowShipModal] = useState(false);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [shippingCarrier, setShippingCarrier] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchOrder();
  }, [orderId]);

  async function fetchOrder() {
    setLoading(true);
    try {
      const res = await fetch(`/api/manufacturer-portal/orders/${orderId}`);
      if (res.ok) {
        const data = await res.json();
        setOrder(data);
        setMfgRef(data.manufacturerOrderRef || "");
        setNewShipDate(data.estimatedShipDate?.split("T")[0] || "");
      }
    } catch {
      // Will show loading/error state
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdateField(body: Record<string, unknown>) {
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/manufacturer-portal/orders/${orderId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        await fetchOrder();
        setEditingShipDate(false);
        setShowShipModal(false);
        setTrackingNumber("");
        setShippingCarrier("");
      } else {
        const data = await res.json();
        setError(data.error || "Update failed");
      }
    } catch {
      setError("Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddNote() {
    if (!noteText.trim()) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(
        `/api/manufacturer-portal/orders/${orderId}/notes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: noteText }),
        }
      );
      if (res.ok) {
        setNoteText("");
        await fetchOrder();
      } else {
        const data = await res.json();
        setError(data.error || "Failed to add note");
      }
    } catch {
      setError("Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-neutral-400">Loading order...</p>;
  }

  if (!order) {
    return <p className="text-sm text-status-error">Order not found.</p>;
  }

  const totalQty = order.lineItems.reduce((s, li) => s + li.quantity, 0);

  return (
    <div>
      {/* Back link */}
      <a
        href="/manufacturer-portal"
        className="text-sm text-blue hover:underline mb-4 inline-block"
      >
        &larr; Back to orders
      </a>

      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-serif text-navy">
            {order.orderNumber}
          </h1>
          {order.dealName && (
            <p className="text-sm text-neutral-500 mt-1">{order.dealName}</p>
          )}
          <p className="text-sm text-neutral-400 mt-0.5">
            Client: {order.client.name}
          </p>
        </div>
        <ProductionStatusBadge status={order.productionStatus} />
      </div>

      {error && (
        <p className="text-sm text-status-error mb-4">{error}</p>
      )}

      {/* Dates & Status */}
      <div className="grid grid-cols-2 gap-6 mb-8">
        <div className="border border-neutral-200 rounded-sm p-4">
          <h2 className="text-xs uppercase tracking-widest text-neutral-400 mb-3">
            Dates & Tracking
          </h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-neutral-500">In Production</span>
              <span className="text-navy">{formatDate(order.inProductionDate)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-neutral-500">Est. Ship Date</span>
              {editingShipDate ? (
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={newShipDate}
                    onChange={(e) => setNewShipDate(e.target.value)}
                    className="text-sm border border-neutral-300 rounded-sm px-2 py-1"
                  />
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={() =>
                      handleUpdateField({ estimatedShipDate: newShipDate })
                    }
                  >
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditingShipDate(false)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-navy">
                    {formatDate(order.estimatedShipDate)}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditingShipDate(true)}
                  >
                    Edit
                  </Button>
                </div>
              )}
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Actual Ship Date</span>
              <span className="text-navy">
                {formatDate(order.actualShipDate)}
              </span>
            </div>
            {order.trackingNumber && (
              <div className="flex justify-between">
                <span className="text-neutral-500">Tracking</span>
                <span className="text-navy">
                  {order.trackingNumber}
                  {order.shippingCarrier && ` (${order.shippingCarrier})`}
                </span>
              </div>
            )}
          </div>

          {/* Mark as Shipped button */}
          {order.productionStatus === "IN_PRODUCTION" && !showShipModal && (
            <Button
              className="w-full mt-4"
              onClick={() => setShowShipModal(true)}
            >
              Mark as Shipped
            </Button>
          )}

          {showShipModal && (
            <div className="mt-4 border-t border-neutral-200 pt-4 space-y-3">
              <Input
                id="tracking"
                label="Tracking Number"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="e.g. 1Z999AA10..."
                required
              />
              <Input
                id="carrier"
                label="Shipping Carrier"
                value={shippingCarrier}
                onChange={(e) => setShippingCarrier(e.target.value)}
                placeholder="e.g. UPS, FedEx"
              />
              <div className="flex gap-2">
                <Button
                  disabled={saving || !trackingNumber.trim()}
                  onClick={() =>
                    handleUpdateField({
                      productionStatus: "SHIPPED",
                      trackingNumber,
                      shippingCarrier: shippingCarrier || undefined,
                    })
                  }
                >
                  {saving ? "Updating..." : "Confirm Shipped"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => setShowShipModal(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Payment */}
        <div className="border border-neutral-200 rounded-sm p-4">
          <h2 className="text-xs uppercase tracking-widest text-neutral-400 mb-3">
            Payment
          </h2>
          {order.financials ? (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-neutral-500">Total Cost</span>
                <span className="text-navy font-medium">
                  {formatCurrency(order.financials.manufacturerCostTotal)}
                </span>
              </div>
              {totalQty > 0 && (
                <div className="flex justify-between">
                  <span className="text-neutral-500">Per Unit</span>
                  <span className="text-neutral-500">
                    {formatCurrency(order.financials.manufacturerCostTotal / totalQty)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-neutral-500">Amount Paid</span>
                <span className="text-navy">
                  {formatCurrency(order.financials.manufacturerAmountPaid)}
                </span>
              </div>
              {order.financials.manufacturerAmountPaid <
                order.financials.manufacturerCostTotal &&
                !order.financials.manufacturerPaid && (
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Amount Owed</span>
                    <span className="text-status-error font-medium">
                      {formatCurrency(
                        order.financials.manufacturerCostTotal -
                          order.financials.manufacturerAmountPaid
                      )}
                    </span>
                  </div>
                )}
              <div className="flex justify-between items-center">
                <span className="text-neutral-500">Status</span>
                <PaymentStatusBadge
                  manufacturerCostTotal={order.financials.manufacturerCostTotal}
                  manufacturerPaid={order.financials.manufacturerPaid}
                  manufacturerAmountPaid={order.financials.manufacturerAmountPaid}
                />
              </div>
              {order.financials.manufacturerPaymentRef && (
                <div className="flex justify-between">
                  <span className="text-neutral-500">Payment Ref</span>
                  <span className="text-navy">
                    {order.financials.manufacturerPaymentRef}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-neutral-400">No financial data</p>
          )}

          {/* Manufacturer Order Ref */}
          <div className="mt-4 pt-4 border-t border-neutral-200">
            <h3 className="text-xs uppercase tracking-widest text-neutral-400 mb-2">
              Your Order Reference
            </h3>
            <div className="flex gap-2">
              <Input
                id="mfg-ref"
                value={mfgRef}
                onChange={(e) => setMfgRef(e.target.value)}
                placeholder="Your internal order ID"
                className="flex-1"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={saving || mfgRef === (order.manufacturerOrderRef || "")}
                onClick={() =>
                  handleUpdateField({ manufacturerOrderRef: mfgRef })
                }
              >
                Save
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Line Items */}
      <div className="mb-8">
        <h2 className="text-xs uppercase tracking-widest text-neutral-400 mb-3">
          Line Items ({totalQty} units total)
        </h2>
        <Table>
          <TableHeader>
              <TableHead>Product</TableHead>
              <TableHead>Style</TableHead>
              <TableHead>Size</TableHead>
              <TableHead>Trim Color</TableHead>
              <TableHead>Qty</TableHead>
              <TableHead>Unit Cost</TableHead>
              <TableHead>Line Total</TableHead>
          </TableHeader>
          <TableBody>
            {order.lineItems.map((li) => (
              <TableRow key={li.id}>
                <TableCell>{li.productType}</TableCell>
                <TableCell>{li.style || "—"}</TableCell>
                <TableCell>{li.size || "—"}</TableCell>
                <TableCell>{li.trimColor || "—"}</TableCell>
                <TableCell>{li.quantity}</TableCell>
                <TableCell>{formatCurrency(li.unitCost)}</TableCell>
                <TableCell>{formatCurrency(li.unitCost * li.quantity)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Notes */}
      <div>
        <h2 className="text-xs uppercase tracking-widest text-neutral-400 mb-3">
          Notes
        </h2>

        {/* Add note form */}
        <div className="flex gap-2 mb-4">
          <Input
            id="note"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Add a note about delays, updates, etc."
            className="flex-1"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleAddNote();
              }
            }}
          />
          <Button
            variant="secondary"
            disabled={saving || !noteText.trim()}
            onClick={handleAddNote}
          >
            Add Note
          </Button>
        </div>

        {/* Notes list */}
        {order.activityLogs.length === 0 ? (
          <p className="text-sm text-neutral-400">No notes yet.</p>
        ) : (
          <div className="space-y-3">
            {order.activityLogs.map((note) => (
              <div
                key={note.id}
                className="border border-neutral-200 rounded-sm p-3"
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-medium text-navy">
                    {note.user}
                  </span>
                  {note.metadata &&
                    (note.metadata as Record<string, unknown>).source ===
                      "manufacturer_portal" && (
                      <Badge variant="blue">Mfg</Badge>
                    )}
                  <span className="text-xs text-neutral-400">
                    {formatDate(note.createdAt)}
                  </span>
                </div>
                <p className="text-sm text-neutral-600">{note.action}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
