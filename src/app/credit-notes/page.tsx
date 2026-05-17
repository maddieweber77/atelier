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

interface CreditNote {
  id: string;
  creditNumber: string;
  amount: number;
  reason: string;
  status: string;
  issuedDate: string | null;
  createdAt: string;
  client: { id: string; name: string };
  order: { id: string; orderNumber: string } | null;
}

const statusBadge: Record<string, BadgeVariant> = {
  DRAFT: "default",
  ISSUED: "blue",
  APPLIED: "success",
};

export default function CreditNotesPage() {
  const [creditNotes, setCreditNotes] = useState<CreditNote[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/credit-notes").then((r) => r.json()).then((data) => {
      setCreditNotes(data);
      setLoading(false);
    });
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl">Credit Notes</h1>
      </div>

      <div className="bg-white border border-neutral-200 rounded-sm">
        <Table>
          <TableHeader>
            <TableHead>Credit #</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Order</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Issued</TableHead>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell className="text-neutral-400 py-8 text-center" colSpan={7}>Loading...</TableCell>
              </TableRow>
            ) : creditNotes.length === 0 ? (
              <TableRow>
                <TableCell className="text-neutral-400 py-8 text-center" colSpan={7}>No credit notes yet.</TableCell>
              </TableRow>
            ) : (
              creditNotes.map((cn) => (
                <TableRow key={cn.id}>
                  <TableCell className="font-mono text-xs font-medium">{cn.creditNumber}</TableCell>
                  <TableCell>{cn.client.name}</TableCell>
                  <TableCell className="font-mono text-xs text-neutral-500">
                    {cn.order?.orderNumber || "—"}
                  </TableCell>
                  <TableCell className="text-neutral-600 max-w-[200px] truncate">{cn.reason}</TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(cn.amount)}</TableCell>
                  <TableCell>
                    <Badge variant={statusBadge[cn.status] || "default"}>
                      {cn.status.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-neutral-500">{formatDate(cn.issuedDate || cn.createdAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
