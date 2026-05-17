"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { formatCurrency } from "@/lib/utils";
import { useUserRole } from "@/hooks/use-user-role";

type BadgeVariant = "default" | "navy" | "blue" | "lavender" | "success" | "warning" | "error";

interface ProposedMatch {
  qbInvoiceId: string;
  docNumber: string;
  customerName: string;
  customerEmail: string | null;
  amount: number;
  balance: number;
  isPaid: boolean;
  invoiceDate: string | null;
  dueDate: string | null;
  lineItems: string[];
  matchedOrderId: string | null;
  matchedOrderNumber: string | null;
  matchedClientName: string | null;
  matchedOrderTotal: number | null;
  matchedOrderDate: string | null;
  matchedOrderNotes: string | null;
  matchedOrderLineItems: string[];
  matchedOrderStatus: string | null;
  matchedInvoiceStatus: string | null;
  matchMethod: string;
  amountDiff: number | null;
  dateDiffDays: number | null;
  confidence: "high" | "medium" | "low" | "none";
}

const confidenceBadge: Record<string, { label: string; variant: BadgeVariant }> = {
  high: { label: "High", variant: "success" },
  medium: { label: "Medium", variant: "warning" },
  low: { label: "Low", variant: "error" },
  none: { label: "No match", variant: "default" },
};

