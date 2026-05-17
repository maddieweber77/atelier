"use client";

import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { formatCurrency } from "@/lib/utils";

// Match palette to existing app — navy/lavender/periwinkle.
const COLOR_NAVY = "#1a1a3e";
const COLOR_BLUE = "#4a5fb8";
const COLOR_PERIWINKLE = "#c7c8e0";
const COLOR_SUCCESS = "#5b8a5a";
const COLOR_WARNING = "#c19a3c";
const COLOR_ERROR = "#b25555";
const COLOR_NEUTRAL = "#9ca3af";

type Snapshot = {
  range: { from: string; to: string };
  priorRange: { from: string; to: string };
  kpis: {
    revenue: number;
    revenueGrowthPct: number | null;
    aov: number;
    aovGrowthPct: number | null;
    medianOrderValue: number;
    avgDaysToPay: number;
    daysToPayOutliers: number;
    daysToPaySampleSize: number;
    uniqueClients: number;
    clientCountDelta: number;
  };
  revenueByMonth: Array<{ month: string; revenue: number; count: number }>;
  revenueByMonthPaid: Array<{ month: string; revenue: number; count: number }>;
  monthlyMetrics: Array<{
    month: string;
    revenue: number;
    orderCount: number;
    uniqueClients: number;
    aov: number;
    revenuePerClient: number;
    clients: Array<{ clientId: string; clientName: string; revenue: number }>;
  }>;
  topClients: Array<{
    clientId: string;
    clientName: string;
    totalRevenue: number;
    orderCount: number;
    recentOrders: Array<{
      orderNumber: string;
      date: string | null;
      total: number;
      productTypes: string[];
    }>;
  }>;
  productMix: {
    typeBreadth: { oneType: number; twoTypes: number; threePlusTypes: number };
    perType: Array<{ type: string; count: number }>;
  };
  reorderCadence: {
    sampleSize: number;
    median: number;
    histogram: Array<{ label: string; count: number }>;
  };
  paymentTiming: {
    sampleSize: number;
    median: number;
    histogram: Array<{ label: string; count: number }>;
    outlierCount: number;
  };
  receivablesAging: Array<{
    bucket: string;
    amount: number;
    count: number;
    invoices: Array<{
      orderId: string;
      orderNumber: string;
      invoiceNumber: string | null;
      clientName: string;
      amount: number;
      daysOverdue: number;
    }>;
  }>;
  clientRetention: {
    eligibleClients: number;
    reorderedEver: number;
    pctReorderedEver: number;
    reorderedWithin90: number;
    reorderedWithin180: number;
    reorderedWithin365: number;
    orderCountDistribution: Array<{
      label: string;
      count: number;
      clients: Array<{
        clientId: string;
        clientName: string;
        orderCount: number;
        lastOrderDate: string | null;
      }>;
    }>;
  };
  sampleConversion: {
    totalSamples: number;
    clientsWithSample: number;
    clientsWithSampleAndOrder: number;
    conversionRate: number;
    medianDaysFromSampleToOrder: number;
    notConvertedClients: Array<{
      clientId: string;
      clientName: string;
      lastSampleDate: string | null;
    }>;
  };
  seasonality: Array<{ month: number; orderCount: number }>;
  manufacturerPerf: Array<{
    manufacturerId: string;
    manufacturerName: string;
    avgDays: number;
    orderCount: number;
  }>;
};

// Preset date ranges
const PRESETS = [
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "6 months", days: 180 },
  { label: "12 months", days: 365 },
  { label: "All time", days: 3650 },
] as const;

function defaultRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 365);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

