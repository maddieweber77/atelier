/**
 * Pure utility functions for the Kanban board view.
 * No React, no side effects — fully testable in isolation.
 */

export interface BoardOrder {
  id: string;
  orderNumber: string;
  dealName: string | null;
  dealOwner: string | null;
  isSample: boolean;
  orderType: string;
  productionStatus: string;
  invoiceStatus: string;
  createdAt: string;
  inProductionDate: string | null;
  actualShipDate: string | null;
  deliveredDate: string | null;
  invoicedDate: string | null;
  estimatedShipDate: string | null;
  specialDeadline: string | null;
  specialDeadlineNote: string | null;
  deliveryDeadline: string | null;
  client: { id: string; name: string };
  manufacturer: { id: string; name: string } | null;
  financials: {
    invoiceTotal: number;
    manufacturerCostTotal: number;
    manufacturerAmountPaid: number;
    manufacturerPaid: boolean;
  } | null;
  clientActionRequired: boolean;
  clientActionType: string | null;
  clientFollowupCount: number;
  clientNextFollowup: string | null;
  _count: { lineItems: number };
}

export type DealOwnerLabel = "Sam" | "Jordan" | "Alex" | "Other";

export const DEAL_OWNER_OPTIONS: Array<{ value: string; label: DealOwnerLabel }> = [
  { value: "Sam", label: "Sam" },
  { value: "Jordan", label: "Jordan" },
  { value: "Alex", label: "Alex" },
  { value: "", label: "Other" },
];

/**
 * Resolve a deal owner string to its display badge. Anything outside the three
 * known names (including null / empty / unknown) renders as "Other" so every
 * deal always has a tag.
 */
export function getDealOwnerBadge(
  dealOwner: string | null | undefined
): { label: DealOwnerLabel; className: string } {
  const normalized = (dealOwner ?? "").trim().toLowerCase();
  switch (normalized) {
    case "sam":
      return { label: "Sam", className: "bg-periwinkle-50 text-blue" };
    case "jordan":
      return { label: "Jordan", className: "bg-lavender-50 text-navy" };
    case "alex":
      return { label: "Alex", className: "bg-amber-50 text-status-warning" };
    default:
      return { label: "Other", className: "bg-neutral-100 text-neutral-600" };
  }
}

export const BOARD_COLUMNS = [
  { status: "CONFIRMED_INTEREST", label: "Confirmed Interest" },
  { status: "MEETING_SET", label: "Meeting Set" },
  { status: "DESIGN_IN_PROGRESS", label: "Design In Progress" },
  { status: "DESIGN_APPROVED", label: "Waiting for Approval" },
  { status: "SAMPLING", label: "Sampling" },
  { status: "IN_PRODUCTION", label: "In Production" },
  { status: "SHIPPED", label: "Shipped" },
  { status: "DELIVERED", label: "Delivered" },
  { status: "STALE", label: "Stale" },
] as const;

/** MANUFACTURER_PAID orders appear in the IN_PRODUCTION column */
const STATUS_MERGE: Record<string, string> = {
  MANUFACTURER_PAID: "IN_PRODUCTION",
};

export const EXCLUDED_STATUSES = ["ON_HOLD", "CANCELLED"] as const;

const VALID_DROP_TARGETS = new Set<string>(BOARD_COLUMNS.map((c) => c.status));

/** Group orders into columns by productionStatus. */
export function groupOrdersByStatus(orders: BoardOrder[]): Record<string, BoardOrder[]> {
  const groups: Record<string, BoardOrder[]> = {};
  for (const col of BOARD_COLUMNS) {
    groups[col.status] = [];
  }
  for (const order of orders) {
    const effectiveStatus = STATUS_MERGE[order.productionStatus] || order.productionStatus;
    if (groups[effectiveStatus]) {
      groups[effectiveStatus].push(order);
    }
  }
  // Sort delivered column: unpaid-invoiced orders first
  if (groups["DELIVERED"]?.length > 1) {
    groups["DELIVERED"] = sortDeliveredOrders(groups["DELIVERED"]);
  }
  // Sort in-production column: mfr-unpaid blockers first (they gate production)
  if (groups["IN_PRODUCTION"]?.length > 1) {
    groups["IN_PRODUCTION"] = sortInProductionOrders(groups["IN_PRODUCTION"]);
  }
  return groups;
}

/** Get orders with ON_HOLD or CANCELLED status. */
export function getExcludedOrders(orders: BoardOrder[]): BoardOrder[] {
  return orders.filter((o) =>
    (EXCLUDED_STATUSES as readonly string[]).includes(o.productionStatus)
  );
}

/** Check if a status is a valid drag-and-drop target. */
export function isValidDrop(targetStatus: string): boolean {
  return VALID_DROP_TARGETS.has(targetStatus);
}

/** Get the column label for a status. */
export function getColumnLabel(status: string): string {
  const col = BOARD_COLUMNS.find((c) => c.status === status);
  return col?.label || status.replace(/_/g, " ").toLowerCase();
}

