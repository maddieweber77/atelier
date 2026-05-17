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
import { formatCurrency, formatDate } from "@/lib/utils";

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";

interface PurchaseOrder {
  id: string;
  poNumber: string;
  status: string;
  totalUnits: number;
  totalCost: number;
  landedCostTotal: number;
  estimatedReadyDate: string | null;
  manufacturer: { id: string; name: string };
}

const statusBadge: Record<string, { label: string; variant: BadgeVariant }> = {
  DRAFT: { label: "Draft", variant: "default" },
  SENT: { label: "Sent", variant: "lavender" },
  CONFIRMED: { label: "Confirmed", variant: "blue" },
  IN_PRODUCTION: { label: "In Production", variant: "navy" },
  SHIPPED: { label: "Shipped", variant: "success" },
  RECEIVED: { label: "Received", variant: "success" },
};

export default function PurchaseOrdersPage() {
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/purchase-orders")
      .then((res) => res.json())
      .then((data) => {
        setPos(data);
        setLoading(false);
      });
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl">Purchase Orders</h1>
        <Button
          onClick={() => (window.location.href = "/purchase-orders/new")}
        >
          + New PO
        </Button>
      </div>

      <div className="bg-white border border-neutral-200 rounded-sm">
        <Table>
          <TableHeader>
            <TableHead>PO #</TableHead>
            <TableHead>Manufacturer</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Units</TableHead>
            <TableHead className="text-right">Cost</TableHead>
            <TableHead className="text-right">Landed</TableHead>
            <TableHead>Est. Ready</TableHead>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell className="text-neutral-400 py-8 text-center" colSpan={7}>
                  Loading...
                </TableCell>
              </TableRow>
            ) : pos.length === 0 ? (
              <TableRow>
                <TableCell className="text-neutral-400 py-8 text-center" colSpan={7}>
                  No purchase orders yet.
                </TableCell>
              </TableRow>
            ) : (
              pos.map((po) => {
                const badge = statusBadge[po.status] || {
                  label: po.status,
                  variant: "default" as BadgeVariant,
                };
                return (
                  <TableRow
                    key={po.id}
                    onClick={() =>
                      (window.location.href = `/purchase-orders/${po.id}`)
                    }
                  >
                    <TableCell className="font-medium font-mono text-xs">
                      {po.poNumber}
                    </TableCell>
                    <TableCell>{po.manufacturer?.name || "—"}</TableCell>
                    <TableCell>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </TableCell>
                    <TableCell className="text-right">{po.totalUnits}</TableCell>
                    <TableCell className="text-right font-mono">
                      {formatCurrency(po.totalCost)}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatCurrency(po.landedCostTotal)}
                    </TableCell>
                    <TableCell className="text-neutral-500">
                      {formatDate(po.estimatedReadyDate)}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
