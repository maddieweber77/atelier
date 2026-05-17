"use client";

import { useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";

const OrderBoardViewLazy = dynamic(
  () => import("@/components/orders/OrderBoardView").then((m) => ({ default: m.OrderBoardView })),
  { ssr: false, loading: () => <p className="text-neutral-400">Loading board...</p> }
);
import { MoreHorizontal, LayoutList, Columns3 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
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
import { AdminOnly } from "@/components/auth/AdminOnly";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { MobileOrdersStageView } from "@/components/orders/MobileOrdersStageView";
import { formatCurrency, formatDate } from "@/lib/utils";
import { getDealOwnerBadge } from "@/components/orders/board-utils";

interface Order {
  id: string;
  orderNumber: string;
  dealName: string | null;
  dealOwner: string | null;
  isSample: boolean;
  orderType: string;
  productionStatus: string;
  invoiceStatus: string;
  firstContactDate: string | null;
  orderPlacedDate: string | null;
  inProductionDate: string | null;
  estimatedShipDate: string | null;
  actualShipDate: string | null;
  deliveredDate: string | null;
  specialDeadline: string | null;
  specialDeadlineNote: string | null;
  deliveryDeadline: string | null;
  createdAt: string;
  client: { id: string; name: string };
  manufacturer: { id: string; name: string } | null;
  invoicedDate: string | null;
  financials: { invoiceTotal: number; manufacturerCostTotal: number; manufacturerAmountPaid: number; manufacturerPaid: boolean; invoiceSentDate: string | null } | null;
  clientActionRequired: boolean;
  clientActionType: string | null;
  clientFollowupCount: number;
  clientNextFollowup: string | null;
  _count: { lineItems: number };
}

type SortField = "orderNumber" | "client" | "orderType" | "productionStatus" | "invoiceStatus" | "total" | "manufacturer" | "orderPlacedDate" | "estimatedShipDate" | "actualShipDate" | "deliveredDate" | "specialDeadline" | "deliveryDeadline" | "createdAt";
type SortDir = "asc" | "desc";

const productionStatusOptions = [
  { value: "", label: "All production" },
  { value: "CONFIRMED_INTEREST", label: "Confirmed Interest" },
  { value: "MEETING_SET", label: "Meeting Set" },
  { value: "DESIGN_IN_PROGRESS", label: "Design In Progress" },
  { value: "DESIGN_APPROVED", label: "Waiting for Approval" },
  { value: "SAMPLING", label: "Sampling" },
  { value: "IN_PRODUCTION", label: "In Production" },
  { value: "MANUFACTURER_PAID", label: "Manufacturer Paid" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "ON_HOLD", label: "On Hold" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "STALE", label: "Stale" },
];

const invoiceStatusOptions = [
  { value: "", label: "All invoices" },
  { value: "NOT_INVOICED", label: "Not Invoiced" },
  { value: "INVOICE_DRAFTED", label: "Drafted" },
  { value: "INVOICE_SENT", label: "Sent" },
  { value: "INVOICE_OVERDUE", label: "Overdue" },
  { value: "INVOICE_PAID", label: "Paid" },
  { value: "INVOICE_CANCELLED", label: "Cancelled" },
];

const typeOptions = [
  { value: "", label: "All types" },
  { value: "NEW", label: "New" },
  { value: "REORDER", label: "Reorder" },
];

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [manufacturers, setManufacturers] = useState<Array<{ id: string; name: string }>>([]);

  const [search, setSearch] = useState("");
  const [productionFilter, setProductionFilter] = useState("");
  const [invoiceFilter, setInvoiceFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [mfrFilter, setMfrFilter] = useState("");

  const [sortField, setSortField] = useState<SortField>("orderPlacedDate");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [viewMode, setViewMode] = useState<"table" | "board">("board");
  const isMobile = useIsMobile();

  useEffect(() => {
    fetchOrders();
    fetch("/api/manufacturers").then((r) => r.json()).then(setManufacturers);
  }, [productionFilter, invoiceFilter]);

  async function fetchOrders() {
    setLoading(true);
    const params = new URLSearchParams();
    if (productionFilter) params.set("productionStatus", productionFilter);
    if (invoiceFilter) params.set("invoiceStatus", invoiceFilter);
    const res = await fetch(`/api/orders?${params}`);
    const data = await res.json();
    setOrders(data);
    setLoading(false);
  }

  // Client-side filtering
  let filtered = orders;
  if (search) {
    const s = search.toLowerCase();
    filtered = filtered.filter(
      (o) => o.orderNumber.toLowerCase().includes(s) || o.client.name.toLowerCase().includes(s)
    );
  }
  if (typeFilter) filtered = filtered.filter((o) => o.orderType === typeFilter);
  if (mfrFilter) {
    if (mfrFilter === "_none") filtered = filtered.filter((o) => !o.manufacturer);
    else filtered = filtered.filter((o) => o.manufacturer?.id === mfrFilter);
  }

  // Sort helper for nullable dates
  function cmpDate(a: string | null, b: string | null): number {
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    return a.localeCompare(b);
  }

  const sorted = [...filtered].sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "orderNumber": cmp = a.orderNumber.localeCompare(b.orderNumber); break;
      case "client": cmp = a.client.name.localeCompare(b.client.name); break;
      case "orderType": cmp = a.orderType.localeCompare(b.orderType); break;
      case "productionStatus": cmp = a.productionStatus.localeCompare(b.productionStatus); break;
      case "invoiceStatus": cmp = a.invoiceStatus.localeCompare(b.invoiceStatus); break;
      case "total": cmp = (a.financials?.invoiceTotal || 0) - (b.financials?.invoiceTotal || 0); break;
      case "manufacturer": cmp = cmpDate(a.manufacturer?.name || null, b.manufacturer?.name || null); break;
      case "orderPlacedDate": cmp = cmpDate(a.financials?.invoiceSentDate || a.invoicedDate || a.orderPlacedDate, b.financials?.invoiceSentDate || b.invoicedDate || b.orderPlacedDate); break;
      case "estimatedShipDate": cmp = cmpDate(a.estimatedShipDate, b.estimatedShipDate); break;
      case "actualShipDate": cmp = cmpDate(a.actualShipDate, b.actualShipDate); break;
      case "deliveredDate": cmp = cmpDate(a.deliveredDate, b.deliveredDate); break;
      case "specialDeadline": cmp = cmpDate(a.specialDeadline, b.specialDeadline); break;
      case "deliveryDeadline": cmp = cmpDate(a.deliveryDeadline, b.deliveryDeadline); break;
      case "createdAt": cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(); break;
    }
    return sortDir === "asc" ? cmp : -cmp;
  });

  function toggleSort(field: SortField) {
    if (sortField === field) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDir("asc"); }
  }

  function SortIcon({ field }: { field: SortField }) {
    if (sortField !== field) return <span className="text-neutral-300 ml-1">↕</span>;
    return <span className="text-navy ml-1">{sortDir === "asc" ? "↑" : "↓"}</span>;
  }

  const mfrOptions = [
    { value: "", label: "All manufacturers" },
    { value: "_none", label: "No manufacturer" },
    ...manufacturers.map((m) => ({ value: m.id, label: m.name })),
  ];

  return (
    <div>
      <div className="flex items-center gap-3 sm:gap-4 mb-6 sm:mb-8 flex-wrap">
        <h1 className="text-2xl sm:text-3xl">Orders</h1>
        {/* View toggle: only meaningful on tablet+ — mobile is always table */}
        <div className="hidden md:flex border border-neutral-200 rounded-sm overflow-hidden">
          <button
            onClick={() => setViewMode("table")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === "table" ? "bg-navy text-white" : "bg-white text-neutral-500 hover:text-navy"
            }`}
          >
            <LayoutList size={14} /> Table
          </button>
          <button
            onClick={() => setViewMode("board")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === "board" ? "bg-navy text-white" : "bg-white text-neutral-500 hover:text-navy"
            }`}
          >
            <Columns3 size={14} /> Board
          </button>
        </div>
        <AdminOnly>
          <Button onClick={() => (window.location.href = "/orders/new")}>
            + New Order
          </Button>
        </AdminOnly>
      </div>

      {/* Filters */}
      <div className="flex gap-2 sm:gap-3 mb-6 flex-wrap">
        <div className="w-full sm:w-64">
          <Input placeholder="Search orders or clients..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select options={productionStatusOptions} value={productionFilter} onChange={(e) => setProductionFilter(e.target.value)} />
        <Select options={invoiceStatusOptions} value={invoiceFilter} onChange={(e) => setInvoiceFilter(e.target.value)} />
        <Select options={typeOptions} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} />
        <Select options={mfrOptions} value={mfrFilter} onChange={(e) => setMfrFilter(e.target.value)} />
        {(search || productionFilter || invoiceFilter || typeFilter || mfrFilter) && (
          <button onClick={() => { setSearch(""); setProductionFilter(""); setInvoiceFilter(""); setTypeFilter(""); setMfrFilter(""); }} className="text-xs text-neutral-400 hover:text-navy underline">Clear</button>
        )}
      </div>

      <p className="text-xs text-neutral-400 mb-3">{sorted.length} orders</p>

      {/* Mobile: stage accordion view — desktop board/kanban is unusable on touch */}
      {isMobile && <MobileOrdersStageView orders={sorted} />}

      {!isMobile && viewMode === "board" && (
        <OrderBoardViewLazy orders={sorted} onStatusChange={fetchOrders} />
      )}

      {!isMobile && viewMode === "table" && (
      <div className="bg-white border border-neutral-200 rounded-sm overflow-x-auto">
        <Table>
          <thead>
            <tr className="border-b border-neutral-200">
              <SH field="orderNumber" label="Order #" />
              <SH field="client" label="Client" />
              <TableHead>Owner</TableHead>
              <SH field="manufacturer" label="Manufacturer" />
              <SH field="productionStatus" label="Production" />
              <SH field="invoiceStatus" label="Invoice" />
              <SH field="total" label="Total" className="text-right" />
              <SH field="orderPlacedDate" label="Invoiced" />
              <SH field="estimatedShipDate" label="Est. Ship" />
              <SH field="actualShipDate" label="Shipped" />
              <SH field="deliveredDate" label="Delivered" />
              <SH field="specialDeadline" label="Deadline" />
              <SH field="deliveryDeadline" label="Drop-Dead" />
              <SH field="createdAt" label="Created" />
            </tr>
          </thead>
          <TableBody>
            {loading ? (
              <TableRow><TableCell className="text-neutral-400 py-8 text-center" colSpan={14}>Loading...</TableCell></TableRow>
            ) : sorted.length === 0 ? (
              <TableRow><TableCell className="text-neutral-400 py-8 text-center" colSpan={14}>No orders match your filters.</TableCell></TableRow>
            ) : (
              sorted.map((order) => (
                <TableRow key={order.id} onClick={() => (window.location.href = `/orders/${order.id}`)}>
                  <TableCell className="font-medium font-mono text-xs">{order.orderNumber}</TableCell>
                  <TableCell className="whitespace-nowrap">{order.client.name}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {(() => {
                      const b = getDealOwnerBadge(order.dealOwner);
                      return (
                        <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-sm ${b.className}`}>
                          {b.label}
                        </span>
                      );
                    })()}
                  </TableCell>
                  <TableCell className="text-neutral-500 text-xs whitespace-nowrap">{order.manufacturer?.name || "—"}</TableCell>
                  <TableCell>
                    <InlineStatusMenu orderId={order.id} currentStatus={order.productionStatus} field="productionStatus" options={productionStatusOptions.filter((o) => o.value)} onUpdate={fetchOrders} />
                  </TableCell>
                  <TableCell><InvoiceStatusBadge status={order.invoiceStatus} /></TableCell>
                  <TableCell className="text-right font-mono whitespace-nowrap">{order.financials ? formatCurrency(order.financials.invoiceTotal) : "—"}</TableCell>
                  <TableCell className="text-neutral-500 text-xs whitespace-nowrap">{formatDate(order.financials?.invoiceSentDate || order.invoicedDate || order.orderPlacedDate)}</TableCell>
                  <TableCell className="text-neutral-500 text-xs whitespace-nowrap">{formatDate(order.estimatedShipDate)}</TableCell>
                  <TableCell className="text-neutral-500 text-xs whitespace-nowrap">{formatDate(order.actualShipDate)}</TableCell>
                  <TableCell className="text-neutral-500 text-xs whitespace-nowrap">{formatDate(order.deliveredDate)}</TableCell>
                  <TableCell className={`text-xs whitespace-nowrap ${order.specialDeadline && new Date(order.specialDeadline) < new Date() ? "text-status-error font-medium" : "text-neutral-500"}`}>
                    {formatDate(order.specialDeadline)}
                    {order.specialDeadlineNote && <span className="text-neutral-400 ml-1">({order.specialDeadlineNote})</span>}
                  </TableCell>
                  <TableCell className={`text-xs whitespace-nowrap ${(() => {
                    if (!order.deliveryDeadline) return "text-neutral-500";
                    const days = Math.floor((new Date(order.deliveryDeadline).getTime() - new Date().getTime()) / (24*60*60*1000));
                    if (days < 0) return "text-status-error font-medium";
                    if (days <= 7) return "text-status-error font-medium";
                    if (days <= 21) return "text-status-warning font-medium";
                    return "text-neutral-500";
                  })()}`}>
                    {formatDate(order.deliveryDeadline)}
                  </TableCell>
                  <TableCell className="text-neutral-500 text-xs whitespace-nowrap">{formatDate(order.createdAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      )}
    </div>
  );

  function SH({ field, label, className }: { field: SortField; label: string; className?: string }) {
    return (
      <th className={`px-4 py-3 text-left text-xs uppercase tracking-widest text-neutral-400 font-medium cursor-pointer hover:text-navy select-none whitespace-nowrap ${className || ""}`} onClick={() => toggleSort(field)}>
        {label}<SortIcon field={field} />
      </th>
    );
  }
}

function InlineStatusMenu({ orderId, currentStatus, field, options, onUpdate }: {
  orderId: string; currentStatus: string; field: "productionStatus" | "invoiceStatus";
  options: Array<{ value: string; label: string }>; onUpdate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [updating, setUpdating] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  async function updateStatus(newStatus: string) {
    if (newStatus === currentStatus) { setOpen(false); return; }
    setUpdating(true);
    await fetch(`/api/orders/${orderId}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: newStatus, _user: "demo-admin" }),
    });
    setUpdating(false); setOpen(false); onUpdate();
  }

  const Badge = field === "productionStatus" ? ProductionStatusBadge : InvoiceStatusBadge;

  return (
    <div className="relative" ref={menuRef}>
      <div className="flex items-center gap-1">
        <Badge status={currentStatus} />
        <button onClick={(e) => { e.stopPropagation(); setOpen(!open); }} className="p-0.5 rounded-sm text-neutral-300 hover:text-navy hover:bg-lavender-50 transition-colors" disabled={updating}>
          <MoreHorizontal size={14} />
        </button>
      </div>
      {open && (
        <div className="absolute z-50 top-full left-0 mt-1 bg-white border border-neutral-200 rounded-sm shadow-lg py-1 min-w-[180px]">
          {options.map((opt) => (
            <button key={opt.value} onClick={(e) => { e.stopPropagation(); updateStatus(opt.value); }}
              className={`block w-full text-left px-3 py-1.5 text-xs transition-colors ${opt.value === currentStatus ? "text-navy bg-lavender-50 font-medium" : "text-neutral-600 hover:bg-periwinkle-50 hover:text-navy"}`}>
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