function fmtDate(d: string | null): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function SettingsPage() {
  const role = useUserRole();
  const [syncing, setSyncing] = useState(false);
  const [preview, setPreview] = useState<ProposedMatch[] | null>(null);
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  if (role === "viewer") {
    return (
      <div className="max-w-2xl mx-auto py-20 text-center">
        <h1 className="text-2xl font-serif text-navy mb-3">Settings</h1>
        <p className="text-sm text-neutral-500">
          You have view-only access. Settings are restricted to admins.
        </p>
      </div>
    );
  }

  async function loadPreview() {
    setSyncing(true);
    setResult(null);
    setPreview(null);
    const res = await fetch("/api/integrations/quickbooks/sync");
    if (res.ok) {
      const data = await res.json();
      setPreview(data.proposedMatches || []);
      const ids = new Set<string>(
        (data.proposedMatches || [])
          .filter((m: ProposedMatch) => m.matchedOrderId && m.confidence === "high")
          .map((m: ProposedMatch) => m.qbInvoiceId)
      );
      setConfirmed(ids);
    } else {
      setResult("Error loading preview: " + (await res.text()));
    }
    setSyncing(false);
  }

  async function applyConfirmed() {
    setApplying(true);
    const res = await fetch("/api/integrations/quickbooks/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmedInvoiceIds: Array.from(confirmed) }),
    });
    if (res.ok) {
      const data = await res.json();
      setResult(data.summary);
      setPreview(null);
    }
    setApplying(false);
  }

  async function resetMatches() {
    if (!window.confirm("This will clear all QB invoice matches from your orders. QuickBooks data is NOT affected. Continue?")) return;
    setResetting(true);
    const res = await fetch("/api/integrations/quickbooks/sync", { method: "DELETE" });
    if (res.ok) {
      const data = await res.json();
      setResult(`Reset complete: ${data.financialsCleared} invoice links cleared, ${data.ordersReset} orders reset.`);
      setPreview(null);
    }
    setResetting(false);
  }

  function toggleMatch(invoiceId: string) {
    setConfirmed((prev) => {
      const next = new Set(prev);
      if (next.has(invoiceId)) next.delete(invoiceId);
      else next.add(invoiceId);
      return next;
    });
  }

  const matched = preview?.filter((m) => m.matchedOrderId) || [];
  const unmatched = preview?.filter((m) => !m.matchedOrderId) || [];

  return (
    <div className="max-w-6xl">
      <h1 className="text-3xl mb-8">Settings</h1>

      <QuickbooksConnectionsCard />

      <div className="bg-white border border-neutral-200 rounded-sm p-6 mb-8">
        <h2 className="text-lg mb-4 pb-3 border-b border-lavender/30">QuickBooks Invoice Sync</h2>
        <p className="text-sm text-neutral-500 mb-4">
          Pull invoices from QuickBooks and match them to your orders. Review each match before applying.
          Only high-confidence matches are pre-selected.
        </p>

        <div className="flex gap-3 mb-4">
          {!preview && (
            <Button onClick={loadPreview} disabled={syncing}>
              {syncing ? "Loading invoices..." : "Preview QB Invoice Matches"}
            </Button>
          )}
          <Button variant="secondary" onClick={resetMatches} disabled={resetting}>
            {resetting ? "Resetting..." : "Reset All Matches"}
          </Button>
        </div>

        {result && (
          <div className="p-3 bg-periwinkle-50 text-sm text-navy rounded-sm border border-periwinkle/30 mb-4">
            {result}
          </div>
        )}

        {preview && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-neutral-500">
                {matched.length} matched, {unmatched.length} unmatched, {confirmed.size} selected to apply
              </p>
              <div className="flex gap-3">
                <Button variant="ghost" size="sm" onClick={() => setPreview(null)}>Cancel</Button>
                <Button size="sm" onClick={applyConfirmed} disabled={applying || confirmed.size === 0}>
                  {applying ? "Applying..." : `Apply ${confirmed.size} Matches`}
                </Button>
              </div>
            </div>

            {/* Matched invoices */}
            <div className="space-y-4 max-h-[600px] overflow-y-auto">
              {(preview || []).map((match) => (
                <MatchCard
                  key={match.qbInvoiceId}
                  match={match}
                  checked={confirmed.has(match.qbInvoiceId)}
                  onToggle={() => toggleMatch(match.qbInvoiceId)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MatchCard({ match, checked, onToggle }: { match: ProposedMatch; checked: boolean; onToggle: () => void }) {
  const conf = confidenceBadge[match.confidence] || confidenceBadge.none;

  return (
    <div className={`border rounded-sm p-4 ${
      match.matchedOrderId
        ? checked ? "border-periwinkle/50 bg-periwinkle-50/20" : "border-neutral-200"
        : "border-neutral-200 bg-neutral-50/50 opacity-70"
    }`}>
      {/* Header row */}
      <div className="flex items-start gap-3 mb-3">
        {match.matchedOrderId && (
          <input type="checkbox" checked={checked} onChange={onToggle} className="accent-navy mt-1" />
        )}
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <Badge variant={conf.variant}>{conf.label}</Badge>
            <Badge variant={match.isPaid ? "success" : "blue"}>{match.isPaid ? "Paid" : "Open"}</Badge>
            <span className="text-xs text-neutral-400">matched by: {match.matchMethod}</span>
          </div>
        </div>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-2 gap-6">
        {/* Left: QB Invoice */}
        <div className="text-sm space-y-1.5">
          <p className="text-xs uppercase tracking-widest text-blue/70 font-medium mb-2">QB Invoice</p>
          <Row label="Invoice #" value={match.docNumber || match.qbInvoiceId} />
          <Row label="Customer" value={match.customerName} />
          <Row label="Email" value={match.customerEmail} />
          <Row label="Amount" value={formatCurrency(match.amount)} bold />
          <Row label="Balance" value={formatCurrency(match.balance)} />
          <Row label="Invoice Date" value={fmtDate(match.invoiceDate)} />
          <Row label="Due Date" value={fmtDate(match.dueDate)} />
          {match.lineItems.length > 0 && (
            <div className="mt-2">
              <p className="text-neutral-400 text-xs">Line items:</p>
              {match.lineItems.map((li, i) => (
                <p key={i} className="text-xs text-neutral-600 pl-2">{li}</p>
              ))}
            </div>
          )}
        </div>

        {/* Right: Our Order */}
        <div className="text-sm space-y-1.5">
          {match.matchedOrderId ? (
            <>
              <p className="text-xs uppercase tracking-widest text-lavender font-medium mb-2">Our Order</p>
              <Row label="Order #" value={match.matchedOrderNumber} />
              <Row label="Client" value={match.matchedClientName} />
              <Row label="Order Total" value={match.matchedOrderTotal !== null ? formatCurrency(match.matchedOrderTotal) : null} bold />
              <Row label="Order Date" value={fmtDate(match.matchedOrderDate)} />
              <Row label="Production" value={match.matchedOrderStatus?.replace(/_/g, " ").toLowerCase()} />
              <Row label="Invoice Status" value={match.matchedInvoiceStatus?.replace(/_/g, " ").toLowerCase()} />
              {match.matchedOrderNotes && (
                <div className="mt-1">
                  <p className="text-neutral-400 text-xs">Notes:</p>
                  <p className="text-xs text-neutral-600 pl-2">{match.matchedOrderNotes.slice(0, 150)}</p>
                </div>
              )}
              {match.matchedOrderLineItems.length > 0 && (
                <div className="mt-1">
                  <p className="text-neutral-400 text-xs">Line items:</p>
                  {match.matchedOrderLineItems.map((li, i) => (
                    <p key={i} className="text-xs text-neutral-600 pl-2">{li}</p>
                  ))}
                </div>
              )}
              {/* Match quality indicators */}
              <div className="mt-2 pt-2 border-t border-neutral-100 space-y-1">
                {match.amountDiff !== null && (
                  <p className={`text-xs ${match.amountDiff < 1 ? "text-status-success" : match.amountDiff < 50 ? "text-status-warning" : "text-status-error"}`}>
                    Amount diff: {match.amountDiff < 1 ? "exact match" : `$${match.amountDiff.toFixed(2)} off`}
                  </p>
                )}
                {match.dateDiffDays !== null && (
                  <p className={`text-xs ${match.dateDiffDays < 30 ? "text-status-success" : match.dateDiffDays < 90 ? "text-status-warning" : "text-status-error"}`}>
                    Date diff: {match.dateDiffDays} days apart
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="text-neutral-400 text-xs italic">No matching order found</p>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string | null | undefined; bold?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-neutral-400">{label}</span>
      <span className={bold ? "font-medium text-navy" : "text-neutral-700"}>{value || "—"}</span>
    </div>
  );
}

interface QBConnection {
  id: string;
  realmId: string;
  label: string | null;
  isPrimary: boolean;
  readOnly: boolean;
  active: boolean;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
  createdAt: string;
  updatedAt: string;
}

function QuickbooksConnectionsCard() {
  const [conns, setConns] = useState<QBConnection[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/integrations/quickbooks/connections")
      .then((r) => r.json())
      .then((d) => setConns(d.connections));
  }, []);

  async function patch(id: string, body: Record<string, unknown>) {
    setBusy(id);
    await fetch(`/api/integrations/quickbooks/connections/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const r = await fetch("/api/integrations/quickbooks/connections");
    const d = await r.json();
    setConns(d.connections);
    setBusy(null);
  }

  async function disconnect(id: string) {
    if (!confirm("Deactivate this connection? Existing invoices stay linked.")) return;
    setBusy(id);
    await fetch(`/api/integrations/quickbooks/connections/${id}`, {
      method: "DELETE",
    });
    const r = await fetch("/api/integrations/quickbooks/connections");
    const d = await r.json();
    setConns(d.connections);
    setBusy(null);
  }

  if (conns === null) return null;

  return (
    <div className="bg-white border border-neutral-200 rounded-sm p-6 mb-8">
      <h2 className="text-lg mb-4 pb-3 border-b border-lavender/30">
        QuickBooks Connections
      </h2>
      <p className="text-sm text-neutral-500 mb-4">
        Each row is one QuickBooks company. <span className="font-medium">Primary</span> = where new invoices are created.{" "}
        <span className="font-medium">Read-only</span> = we sync FROM it but never write TO it. Disconnect old companies once their invoices are all paid.
      </p>

      {conns.length === 0 ? (
        <p className="text-sm text-neutral-400">No connections yet. Connect a company to get started.</p>
      ) : (
        <div className="space-y-3 mb-4">
          {conns.map((c) => (
            <div
              key={c.id}
              className={`border rounded-sm p-4 ${c.active ? "border-neutral-200 bg-white" : "border-neutral-100 bg-neutral-50 opacity-60"}`}
            >
              <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                <div>
                  <p className="text-sm font-medium text-navy">
                    {c.label || `Realm ${c.realmId}`}
                  </p>
                  <p className="text-xs text-neutral-400 font-mono">
                    realmId {c.realmId}
                  </p>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {c.isPrimary && <Badge variant="success">Primary (writes here)</Badge>}
                  {c.readOnly && <Badge variant="warning">Read-only</Badge>}
                  {!c.active && <Badge variant="error">Inactive</Badge>}
                </div>
              </div>

              {c.active && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {!c.isPrimary && !c.readOnly && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => patch(c.id, { isPrimary: true })}
                      disabled={busy === c.id}
                    >
                      Make primary
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => patch(c.id, { readOnly: !c.readOnly })}
                    disabled={busy === c.id}
                  >
                    {c.readOnly ? "Allow writes" : "Mark read-only"}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => disconnect(c.id)}
                    disabled={busy === c.id}
                  >
                    Disconnect
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <a
        href="/api/integrations/quickbooks"
        className="inline-block text-sm text-blue hover:underline"
      >
        + Connect a QuickBooks company
      </a>
    </div>
  );
}
