"use client";

import { useEffect, useState } from "react";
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
import { formatCurrency, formatDate } from "@/lib/utils";

interface FollowUpOrder {
  orderId: string;
  orderNumber: string;
  dealName: string | null;
  clientId: string;
  clientName: string;
  deliveredDate: string;
  daysSinceDelivery: number;
  invoiceStatus: string;
  invoiceTotal: number;
  lastCheckinDate: string | null;
}

const minDaysOptions = [
  { value: "0", label: "All delivered" },
  { value: "30", label: "30+ days" },
  { value: "60", label: "60+ days" },
  { value: "90", label: "90+ days" },
];

const statusOptions = [
  { value: "needs_checkin", label: "Needs check-in" },
  { value: "checked_in", label: "Already checked in" },
  { value: "all", label: "All" },
];

type SortField = "clientName" | "daysSinceDelivery" | "invoiceTotal" | "deliveredDate";
type SortDir = "asc" | "desc";

export default function ReorderFollowUpsPage() {
  const [orders, setOrders] = useState<FollowUpOrder[]>([]);
  const [minDays, setMinDays] = useState("0");
  const [status, setStatus] = useState("needs_checkin");
  const [loading, setLoading] = useState(true);
  const [sortField, setSortField] = useState<SortField>("daysSinceDelivery");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  useEffect(() => {
    fetchOrders();
  }, [minDays, status]);

  async function fetchOrders() {
    setLoading(true);
    const res = await fetch(`/api/reorder-followups?minDays=${minDays}&status=${status}`);
    if (res.ok) setOrders(await res.json());
    setLoading(false);
  }

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir(field === "clientName" ? "asc" : "desc");
    }
  }

  const sortedOrders = [...orders].sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "clientName": cmp = a.clientName.localeCompare(b.clientName); break;
      case "daysSinceDelivery": cmp = a.daysSinceDelivery - b.daysSinceDelivery; break;
      case "invoiceTotal": cmp = a.invoiceTotal - b.invoiceTotal; break;
      case "deliveredDate": cmp = new Date(a.deliveredDate).getTime() - new Date(b.deliveredDate).getTime(); break;
    }
    return sortDir === "asc" ? cmp : -cmp;
  });

  async function markCheckedIn(orderId: string) {
    await fetch(`/api/orders/${orderId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lastCheckinDate: new Date().toISOString() }),
    });
    fetchOrders();
  }

  async function dismissOrder(orderId: string) {
    if (!confirm("Remove this order from reorder follow-ups? (Won't reorder)")) return;
    await fetch(`/api/orders/${orderId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorderDismissed: true }),
    });
    fetchOrders();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl">Reorder Follow-Ups</h1>
        <span className="text-sm text-neutral-400 font-mono">{orders.length} orders</span>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4 mb-6">
        <Select
          label="Time since delivery"
          options={minDaysOptions}
          value={minDays}
          onChange={(e) => setMinDays(e.target.value)}
        />
        <Select
          label="Status"
          options={statusOptions}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        />
      </div>

      {loading ? (
        <p className="text-neutral-400">Loading...</p>
      ) : orders.length === 0 ? (
        <div className="border border-dashed border-neutral-300 rounded-sm p-8 text-center">
          <p className="text-neutral-400">No orders match this filter.</p>
        </div>
      ) : (
        <Table>
          <TableHeader>
              <SortHead field="clientName" label="Client" current={sortField} dir={sortDir} onSort={toggleSort} />
              <TableHead>Deal</TableHead>
              <SortHead field="deliveredDate" label="Delivered" current={sortField} dir={sortDir} onSort={toggleSort} />
              <SortHead field="daysSinceDelivery" label="Days Since" current={sortField} dir={sortDir} onSort={toggleSort} />
              <TableHead>Invoice</TableHead>
              <SortHead field="invoiceTotal" label="Amount" current={sortField} dir={sortDir} onSort={toggleSort} />
              <TableHead>Last Check-In</TableHead>
              <TableHead>{" "}</TableHead>
          </TableHeader>
          <TableBody>
            {sortedOrders.map((order) => (
              <TableRow key={order.orderId}>
                <TableCell>
                  <a href={`/clients/${order.clientId}`} className="text-navy hover:underline">
                    {order.clientName}
                  </a>
                </TableCell>
                <TableCell>
                  <a href={`/orders/${order.orderId}`} className="hover:underline">
                    {order.dealName || order.orderNumber}
                  </a>
                  {order.dealName && (
                    <span className="text-xs text-neutral-400 ml-1">{order.orderNumber}</span>
                  )}
                </TableCell>
                <TableCell className="text-neutral-500">
                  {formatDate(order.deliveredDate)}
                </TableCell>
                <TableCell>
                  <span className={`font-mono text-sm ${
                    order.daysSinceDelivery >= 90 ? "text-status-error font-medium" :
                    order.daysSinceDelivery >= 60 ? "text-status-warning" :
                    "text-neutral-600"
                  }`}>
                    {order.daysSinceDelivery}d
                  </span>
                </TableCell>
                <TableCell>
                  <Badge variant={
                    order.invoiceStatus === "INVOICE_PAID" ? "success" :
                    order.invoiceStatus === "INVOICE_OVERDUE" ? "error" :
                    order.invoiceStatus === "INVOICE_SENT" ? "blue" :
                    "default"
                  }>
                    {order.invoiceStatus === "INVOICE_PAID" ? "Paid" :
                     order.invoiceStatus === "INVOICE_OVERDUE" ? "Overdue" :
                     order.invoiceStatus === "INVOICE_SENT" ? "Sent" :
                     "—"}
                  </Badge>
                </TableCell>
                <TableCell className="font-mono">
                  {order.invoiceTotal > 0 ? formatCurrency(order.invoiceTotal) : "—"}
                </TableCell>
                <TableCell className="text-neutral-400 text-sm">
                  {order.lastCheckinDate ? formatDate(order.lastCheckinDate) : "—"}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    {!order.lastCheckinDate && (
                      <Button size="sm" variant="secondary" onClick={() => markCheckedIn(order.orderId)}>
                        Checked In
                      </Button>
                    )}
                    <button
                      onClick={() => dismissOrder(order.orderId)}
                      className="text-xs text-neutral-300 hover:text-status-error transition-colors"
                      title="Won't reorder — remove from list"
                    >
                      Dismiss
                    </button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function SortHead({
  field,
  label,
  current,
  dir,
  onSort,
}: {
  field: SortField;
  label: string;
  current: SortField;
  dir: SortDir;
  onSort: (f: SortField) => void;
}) {
  const isActive = current === field;
  return (
    <th
      onClick={() => onSort(field)}
      className="px-4 py-3 text-left text-xs uppercase tracking-widest text-neutral-400 font-medium cursor-pointer hover:text-navy select-none"
    >
      {label} {isActive ? (dir === "asc" ? "↑" : "↓") : ""}
    </th>
  );
}