/**
 * Calculate days between two dates, floored to whole days.
 * Returns null if either date is missing.
 */
export function calcDaysSince(startDate: string | null, now: Date = new Date()): number | null {
  if (!startDate) return null;
  const start = new Date(startDate);
  const diffMs = now.getTime() - start.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Returns a CSS color for days in production.
 * 0 days = green (hsl 120), 60+ days = red (hsl 0).
 * Uses HSL hue interpolation for a smooth green → yellow → red gradient.
 */
export function productionDaysColor(days: number): string {
  const MAX_DAYS = 60;
  const ratio = Math.min(Math.max(days / MAX_DAYS, 0), 1);
  // Hue goes from 120 (green) down to 0 (red)
  const hue = Math.round(120 * (1 - ratio));
  return `hsl(${hue}, 80%, 42%)`;
}

/**
 * Get production days indicator data for an order.
 * Only applies to IN_PRODUCTION and MANUFACTURER_PAID orders.
 */
export function getProductionDaysIndicator(
  order: BoardOrder,
  now: Date = new Date()
): { days: number; color: string; label: string } | null {
  const IN_PROD_STATUSES = ["IN_PRODUCTION", "MANUFACTURER_PAID"];
  if (!IN_PROD_STATUSES.includes(order.productionStatus)) return null;
  const days = calcDaysSince(order.inProductionDate, now);
  if (days === null || days < 0) return null;
  return {
    days,
    color: productionDaysColor(days),
    label: `${days}d`,
  };
}

// ─── Sample deals ──────────────────────────────────────

/**
 * Invoice-status values that mean "no invoice actually exists yet".
 * The full deal workflow expects an invoice eventually; samples often don't
 * get invoiced at all (we produce them free to win a client), so we should
 * NOT flag these states as missing-invoice problems when the deal is a sample.
 */
const NO_INVOICE_STATUSES = new Set(["NOT_INVOICED", "INVOICE_DRAFTED"]);

/**
 * Whether the "missing invoice" warning should be suppressed for this order.
 * Sample deals without an explicitly-associated invoice are intentionally
 * invoice-less — alerting on them would be noise.
 *
 * Applies to: board card "Not Invoiced" banner, delivered-overdue indicator,
 * dashboard action items, reorder follow-ups.
 */
export function shouldSuppressInvoiceFlag(order: {
  isSample: boolean;
  invoiceStatus: string;
}): boolean {
  return order.isSample && NO_INVOICE_STATUSES.has(order.invoiceStatus);
}

// ─── Manufacturer payment status ───────────────────────

export type MfrPaymentState = "UNPAID" | "PARTIAL" | "PAID_IN_FULL" | "NO_COST";

/**
 * Stages where "have we paid the manufacturer?" is a meaningful question.
 * Before IN_PRODUCTION the order hasn't been committed to manufacturing yet,
 * so showing the tag would just be noise.
 */
const MFR_PAYMENT_STAGES = new Set([
  "IN_PRODUCTION",
  "MANUFACTURER_PAID",
  "SHIPPED",
  "DELIVERED",
]);

export function shouldShowMfrPayment(productionStatus: string): boolean {
  return MFR_PAYMENT_STAGES.has(productionStatus);
}

/**
 * Resolve a manufacturer's payment state from the three tracked values.
 * Rules:
 *   - cost <= 0 → NO_COST (e.g. samples / zero-cost orders)
 *   - manufacturerPaid === true → PAID_IN_FULL (explicit override)
 *   - amountPaid >= cost → PAID_IN_FULL
 *   - amountPaid > 0 → PARTIAL
 *   - amountPaid <= 0 → UNPAID
 */
export function getMfrPaymentState(financials: {
  manufacturerCostTotal: number;
  manufacturerAmountPaid: number;
  manufacturerPaid: boolean;
}): MfrPaymentState {
  const cost = financials.manufacturerCostTotal;
  const paid = financials.manufacturerAmountPaid;
  if (cost <= 0) return "NO_COST";
  if (financials.manufacturerPaid) return "PAID_IN_FULL";
  if (paid >= cost) return "PAID_IN_FULL";
  if (paid > 0) return "PARTIAL";
  return "UNPAID";
}

/** Dollars still owed. Negative numbers are clamped to 0 (overpayment). */
export function amountOwedToMfr(financials: {
  manufacturerCostTotal: number;
  manufacturerAmountPaid: number;
}): number {
  return Math.max(0, financials.manufacturerCostTotal - financials.manufacturerAmountPaid);
}

/**
 * True when the manufacturer won't start work yet because we haven't paid a
 * deposit. Manufacturers typically require at least a partial payment to
 * kick off production, so an IN_PRODUCTION order sitting with $0 paid is
 * actually blocked — it needs attention immediately.
 */
export function isMfrPaymentBlocker(order: BoardOrder): boolean {
  if (order.productionStatus !== "IN_PRODUCTION") return false;
  if (!order.financials) return false;
  return getMfrPaymentState(order.financials) === "UNPAID";
}

/**
 * Sort the IN_PRODUCTION column so payment blockers surface first.
 * Within blockers, higher manufacturer cost comes first (more capital at risk).
 */
export function sortInProductionOrders(orders: BoardOrder[]): BoardOrder[] {
  return [...orders].sort((a, b) => {
    const aBlocker = isMfrPaymentBlocker(a) ? 1 : 0;
    const bBlocker = isMfrPaymentBlocker(b) ? 1 : 0;
    if (aBlocker !== bBlocker) return bBlocker - aBlocker;
    if (aBlocker && bBlocker) {
      const aCost = a.financials?.manufacturerCostTotal ?? 0;
      const bCost = b.financials?.manufacturerCostTotal ?? 0;
      return bCost - aCost;
    }
    return 0;
  });
}

const UNPAID_INVOICE_STATUSES = ["INVOICE_SENT", "INVOICE_OVERDUE"];

/**
 * Get overdue payment indicator for delivered orders.
 * Shows days since delivery for invoiced-but-unpaid orders.
 * Skips voided/cancelled invoices and invoices with $0 total (voided in QB).
 */
export function getDeliveredOverdueIndicator(
  order: BoardOrder,
  now: Date = new Date()
): { days: number; label: string } | null {
  if (order.productionStatus !== "DELIVERED") return null;
  if (!UNPAID_INVOICE_STATUSES.includes(order.invoiceStatus)) return null;
  // Skip voided invoices — QB sets total to $0 when an invoice is voided
  if (order.financials && order.financials.invoiceTotal <= 0) return null;
  // Samples without a real invoice shouldn't nag — they're intentionally unbilled
  if (shouldSuppressInvoiceFlag(order)) return null;
  const days = calcDaysSince(order.deliveredDate, now);
  if (days === null || days < 0) return null;
  return {
    days,
    label: `${days}d since delivery — payment overdue`,
  };
}

/**
 * Sort delivered orders: unpaid-invoiced first (sorted by days overdue desc),
 * then all others.
 */
export function sortDeliveredOrders(orders: BoardOrder[]): BoardOrder[] {
  return [...orders].sort((a, b) => {
    const aUnpaid = UNPAID_INVOICE_STATUSES.includes(a.invoiceStatus) ? 1 : 0;
    const bUnpaid = UNPAID_INVOICE_STATUSES.includes(b.invoiceStatus) ? 1 : 0;
    if (aUnpaid !== bUnpaid) return bUnpaid - aUnpaid; // unpaid first
    // Within unpaid, sort by delivery date ascending (longest overdue first)
    if (aUnpaid && bUnpaid) {
      const aDate = a.deliveredDate ? new Date(a.deliveredDate).getTime() : Infinity;
      const bDate = b.deliveredDate ? new Date(b.deliveredDate).getTime() : Infinity;
      return aDate - bDate; // earlier delivery = more overdue = first
    }
    return 0;
  });
}

/**
 * Pure helper: when did this order enter its CURRENT stage?
 *
 * Uses the specific milestone date when available:
 *   - IN_PRODUCTION / MANUFACTURER_PAID → inProductionDate
 *   - SHIPPED                          → actualShipDate
 *   - DELIVERED                        → deliveredDate
 *
 * Falls back to createdAt for earlier stages (CONFIRMED_INTEREST, MEETING_SET,
 * DESIGN_*, SAMPLING, STALE) since we don't track per-stage entry dates for
 * those — would require a status-history table. createdAt is a reasonable
 * proxy: orders that haven't moved past those stages were created near
 * when they entered those stages.
 *
 * Returns a Date object. Never null — falls back to epoch if everything's
 * missing, which sorts as "oldest" (a sensible default for missing data).
 */
export function stageEnteredAt(order: BoardOrder): Date {
  const raw = (() => {
    switch (order.productionStatus) {
      case "IN_PRODUCTION":
      case "MANUFACTURER_PAID":
        return order.inProductionDate ?? order.createdAt;
      case "SHIPPED":
        return order.actualShipDate ?? order.createdAt;
      case "DELIVERED":
        return order.deliveredDate ?? order.createdAt;
      default:
        return order.createdAt;
    }
  })();
  return raw ? new Date(raw) : new Date(0);
}

export type SortDir = "desc" | "asc" | null;

/**
 * Sort an array of orders by stageEnteredAt.
 *   - "desc": newest first (most recently entered the stage)
 *   - "asc":  oldest first
 *   - null:   no-op (returns input unchanged)
 *
 * Pure function — returns a new array.
 */
export function sortByStageEntered(
  orders: BoardOrder[],
  dir: SortDir,
): BoardOrder[] {
  if (!dir) return orders;
  const copy = [...orders];
  copy.sort((a, b) => {
    const diff = stageEnteredAt(a).getTime() - stageEnteredAt(b).getTime();
    return dir === "desc" ? -diff : diff;
  });
  return copy;
}
