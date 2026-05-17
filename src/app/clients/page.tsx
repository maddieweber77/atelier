"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/Table";
import { formatDate } from "@/lib/utils";
import { AdminOnly } from "@/components/auth/AdminOnly";

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";
type SortField = "name" | "contactName" | "pipelineStage" | "accountManager" | "orders" | "lastDeliveryDate";
type SortDir = "asc" | "desc";

interface Client {
  id: string;
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  pipelineStage: string;
  accountManager: string | null;
  lastDeliveryDate: string | null;
  _count: { orders: number };
}

const pipelineBadge: Record<string, { label: string; variant: BadgeVariant }> = {
  PROSPECT: { label: "Prospect", variant: "lavender" },
  SAMPLING: { label: "Sampling", variant: "blue" },
  ACTIVE: { label: "Active", variant: "success" },
  INACTIVE: { label: "Inactive", variant: "default" },
  CHURNED: { label: "Churned", variant: "error" },
};

const stageOptions = [
  { value: "", label: "All stages" },
  { value: "PROSPECT", label: "Prospect" },
  { value: "SAMPLING", label: "Sampling" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "CHURNED", label: "Churned" },
];

const amOptions = [
  { value: "", label: "All managers" },
  { value: "Alex", label: "Alex" },
  { value: "Jordan", label: "Jordan" },
  { value: "Sam", label: "Sam" },
];

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [amFilter, setAmFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  useEffect(() => {
    fetchClients();
  }, [stageFilter]);

  async function fetchClients() {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (stageFilter) params.set("pipelineStage", stageFilter);
    try {
      const res = await fetch(`/api/clients?${params}`);
      if (!res.ok) { setLoading(false); return; }
      const text = await res.text();
      if (!text) { setLoading(false); return; }
      const data = JSON.parse(text);
      setClients(data);
    } catch (e) {
      console.error("Failed to fetch clients:", e);
    }
    setLoading(false);
  }

  // Client-side filtering
  let filtered = clients;
  if (amFilter) {
    filtered = filtered.filter((c) => c.accountManager === amFilter);
  }
  if (search && !stageFilter) {
    const s = search.toLowerCase();
    filtered = filtered.filter(
      (c) =>
        c.name.toLowerCase().includes(s) ||
        c.contactName?.toLowerCase().includes(s) ||
        c.contactEmail?.toLowerCase().includes(s)
    );
  }

  // Sort
  const sorted = [...filtered].sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "name": cmp = a.name.localeCompare(b.name); break;
      case "contactName": cmp = (a.contactName || "").localeCompare(b.contactName || ""); break;
      case "pipelineStage": cmp = a.pipelineStage.localeCompare(b.pipelineStage); break;
      case "accountManager": cmp = (a.accountManager || "").localeCompare(b.accountManager || ""); break;
      case "orders": cmp = a._count.orders - b._count.orders; break;
      case "lastDeliveryDate":
        cmp = (a.lastDeliveryDate || "").localeCompare(b.lastDeliveryDate || "");
        break;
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

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl">Clients</h1>
        <AdminOnly>
          <Button onClick={() => (window.location.href = "/clients/new")}>
            + New Client
          </Button>
        </AdminOnly>
      </div>

      <div className="flex gap-3 mb-6 flex-wrap">
        <div className="w-64">
          <Input
            placeholder="Search clients..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchClients()}
          />
        </div>
        <Select options={stageOptions} value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} />
        <Select options={amOptions} value={amFilter} onChange={(e) => setAmFilter(e.target.value)} />
        {(search || stageFilter || amFilter) && (
          <button onClick={() => { setSearch(""); setStageFilter(""); setAmFilter(""); }} className="text-xs text-neutral-400 hover:text-navy underline">
            Clear filters
          </button>
        )}
      </div>

      <p className="text-xs text-neutral-400 mb-3">{sorted.length} clients</p>

      <div className="bg-white border border-neutral-200 rounded-sm">
        <Table>
          <thead>
            <tr className="border-b border-neutral-200">
              <SortHead field="name" label="Name" />
              <SortHead field="contactName" label="Contact" />
              <SortHead field="pipelineStage" label="Stage" />
              <SortHead field="accountManager" label="Account Manager" />
              <SortHead field="orders" label="Orders" />
              <SortHead field="lastDeliveryDate" label="Last Delivery" />
            </tr>
          </thead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell className="text-neutral-400 py-8 text-center" colSpan={6}>Loading...</TableCell>
              </TableRow>
            ) : sorted.length === 0 ? (
              <TableRow>
                <TableCell className="text-neutral-400 py-8 text-center" colSpan={6}>No clients match your filters.</TableCell>
              </TableRow>
            ) : (
              sorted.map((client) => {
                const stage = pipelineBadge[client.pipelineStage] || { label: client.pipelineStage, variant: "default" as BadgeVariant };
                return (
                  <TableRow key={client.id} onClick={() => (window.location.href = `/clients/${client.id}`)}>
                    <TableCell className="font-medium">{client.name}</TableCell>
                    <TableCell className="text-neutral-500">{client.contactName || "—"}</TableCell>
                    <TableCell><Badge variant={stage.variant}>{stage.label}</Badge></TableCell>
                    <TableCell className="text-neutral-500">{client.accountManager || "—"}</TableCell>
                    <TableCell>{client._count.orders}</TableCell>
                    <TableCell className="text-neutral-500">{formatDate(client.lastDeliveryDate)}</TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );

  function SortHead({ field, label }: { field: SortField; label: string }) {
    return (
      <th
        className="px-4 py-3 text-left text-xs uppercase tracking-widest text-neutral-400 font-medium cursor-pointer hover:text-navy select-none"
        onClick={() => toggleSort(field)}
      >
        {label}<SortIcon field={field} />
      </th>
    );
  }
}
