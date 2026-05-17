"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatCurrency, formatDate } from "@/lib/utils";

interface MfgActivity {
  id: string;
  eventType: string;
  user: string;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  order: { id: string; orderNumber: string; dealName: string | null } | null;
}

interface DashboardData {
  summary: {
    inProduction: number;
    pendingInvoices: number;
    unpaidTotal: number;
    ytdTotal: number;
    ytdCollected: number;
    ytdNewRevenue: number;
    ytdRecurringRevenue: number;
  };
  waitingOnClient: Array<{
    id: string;
    orderNumber: string;
    clientName: string;
    clientId: string;
    actionType: string | null;
    daysSince: number;
    followupCount: number;
    nextFollowup: string | null;
    isOverdue: boolean;
  }>;
  actionItems: Array<{
    type: "SELLOUT_CHECKIN" | "UNPAID_DELIVERED";
    orderId: string;
    orderNumber: string;
    dealName: string | null;
    clientName: string;
    clientId: string;
    daysSinceDelivery: number;
  }>;
  needsAttention: {
    overdueInvoices: number;
    noManufacturer: number;
  };
  recentActivity: Array<{
    id: string;
    action: string;
    user: string;
    orderNumber: string | null;
    clientName: string | null;
    createdAt: string;
  }>;
}

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);
  const [showActionItems, setShowActionItems] = useState(false);
  const [mfgActivity, setMfgActivity] = useState<MfgActivity[]>([]);

  useEffect(() => {
    fetch("/api/dashboard").then((r) => r.json()).then(setData);
    fetch("/api/dashboard/manufacturer-activity?limit=10")
      .then((r) => r.json())
      .then(setMfgActivity)
      .catch(() => {});
  }, []);

  async function syncQB() {
    setSyncing(true);
    setSyncResult(null);
    const res = await fetch("/api/integrations/quickbooks/sync", { method: "POST" });
    if (res.ok) {
      const result = await res.json();
      setSyncResult(result.summary);
      // Refresh dashboard data
      fetch("/api/dashboard").then((r) => r.json()).then(setData);
    } else {
      const err = await res.json();
      setSyncResult(`Error: ${err.error}`);
    }
    setSyncing(false);
  }

  if (!data) return <p className="text-neutral-400">Loading...</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl">Dashboard</h1>
        <Button variant="secondary" onClick={syncQB} disabled={syncing}>
          {syncing ? "Syncing QB..." : "Sync QuickBooks"}
        </Button>
      </div>
      {syncResult && (
        <div className="mb-6 p-3 bg-periwinkle-50 text-sm text-navy rounded-sm border border-periwinkle/30">
          {syncResult}
        </div>
      )}

      {/* Action Items — collapsible, starts collapsed */}
      {data.actionItems.length > 0 && (
        <div className="mb-8 border border-neutral-200 rounded-sm bg-white p-5">
          <button
            onClick={() => setShowActionItems(!showActionItems)}
            className="flex items-center gap-2 w-full text-left"
          >
            <span className="text-xs text-neutral-400">{showActionItems ? "▼" : "▶"}</span>
            <span className="text-xs uppercase tracking-widest text-neutral-400">
              Action Items <span className="font-mono">({data.actionItems.length})</span>
            </span>
          </button>
          {showActionItems && <div className="space-y-2 mt-3">
            {data.actionItems.map((item) => (
              <div
                key={`${item.type}-${item.orderId}`}
                className="flex items-center justify-between p-3 border border-neutral-100 rounded-sm hover:bg-lavender-50/30 transition-colors"
              >
                <a href={`/orders/${item.orderId}`} className="flex-1 no-underline">
                  <div className="flex items-center gap-2 mb-0.5">
                    <Badge variant={item.type === "UNPAID_DELIVERED" ? "error" : "warning"}>
                      {item.type === "UNPAID_DELIVERED" ? "Unpaid" : "Check In"}
                    </Badge>
                    <span className="text-sm font-medium text-navy">
                      {item.type === "UNPAID_DELIVERED"
                        ? `Follow up on payment for ${item.dealName || item.orderNumber}`
                        : `Check in on how ${item.dealName || item.orderNumber} is selling`}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400">
                    {item.clientName} — {item.daysSinceDelivery} days since delivery
                  </p>
                </a>
                {item.type === "SELLOUT_CHECKIN" && (
                  <button
                    onClick={async (e) => {
                      e.preventDefault();
                      await fetch(`/api/orders/${item.orderId}`, {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ lastCheckinDate: new Date().toISOString() }),
                      });
                      fetch("/api/dashboard").then((r) => r.json()).then(setData);
                    }}
                    className="ml-3 text-xs text-neutral-400 hover:text-navy border border-neutral-200 rounded-sm px-2 py-1 hover:bg-lavender-50 transition-colors"
                  >
                    Done
                  </button>
                )}
              </div>
            ))}
          </div>}
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-5 mb-10">
        <SummaryCard label="In Production" value={String(data.summary.inProduction)} />
        <SummaryCard label="Pending Invoices" value={String(data.summary.pendingInvoices)} />
        <SummaryCard label="Unpaid Total" value={formatCurrency(data.summary.unpaidTotal)} />
        {/* YTD card is denser than the others — give it full width on phone */}
        <div className="col-span-2 sm:col-span-3 lg:col-span-1 bg-white border border-periwinkle/30 rounded-sm p-4 sm:p-6 hover:border-periwinkle/60 transition-colors">
          <p className="text-xs uppercase tracking-widest text-blue/70 mb-2">YTD Revenue</p>
          <p className="text-2xl font-serif text-navy">{formatCurrency(data.summary.ytdTotal)}</p>
          <div className="mt-2 pt-2 border-t border-neutral-100">
            <div className="flex justify-between gap-3 text-xs">
              <span className="text-status-success">Collected</span>
              <span className="font-mono text-status-success">{formatCurrency(data.summary.ytdCollected)}</span>
            </div>
            <div className="flex justify-between gap-3 text-xs mt-1">
              <span className="text-status-warning">Outstanding</span>
              <span className="font-mono text-status-warning">{formatCurrency(data.summary.ytdTotal - data.summary.ytdCollected)}</span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-neutral-100">
            <div className="flex justify-between gap-3 text-xs">
              <span className="text-navy">Recurring clients</span>
              <span className="font-mono text-navy">{formatCurrency(data.summary.ytdRecurringRevenue)}</span>
            </div>
            <div className="flex justify-between gap-3 text-xs mt-1">
              <span className="text-blue">New clients</span>
              <span className="font-mono text-blue">{formatCurrency(data.summary.ytdNewRevenue)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
        {/* Waiting on Client */}
        <Panel title="Waiting on Client">
          {data.waitingOnClient.length === 0 ? (
            <p className="text-sm text-neutral-400">No orders waiting.</p>
          ) : (
            <div className="space-y-3">
              {data.waitingOnClient.map((item) => (
                <a
                  key={item.id}
                  href={`/orders/${item.id}`}
                  className="block p-3 border border-neutral-100 rounded-sm hover:bg-lavender-50/50 transition-colors no-underline"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium font-mono">{item.orderNumber}</span>
                    {item.isOverdue && <Badge variant="error">Overdue</Badge>}
                  </div>
                  <p className="text-sm text-neutral-600">{item.clientName}</p>
                  <div className="flex items-center gap-3 mt-1 text-xs text-neutral-400">
                    <span>{item.actionType?.replace(/_/g, " ").toLowerCase()}</span>
                    <span>{item.daysSince}d waiting</span>
                    <span>{item.followupCount} follow-ups</span>
                  </div>
                </a>
              ))}
            </div>
          )}
        </Panel>

        {/* Needs Attention */}
        <Panel title="Needs Attention">
          {data.needsAttention.overdueInvoices === 0 && data.needsAttention.noManufacturer === 0 ? (
            <p className="text-sm text-neutral-400">All caught up.</p>
          ) : (
            <div className="space-y-3">
              {data.needsAttention.overdueInvoices > 0 && (
                <div className="flex items-center justify-between p-3 border border-status-error/20 bg-red-50/50 rounded-sm">
                  <span className="text-sm">Overdue invoices (30+ days)</span>
                  <Badge variant="error">{data.needsAttention.overdueInvoices}</Badge>
                </div>
              )}
              {data.needsAttention.noManufacturer > 0 && (
                <div className="flex items-center justify-between p-3 border border-status-warning/20 bg-amber-50/50 rounded-sm">
                  <span className="text-sm">Orders without manufacturer</span>
                  <Badge variant="warning">{data.needsAttention.noManufacturer}</Badge>
                </div>
              )}
            </div>
          )}
        </Panel>

        {/* Manufacturer Updates — red-flagged */}
        {mfgActivity.length > 0 && (
          <div className="lg:col-span-2">
            <div className="bg-white border border-status-error/30 rounded-sm p-6">
              <h2 className="text-lg mb-4 pb-3 border-b border-status-error/20 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-status-error inline-block" />
                Manufacturer Updates
              </h2>
              <div className="space-y-2">
                {mfgActivity.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-3 text-sm py-1.5 border-l-2 border-status-error pl-3"
                  >
                    <span className="text-neutral-400 text-xs whitespace-nowrap mt-0.5">
                      {formatDate(item.createdAt)}
                    </span>
                    <Badge variant="error">Mfg</Badge>
                    <span className="text-neutral-600 flex-1">
                      {item.order && (
                        <a
                          href={`/orders/${item.order.id}`}
                          className="font-mono text-xs text-blue hover:underline mr-2"
                        >
                          {item.order.orderNumber}
                        </a>
                      )}
                      {item.action}
                    </span>
                    <span className="text-xs text-neutral-400">
                      {item.metadata?.manufacturerName
                        ? `${item.user} (${item.metadata.manufacturerName})`
                        : item.user}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Recent Activity */}
        <div className="lg:col-span-2">
          <Panel title="Recent Activity">
            {data.recentActivity.length === 0 ? (
              <p className="text-sm text-neutral-400">No activity yet.</p>
            ) : (
              <div className="space-y-2">
                {data.recentActivity.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 text-sm py-1">
                    <span className="text-neutral-400 text-xs whitespace-nowrap mt-0.5">
                      {formatDate(item.createdAt)}
                    </span>
                    <span className="text-neutral-600 flex-1">
                      {item.orderNumber && (
                        <span className="font-mono text-xs text-neutral-400 mr-2">{item.orderNumber}</span>
                      )}
                      {item.action}
                    </span>
                    {item.clientName && (
                      <span className="text-xs text-neutral-400">{item.clientName}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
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

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-neutral-200 rounded-sm p-6">
      <h2 className="text-lg mb-4 pb-3 border-b border-lavender/30">{title}</h2>
      {children}
    </div>
  );
}
