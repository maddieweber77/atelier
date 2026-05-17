"use client";

import { useEffect, useState } from "react";
import { ProductionStatusBadge } from "@/components/StatusBadge";
import { PaymentStatusBadge } from "@/components/manufacturer-portal/PaymentStatusBadge";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/Table";
import { formatCurrency, formatDate } from "@/lib/utils";

interface OrderFinancials {
  manufacturerCostTotal: number;
  manufacturerPaid: boolean;
  manufacturerAmountPaid: number;
  manufacturerPaidDate: string | null;
  manufacturerPaymentRef: string | null;
}

interface LineItem {
  id: string;
  productType: string;
  quantity: number;
  unitCost: number;
}

interface MfgOrder {
  id: string;
  orderNumber: string;
  dealName: string | null;
  productionStatus: string;
  inProductionDate: string | null;
  estimatedShipDate: string | null;
  actualShipDate: string | null;
  trackingNumber: string | null;
  manufacturerOrderRef: string | null;
  client: { name: string };
  lineItems: LineItem[];
  financials: OrderFinancials | null;
}

export default function ManufacturerDashboard() {
  const [orders, setOrders] = useState<MfgOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchOrders();
  }, []);

  async function fetchOrders() {
    setLoading(true);
    try {
      const res = await fetch("/api/manufacturer-portal/orders");
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      }
    } catch {
      // Silently fail — empty state will show
    } finally {
      setLoading(false);
    }
  }

  const totalQty = orders.reduce(
    (sum, o) => sum + o.lineItems.reduce((s, li) => s + li.quantity, 0),
    0
  );

  const totalOwed = orders.reduce((sum, o) => {
    if (!o.financials) return sum;
    if (o.financials.manufacturerPaid || o.financials.manufacturerAmountPaid >= o.financials.manufacturerCostTotal) return sum;
    return sum + (o.financials.manufacturerCostTotal - o.financials.manufacturerAmountPaid);
  }, 0);

  const inProduction = orders.filter(
    (o) => o.productionStatus === "IN_PRODUCTION" || o.productionStatus === "MANUFACTURER_PAID"
  ).length;

  if (loading) {
    return <p className="text-sm text-neutral-400">Loading orders...</p>;
  }

  return (
    <div>
      <h1 className="text-2xl font-serif text-navy mb-6">Your Orders</h1>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        <SummaryCard label="In Production" value={String(inProduction)} />
        <SummaryCard label="Total Units" value={String(totalQty)} />
        <SummaryCard label="Amount Owed" value={formatCurrency(totalOwed)} />
      </div>

      {orders.length === 0 ? (
        <p className="text-sm text-neutral-500">No active orders found.</p>
      ) : (
        <Table>
          <TableHeader>
              <TableHead>Order</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>In Production</TableHead>
              <TableHead>Est. Ship</TableHead>
              <TableHead>Qty</TableHead>
              <TableHead>Mfg Cost</TableHead>
              <TableHead>Payment</TableHead>
          </TableHeader>
          <TableBody>
            {orders.map((order) => {
              const qty = order.lineItems.reduce((s, li) => s + li.quantity, 0);
              return (
                <TableRow key={order.id}>
                  <TableCell>
                    <a
                      href={`/manufacturer-portal/orders/${order.id}`}
                      className="text-blue hover:underline font-medium"
                    >
                      {order.orderNumber}
                    </a>
                    {order.dealName && (
                      <span className="block text-xs text-neutral-400">
                        {order.dealName}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{order.client.name}</TableCell>
                  <TableCell>
                    <ProductionStatusBadge status={order.productionStatus} />
                  </TableCell>
                  <TableCell>{formatDate(order.inProductionDate)}</TableCell>
                  <TableCell>{formatDate(order.estimatedShipDate)}</TableCell>
                  <TableCell>{qty}</TableCell>
                  <TableCell>
                    {order.financials
                      ? formatCurrency(order.financials.manufacturerCostTotal)
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {order.financials ? (
                      <PaymentStatusBadge
                        manufacturerCostTotal={order.financials.manufacturerCostTotal}
                        manufacturerPaid={order.financials.manufacturerPaid}
                        manufacturerAmountPaid={order.financials.manufacturerAmountPaid}
                      />
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-neutral-200 rounded-sm p-4">
      <p className="text-xs uppercase tracking-widest text-neutral-400 mb-1">{label}</p>
      <p className="text-xl font-medium text-navy">{value}</p>
    </div>
  );
}