export default function AnalyticsPage() {
  const [range, setRange] = useState(defaultRange);
  const [data, setData] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/analytics/snapshot?from=${range.from}&to=${range.to}`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [range]);

  function applyPreset(days: number) {
    const to = new Date();
    const from = new Date();
    from.setDate(from.getDate() - days);
    setRange({
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
    });
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6 sm:mb-8 flex-wrap gap-3">
        <h1 className="text-2xl sm:text-3xl">Analytics</h1>
      </div>

      {/* Date range controls */}
      <div className="bg-white border border-neutral-200 rounded-sm p-4 mb-6 flex items-center gap-3 flex-wrap">
        <span className="text-xs uppercase tracking-widest text-neutral-400">
          Date range
        </span>
        <div className="flex gap-1 flex-wrap">
          {PRESETS.map((p) => (
            <button
              key={p.days}
              type="button"
              onClick={() => applyPreset(p.days)}
              className="text-xs px-2.5 py-1 border border-neutral-200 rounded-sm hover:bg-lavender-50 transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 ml-auto flex-wrap">
          <input
            type="date"
            value={range.from}
            onChange={(e) => setRange({ ...range, from: e.target.value })}
            className="text-xs px-2 py-1 border border-neutral-300 rounded-sm"
          />
          <span className="text-xs text-neutral-400">to</span>
          <input
            type="date"
            value={range.to}
            onChange={(e) => setRange({ ...range, to: e.target.value })}
            className="text-xs px-2 py-1 border border-neutral-300 rounded-sm"
          />
        </div>
      </div>

      {loading && !data && (
        <p className="text-neutral-400">Loading analytics...</p>
      )}

      {data && (
        <>
          <KpiStrip kpis={data.kpis} />
          <RevenueChart
            invoiced={data.revenueByMonth}
            paid={data.revenueByMonthPaid}
          />

          {/* Order per the user's spec:
              1. Revenue over time (above, full-width, biggest)
              2. Client retention + Top clients (paired — both "who")
              3. Active clients per month (with hover detail)
              4. Receivables aging
              5. Reorder cadence + Product mix per client
              6. Sample → real order + Seasonality */}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8">
            <ClientRetentionCard data={data.clientRetention} />
            <TopClientsCard clients={data.topClients} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
            <ActiveClientsCard data={data.monthlyMetrics} />
            <ReceivablesCard data={data.receivablesAging} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
            <ReorderCadenceCard data={data.reorderCadence} />
            {/* TODO(maddie): Product Mix per Client card was pulled because
                most order line items have productType=OTHER, which makes
                the chart misleading (looks like the business sells only
                pajamas + "other"). Bring it back once line-item
                productType is being filled in consistently. The
                ProductMixCard component is still defined below; just
                re-add it to this grid when ready. The route also still
                computes productMix and the type/state stay in sync. */}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
            {/* TODO(maddie): Sample → real order card was pulled because the
                conversion numbers weren't accurate — likely because most
                samples aren't being flagged with isSample=true, or there's
                no consistent way to tie a sample order to the later "real"
                order from the same client. Once samples are reliably
                tagged (or there's a clearer sample-tracking mechanism),
                re-add <SampleFunnelCard data={data.sampleConversion} />
                here. The component, route data, and aggregation function
                are all still in place. */}
            <SeasonalityCard data={data.seasonality} />
          </div>
        </>
      )}
    </div>
  );
}

// ─── KPI Strip ─────────────────────────────────────────────────

function KpiStrip({ kpis }: { kpis: Snapshot["kpis"] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 mb-6 sm:mb-8">
      <Kpi
        label="Revenue"
        value={formatCurrency(kpis.revenue)}
        delta={kpis.revenueGrowthPct}
        suffix="%"
      />
      <Kpi
        label="Avg Order"
        value={formatCurrency(kpis.aov)}
        delta={kpis.aovGrowthPct}
        suffix="%"
      />
      <Kpi
        label="Median Order"
        value={formatCurrency(kpis.medianOrderValue)}
      />
      <Kpi
        label="Median Days to Pay"
        value={`${Math.round(kpis.avgDaysToPay)}d`}
        sublabel={`from ship date · n=${kpis.daysToPaySampleSize}${kpis.daysToPayOutliers > 0 ? ` · ${kpis.daysToPayOutliers} outliers excluded` : ""}`}
      />
      <Kpi
        label="Clients"
        value={String(kpis.uniqueClients)}
        delta={kpis.clientCountDelta}
        suffix=""
      />
    </div>
  );
}

function Kpi({
  label,
  value,
  delta,
  suffix,
  sublabel,
}: {
  label: string;
  value: string;
  delta?: number | null;
  suffix?: string;
  sublabel?: string;
}) {
  const showDelta = delta !== undefined && delta !== null;
  const positive = showDelta && (delta as number) >= 0;
  return (
    <div className="bg-white border border-neutral-200 rounded-sm p-4">
      <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">
        {label}
      </p>
      <p className="text-xl sm:text-2xl font-serif text-navy">{value}</p>
      {showDelta && (
        <p
          className={`text-xs mt-1 ${positive ? "text-status-success" : "text-status-error"}`}
        >
          {positive ? "▲" : "▼"} {Math.abs(delta as number).toFixed(1)}
          {suffix} vs prior
        </p>
      )}
      {sublabel && (
        <p className="text-[10px] text-neutral-400 mt-1">{sublabel}</p>
      )}
    </div>
  );
}

// ─── Revenue Chart ─────────────────────────────────────────────

function RevenueChart({
  invoiced,
  paid,
}: {
  invoiced: Snapshot["revenueByMonth"];
  paid: Snapshot["revenueByMonth"];
}) {
  const [basis, setBasis] = useState<"invoiced" | "paid">("invoiced");
  const series = basis === "invoiced" ? invoiced : paid;

  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-medium text-navy">Revenue over time</h2>
        <div className="flex gap-1">
          <Tab active={basis === "invoiced"} onClick={() => setBasis("invoiced")}>
            Invoiced
          </Tab>
          <Tab active={basis === "paid"} onClick={() => setBasis("paid")}>
            Collected
          </Tab>
        </div>
      </CardHeader>
      {series.length === 0 ? (
        <Empty />
      ) : (
        <div className="h-64 sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series}>
              <defs>
                <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLOR_BLUE} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={COLOR_BLUE} stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke={COLOR_NEUTRAL} />
              <YAxis
                tick={{ fontSize: 11 }}
                stroke={COLOR_NEUTRAL}
                tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
              />
              <Tooltip
                formatter={(v) => formatCurrency(Number(v) || 0)}
                contentStyle={{ fontSize: 12 }}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke={COLOR_BLUE}
                fill="url(#revFill)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}


// ─── Active clients per month ─────────────────────────────────

function ActiveClientsCard({
  data,
}: {
  data: Snapshot["monthlyMetrics"];
}) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-medium text-navy">Active clients per month</h2>
        <span className="text-xs text-neutral-400">hover for client list</span>
      </CardHeader>
      <p className="text-[11px] text-neutral-400 mb-3">
        Unique billed clients per month, ≥$3,000 orders only.
      </p>
      {data.length === 0 ? (
        <Empty />
      ) : (
        <div className="h-56 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef" />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11 }}
                stroke={COLOR_NEUTRAL}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                stroke={COLOR_NEUTRAL}
                allowDecimals={false}
              />
              <Tooltip content={<ActiveClientsTooltip />} />
              <Bar dataKey="uniqueClients" fill={COLOR_PERIWINKLE} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

function ActiveClientsTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: Snapshot["monthlyMetrics"][number] }>;
}) {
  if (!active || !payload || !payload[0]) return null;
  const m = payload[0].payload;
  return (
    <div className="bg-white border border-neutral-200 rounded-sm shadow-lg p-3 max-w-xs text-xs">
      <p className="font-medium text-navy mb-1">{m.month}</p>
      <p className="text-neutral-500 mb-2">
        {m.uniqueClients} client{m.uniqueClients === 1 ? "" : "s"} ·{" "}
        {formatCurrency(m.revenue)}
      </p>
      {m.clients.length > 0 && (
        <div className="space-y-0.5 max-h-60 overflow-y-auto border-t border-neutral-100 pt-2">
          {m.clients.slice(0, 15).map((c) => (
            <div
              key={c.clientId}
              className="flex justify-between gap-2 py-0.5"
            >
              <span className="text-neutral-600 truncate flex-1">
                {c.clientName}
              </span>
              <span className="font-mono text-neutral-600 whitespace-nowrap">
                {formatCurrency(c.revenue)}
              </span>
            </div>
          ))}
          {m.clients.length > 15 && (
            <p className="text-neutral-400 italic pt-1">
              + {m.clients.length - 15} more
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Top Clients ───────────────────────────────────────────────

function TopClientsCard({ clients }: { clients: Snapshot["topClients"] }) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-medium text-navy">Top 10 clients</h2>
        <span className="text-xs text-neutral-400">hover for order history</span>
      </CardHeader>
      {clients.length === 0 ? (
        <Empty />
      ) : (
        <div className="h-64 sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={clients} layout="vertical" margin={{ left: 100 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fontSize: 11 }}
                stroke={COLOR_NEUTRAL}
                tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
              />
              <YAxis
                type="category"
                dataKey="clientName"
                tick={{ fontSize: 11 }}
                stroke={COLOR_NEUTRAL}
                width={100}
              />
              <Tooltip content={<TopClientTooltip />} />
              <Bar dataKey="totalRevenue" fill={COLOR_NAVY} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

function TopClientTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: Snapshot["topClients"][number] }>;
}) {
  if (!active || !payload || !payload[0]) return null;
  const c = payload[0].payload;
  const PRODUCT_LABELS: Record<string, string> = {
    PAJAMAS: "PJs",
    SWEATER: "Sweaters",
    POLO: "Polos",
    DRESS: "Dresses",
    ROBE: "Robes",
    OTHER: "Other",
  };
  return (
    <div className="bg-white border border-neutral-200 rounded-sm shadow-lg p-3 max-w-sm text-xs">
      <p className="font-medium text-navy mb-1">{c.clientName}</p>
      <p className="text-neutral-500 mb-2">
        {formatCurrency(c.totalRevenue)} · {c.orderCount} order
        {c.orderCount === 1 ? "" : "s"} in period
      </p>
      {c.recentOrders.length > 0 && (
        <div className="space-y-1 max-h-60 overflow-y-auto border-t border-neutral-100 pt-2">
          <p className="text-[10px] uppercase tracking-widest text-neutral-400 mb-1">
            Recent orders
          </p>
          {c.recentOrders.map((o) => (
            <div
              key={o.orderNumber}
              className="flex justify-between gap-2 py-0.5"
            >
              <span className="font-mono text-neutral-500 w-20 shrink-0">
                {o.date
                  ? new Date(o.date).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "2-digit",
                    })
                  : "—"}
              </span>
              <span className="text-neutral-600 truncate flex-1">
                {o.productTypes
                  .map((t) => PRODUCT_LABELS[t] ?? t)
                  .join(", ") || o.orderNumber}
              </span>
              <span className="font-mono text-neutral-600 whitespace-nowrap">
                {formatCurrency(o.total)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Reorder Cadence ───────────────────────────────────────────

function ReorderCadenceCard({ data }: { data: Snapshot["reorderCadence"] }) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-medium text-navy">Reorder cadence</h2>
        <span className="text-xs text-neutral-400">
          median {Math.round(data.median)} days · n={data.sampleSize}
        </span>
      </CardHeader>
      {data.sampleSize === 0 ? (
        <Empty hint="Need at least 2 orders from the same client" />
      ) : (
        <Histogram histogram={data.histogram} color={COLOR_PERIWINKLE} />
      )}
    </Card>
  );
}

// ─── Client Retention ──────────────────────────────────────────

function ClientRetentionCard({
  data,
}: {
  data: Snapshot["clientRetention"];
}) {
  const total = data.orderCountDistribution.reduce((s, b) => s + b.count, 0);
  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-medium text-navy">Client retention</h2>
        <span className="text-xs text-neutral-400">
          % who reorder after first order
        </span>
      </CardHeader>

      {data.eligibleClients === 0 ? (
        <Empty hint="No clients with delivery 6+ months ago yet" />
      ) : (
        <>
          {/* Headline */}
          <div className="mb-5">
            <p className="text-3xl font-serif text-navy mb-1">
              {Math.round(data.pctReorderedEver)}%
            </p>
            <p className="text-xs text-neutral-500">
              of mature clients have reordered
              <span className="text-neutral-400 ml-1">
                ({data.reorderedEver} of {data.eligibleClients})
              </span>
            </p>
            <p className="text-[11px] text-neutral-400 mt-1">
              Mature = first order delivered 6+ months ago. Newer clients
              haven&apos;t had time to sell through and come back.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 mb-5">
            <RetentionStat
              label="Within 3 mo"
              num={data.reorderedWithin90}
              denom={data.eligibleClients}
            />
            <RetentionStat
              label="Within 6 mo"
              num={data.reorderedWithin180}
              denom={data.eligibleClients}
            />
            <RetentionStat
              label="Within 1 yr"
              num={data.reorderedWithin365}
              denom={data.eligibleClients}
            />
          </div>

          {/* Order count distribution — click bucket to reveal clients */}
          {total > 0 && (
            <div>
              <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">
                Orders per client (click to see)
              </p>
              <div className="space-y-1.5">
                {data.orderCountDistribution.map((b) => (
                  <RetentionBucketRow
                    key={b.label}
                    bucket={b}
                    total={total}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function RetentionBucketRow({
  bucket,
  total,
}: {
  bucket: Snapshot["clientRetention"]["orderCountDistribution"][number];
  total: number;
}) {
  const [open, setOpen] = useState(false);
  const pct = total === 0 ? 0 : (bucket.count / total) * 100;
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2 text-xs hover:bg-lavender-50/50 rounded-sm px-1 py-0.5 transition-colors"
        aria-expanded={open}
      >
        <span className="w-8 text-neutral-500 font-mono text-left">
          {open ? "▼" : "▶"} {bucket.label}
        </span>
        <div className="flex-1 h-2 bg-neutral-100 rounded-sm overflow-hidden">
          <div
            className="h-full bg-blue/70"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-neutral-500 font-mono w-16 text-right">
          {bucket.count} ({Math.round(pct)}%)
        </span>
      </button>

      {open && bucket.clients.length > 0 && (
        <div className="mt-1 ml-9 mb-2 border-l border-neutral-200 pl-3 space-y-1">
          {bucket.clients.map((c) => (
            <a
              key={c.clientId}
              href={`/clients/${c.clientId}`}
              className="flex items-center justify-between gap-2 text-xs py-0.5 hover:bg-lavender-50/40 rounded-sm px-1 no-underline transition-colors"
            >
              <span className="text-navy truncate flex-1">{c.clientName}</span>
              <span className="text-neutral-400 font-mono whitespace-nowrap">
                {c.lastOrderDate
                  ? new Date(c.lastOrderDate).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : "—"}
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function RetentionStat({
  label,
  num,
  denom,
}: {
  label: string;
  num: number;
  denom: number;
}) {
  const pct = denom === 0 ? 0 : (num / denom) * 100;
  return (
    <div className="text-center p-3 border border-neutral-100 rounded-sm">
      <p className="text-xs text-neutral-400 mb-1">{label}</p>
      <p className="text-lg font-serif text-navy">
        {denom === 0 ? "—" : `${Math.round(pct)}%`}
      </p>
      <p className="text-[10px] text-neutral-400">
        {num}/{denom}
      </p>
    </div>
  );
}

// ─── Receivables Aging ─────────────────────────────────────────

function ReceivablesCard({
  data,
}: {
  data: Snapshot["receivablesAging"];
}) {
  const total = data.reduce((s, b) => s + b.amount, 0);
  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-medium text-navy">Receivables aging</h2>
        <span className="text-xs text-neutral-400">
          {formatCurrency(total)} outstanding
        </span>
      </CardHeader>
      <p className="text-[11px] text-neutral-400 mb-3">
        Days since shipped (or delivered, if applicable). Only counts orders
        in those stages.
      </p>
      {total === 0 ? (
        <Empty hint="No unpaid shipped/delivered orders 🎉" />
      ) : (
        <div className="h-56 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef" />
              <XAxis
                dataKey="bucket"
                tick={{ fontSize: 11 }}
                stroke={COLOR_NEUTRAL}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                stroke={COLOR_NEUTRAL}
                tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
              />
              <Tooltip content={<ReceivablesTooltip />} />
              <Bar dataKey="amount">
                {data.map((d, i) => {
                  const colors = [
                    COLOR_SUCCESS,
                    COLOR_PERIWINKLE,
                    COLOR_WARNING,
                    COLOR_ERROR,
                  ];
                  return <Cell key={i} fill={colors[i] ?? COLOR_NEUTRAL} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

// Custom tooltip for receivables aging — shows the invoice list for the
// hovered bucket so the user can see WHO hasn't paid, not just the bucket total.
function ReceivablesTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: Snapshot["receivablesAging"][number] }>;
}) {
  if (!active || !payload || !payload[0]) return null;
  const bucket = payload[0].payload;
  return (
    <div className="bg-white border border-neutral-200 rounded-sm shadow-lg p-3 max-w-xs text-xs">
      <p className="font-medium text-navy mb-1">{bucket.bucket} days</p>
      <p className="text-neutral-500 mb-2">
        {formatCurrency(bucket.amount)} · {bucket.count} invoice
        {bucket.count === 1 ? "" : "s"}
      </p>
      {bucket.invoices.length > 0 && (
        <div className="space-y-1 max-h-60 overflow-y-auto">
          {bucket.invoices.slice(0, 12).map((inv) => (
            <div key={inv.orderId} className="flex justify-between gap-2 py-0.5">
              <span className="truncate flex-1">
                <span className="text-neutral-600">{inv.clientName}</span>
                <span className="text-neutral-400 ml-1 font-mono">
                  {inv.orderNumber}
                </span>
              </span>
              <span className="font-mono text-neutral-600 whitespace-nowrap">
                {formatCurrency(inv.amount)}
              </span>
            </div>
          ))}
          {bucket.invoices.length > 12 && (
            <p className="text-neutral-400 italic pt-1 border-t border-neutral-100">
              + {bucket.invoices.length - 12} more
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Sample Conversion ─────────────────────────────────────────

function SampleFunnelCard({
  data,
}: {
  data: Snapshot["sampleConversion"];
}) {
  const [showList, setShowList] = useState(false);

  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-medium text-navy">Sample → real order</h2>
        <span className="text-xs text-neutral-400">
          {data.clientsWithSample} sampled
        </span>
      </CardHeader>

      {data.clientsWithSample === 0 ? (
        <Empty hint="No clients have received samples yet" />
      ) : (
        <>
          {/* Headline conversion rate */}
          <div className="mb-5">
            <p className="text-3xl font-serif text-navy mb-1">
              {Math.round(data.conversionRate)}%
            </p>
            <p className="text-xs text-neutral-500">
              of sampled clients placed a real order
              <span className="text-neutral-400 ml-1">
                ({data.clientsWithSampleAndOrder} of {data.clientsWithSample})
              </span>
            </p>
          </div>

          {/* Two side-by-side stats */}
          <div className="grid grid-cols-2 gap-3 mb-5">
            <div className="text-center p-3 border border-neutral-100 rounded-sm">
              <p className="text-xs text-neutral-400 mb-1">Median time to convert</p>
              <p className="text-lg font-serif text-navy">
                {data.medianDaysFromSampleToOrder > 0
                  ? `${Math.round(data.medianDaysFromSampleToOrder)}d`
                  : "—"}
              </p>
            </div>
            <div className="text-center p-3 border border-neutral-100 rounded-sm">
              <p className="text-xs text-neutral-400 mb-1">Haven&apos;t converted</p>
              <p className="text-lg font-serif text-status-warning">
                {data.notConvertedClients.length}
              </p>
            </div>
          </div>

          {/* Actionable list — clients who sampled but never ordered */}
          {data.notConvertedClients.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowList((v) => !v)}
                className="text-xs uppercase tracking-widest text-neutral-400 hover:text-navy transition-colors flex items-center gap-1"
                aria-expanded={showList}
              >
                {showList ? "▼" : "▶"} Sampled but no order yet ({data.notConvertedClients.length})
              </button>
              {showList && (
                <div className="mt-2 border-l border-neutral-200 pl-3 space-y-1 max-h-64 overflow-y-auto">
                  {data.notConvertedClients.map((c) => (
                    <a
                      key={c.clientId}
                      href={`/clients/${c.clientId}`}
                      className="flex items-center justify-between gap-2 text-xs py-0.5 hover:bg-lavender-50/40 rounded-sm px-1 no-underline transition-colors"
                    >
                      <span className="text-navy truncate flex-1">{c.clientName}</span>
                      <span className="text-neutral-400 font-mono whitespace-nowrap">
                        {c.lastSampleDate
                          ? new Date(c.lastSampleDate).toLocaleDateString(
                              undefined,
                              { month: "short", day: "numeric", year: "numeric" },
                            )
                          : "—"}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

// ─── Seasonality ───────────────────────────────────────────────

function SeasonalityCard({ data }: { data: Snapshot["seasonality"] }) {
  const monthLabels = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const decorated = data.map((d) => ({
    ...d,
    label: monthLabels[d.month - 1],
  }));
  const total = data.reduce((s, m) => s + m.orderCount, 0);
  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-medium text-navy">Seasonality</h2>
        <span className="text-xs text-neutral-400">
          orders by calendar month (all time)
        </span>
      </CardHeader>
      {total === 0 ? (
        <Empty />
      ) : (
        <div className="h-56 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={decorated}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11 }}
                stroke={COLOR_NEUTRAL}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                stroke={COLOR_NEUTRAL}
                allowDecimals={false}
              />
              <Tooltip contentStyle={{ fontSize: 12 }} />
              <Bar dataKey="orderCount" fill={COLOR_BLUE} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

// ─── Product Mix per Client ────────────────────────────────────

function ProductMixCard({ data }: { data: Snapshot["productMix"] }) {
  const totalClients =
    data.typeBreadth.oneType +
    data.typeBreadth.twoTypes +
    data.typeBreadth.threePlusTypes;
  const PRODUCT_LABELS: Record<string, string> = {
    PAJAMAS: "Pajamas",
    SWEATER: "Sweaters",
    POLO: "Polos",
    DRESS: "Dresses",
    ROBE: "Robes",
    OTHER: "Other",
  };
  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-medium text-navy">Product mix per client</h2>
        <span className="text-xs text-neutral-400">
          {totalClients} clients
        </span>
      </CardHeader>

      {totalClients === 0 ? (
        <Empty />
      ) : (
        <>
          {/* Breadth: how many product types each client orders */}
          <div className="mb-5">
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">
              How many product types per client
            </p>
            <div className="space-y-1.5">
              {[
                { label: "1 type only", count: data.typeBreadth.oneType, color: "bg-blue/70" },
                { label: "2 types", count: data.typeBreadth.twoTypes, color: "bg-periwinkle" },
                { label: "3+ types", count: data.typeBreadth.threePlusTypes, color: "bg-navy" },
              ].map((b) => {
                const pct = totalClients === 0 ? 0 : (b.count / totalClients) * 100;
                return (
                  <div key={b.label} className="flex items-center gap-2 text-xs">
                    <span className="w-20 text-neutral-500">{b.label}</span>
                    <div className="flex-1 h-2 bg-neutral-100 rounded-sm overflow-hidden">
                      <div className={`h-full ${b.color}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-neutral-500 font-mono w-16 text-right">
                      {b.count} ({Math.round(pct)}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-type popularity */}
          <div>
            <p className="text-xs uppercase tracking-widest text-neutral-400 mb-2">
              Clients per product type
            </p>
            <div className="space-y-1.5">
              {data.perType.map((p) => {
                const pct = totalClients === 0 ? 0 : (p.count / totalClients) * 100;
                return (
                  <div key={p.type} className="flex items-center gap-2 text-xs">
                    <span className="w-20 text-neutral-500">
                      {PRODUCT_LABELS[p.type] ?? p.type}
                    </span>
                    <div className="flex-1 h-2 bg-neutral-100 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-blue/70"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-neutral-500 font-mono w-16 text-right">
                      {p.count} ({Math.round(pct)}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

// ─── Shared bits ───────────────────────────────────────────────

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-white border border-neutral-200 rounded-sm p-4 sm:p-5">
      {children}
    </div>
  );
}

function CardHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
      {children}
    </div>
  );
}

function Tab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-xs px-2 py-1 rounded-sm transition-colors ${
        active
          ? "bg-navy text-white"
          : "bg-white text-neutral-500 hover:text-navy"
      }`}
    >
      {children}
    </button>
  );
}

function Histogram({
  histogram,
  color,
}: {
  histogram: Array<{ label: string; count: number }>;
  color: string;
}) {
  return (
    <div className="h-56 sm:h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={histogram}>
          <CartesianGrid strokeDasharray="3 3" stroke="#eef" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11 }}
            stroke={COLOR_NEUTRAL}
          />
          <YAxis
            tick={{ fontSize: 11 }}
            stroke={COLOR_NEUTRAL}
            allowDecimals={false}
          />
          <Tooltip contentStyle={{ fontSize: 12 }} />
          <Bar dataKey="count" fill={color} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Empty({ hint }: { hint?: string }) {
  return (
    <div className="h-32 flex flex-col items-center justify-center text-center">
      <p className="text-sm text-neutral-400">No data for this period</p>
      {hint && <p className="text-xs text-neutral-300 mt-1">{hint}</p>}
    </div>
  );
}
