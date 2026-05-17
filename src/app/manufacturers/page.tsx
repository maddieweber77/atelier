"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/Table";
import { ProductionStatusBadge } from "@/components/StatusBadge";
import { formatCurrency } from "@/lib/utils";
import { AdminOnly } from "@/components/auth/AdminOnly";

interface ActiveOrder {
  id: string;
  orderNumber: string;
  clientName: string;
  productionStatus: string;
  orderPlacedDate: string | null;
  estimatedShipDate: string | null;
  totalUnits: number;
  daysInProduction: number | null;
}

interface Manufacturer {
  id: string;
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  country: string | null;
  productTypes: string[];
  defaultLeadTimeDays: number | null;
  defaultShippingDays: number | null;
  paymentTerms: string | null;
  currency: string;
  active: boolean;
  stats?: {
    inProduction: number;
    shipped: number;
    delivered: number;
    totalOrders: number;
    totalUnitsInProduction: number;
    unpaidManufacturerCost: number;
  };
  activeOrders?: ActiveOrder[];
}

export default function ManufacturersPage() {
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/manufacturers?stats=true")
      .then((res) => res.json())
      .then((data) => {
        setManufacturers(data);
        setLoading(false);
      });
  }, []);

  const totalInProduction = manufacturers.reduce((s, m) => s + (m.stats?.inProduction || 0), 0);
  const totalUnits = manufacturers.reduce((s, m) => s + (m.stats?.totalUnitsInProduction || 0), 0);
  const totalUnpaid = manufacturers.reduce((s, m) => s + (m.stats?.unpaidManufacturerCost || 0), 0);

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl">Manufacturers</h1>
        <AdminOnly>
          <Button onClick={() => (window.location.href = "/manufacturers/new")}>
            + New Manufacturer
          </Button>
        </AdminOnly>
      </div>

      {/* Summary cards */}
      {!loading && (
        <div className="grid grid-cols-3 gap-5 mb-8">
          <SummaryCard label="Orders In Production" value={String(totalInProduction)} />
          <SummaryCard label="Units In Production" value={totalUnits.toLocaleString()} />
          <SummaryCard label="Unpaid Mfg Cost" value={formatCurrency(totalUnpaid)} />
        </div>
      )}

      {/* Manufacturer cards */}
      <div className="space-y-4">
        {loading ? (
          <p className="text-neutral-400 py-8 text-center">Loading...</p>
        ) : manufacturers.length === 0 ? (
          <p className="text-neutral-400 py-8 text-center">No manufacturers yet.</p>
        ) : (
          manufacturers.map((mfr) => (
            <div key={mfr.id} className="bg-white border border-neutral-200 rounded-sm overflow-hidden">
              {/* Clickable header row */}
              <div
                className="p-5 cursor-pointer hover:bg-lavender-50/30 transition-colors"
                onClick={() => setExpandedId(expandedId === mfr.id ? null : mfr.id)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <a
                        href={`/manufacturers/${mfr.id}`}
                        className="text-lg font-serif text-navy hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {mfr.name}
                      </a>
                      {mfr.country && (
                        <span className="text-xs text-neutral-400">{mfr.country}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 mt-1 text-xs text-neutral-500">
                      {mfr.defaultLeadTimeDays && <span>{mfr.defaultLeadTimeDays} day lead time</span>}
                      {mfr.defaultShippingDays && <span>{mfr.defaultShippingDays} day shipping</span>}
                      {mfr.paymentTerms && <span>{mfr.paymentTerms}</span>}
                      {mfr.contactName && <span>{mfr.contactName}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-6">
                    {mfr.stats && (
                      <>
                        <Stat label="In Prod" value={String(mfr.stats.inProduction)} highlight={mfr.stats.inProduction > 0} />
                        <Stat label="Units" value={mfr.stats.totalUnitsInProduction.toLocaleString()} />
                        <Stat label="Shipped" value={String(mfr.stats.shipped)} />
                        <Stat label="Delivered" value={String(mfr.stats.delivered)} />
                        {mfr.stats.unpaidManufacturerCost > 0 && (
                          <Stat label="Owed" value={formatCurrency(mfr.stats.unpaidManufacturerCost)} highlight />
                        )}
                      </>
                    )}
                    <span className="text-neutral-400 text-sm ml-2">
                      {expandedId === mfr.id ? "▲" : "▼"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Expanded: active orders in production */}
              {expandedId === mfr.id && (
                <div className="border-t border-neutral-200 px-5 pb-5">
                  {!mfr.activeOrders || mfr.activeOrders.length === 0 ? (
                    <p className="text-sm text-neutral-400 py-4">No orders currently in production.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Order</TableHead>
                          <TableHead>Client</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Units</TableHead>
                          <TableHead className="text-right">Days In Production</TableHead>
                          <TableHead>Est. Ship Date</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {mfr.activeOrders
                          .sort((a, b) => (b.daysInProduction || 0) - (a.daysInProduction || 0))
                          .map((o) => {
                            const isLate = o.estimatedShipDate && new Date(o.estimatedShipDate) < new Date();
                            return (
                              <TableRow key={o.id}>
                                <TableCell>
                                  <a href={`/orders/${o.id}`} className="font-mono text-sm text-blue hover:underline">
                                    {o.orderNumber}
                                  </a>
                                </TableCell>
                                <TableCell className="text-sm">{o.clientName}</TableCell>
                                <TableCell>
                                  <ProductionStatusBadge status={o.productionStatus} />
                                </TableCell>
                                <TableCell className="text-right font-mono text-sm">{o.totalUnits}</TableCell>
                                <TableCell className="text-right">
                                  {o.daysInProduction !== null ? (
                                    <span
                                      className={`font-mono text-sm ${
                                        o.daysInProduction > 90
                                          ? "text-status-error font-medium"
                                          : o.daysInProduction > 60
                                          ? "text-status-warning"
                                          : "text-neutral-600"
                                      }`}
                                    >
                                      {o.daysInProduction}d
                                    </span>
                                  ) : (
                                    <span className="text-neutral-400">—</span>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {o.estimatedShipDate ? (
                                    <span className={`text-sm ${isLate ? "text-status-error font-medium" : "text-neutral-600"}`}>
                                      {new Date(o.estimatedShipDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                      {isLate && (
                                        <Badge variant="error" className="ml-2">late</Badge>
                                      )}
                                    </span>
                                  ) : (
                                    <span className="text-neutral-400 text-sm">—</span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                      </TableBody>
                    </Table>
                  )}

                  {mfr.contactEmail && (
                    <div className="mt-3 pt-3 border-t border-neutral-100 text-sm text-neutral-500">
                      Contact: {mfr.contactName && <span>{mfr.contactName} · </span>}
                      <a href={`mailto:${mfr.contactEmail}`} className="text-blue hover:underline">{mfr.contactEmail}</a>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-periwinkle/30 rounded-sm p-6 hover:border-periwinkle/60 transition-colors">
      <p className="text-xs uppercase tracking-widest text-blue/70 mb-2">{label}</p>
      <p className="text-2xl font-serif text-navy">{value}</p>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="text-right">
      <p className="text-xs text-neutral-400">{label}</p>
      <p className={`text-lg font-mono ${highlight ? "text-navy font-medium" : "text-neutral-600"}`}>{value}</p>
    </div>
  );
}
