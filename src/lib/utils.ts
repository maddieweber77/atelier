import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

/**
 * Generate an order number in format ORD-YYYY-NNNN
 */
export function generateOrderNumber(sequenceNum: number): string {
  const year = new Date().getFullYear();
  const padded = String(sequenceNum).padStart(4, "0");
  return `ORD-${year}-${padded}`;
}

/**
 * Generate a PO number in format ORD-PO-YYYY-NNNN
 */
export function generatePONumber(sequenceNum: number): string {
  const year = new Date().getFullYear();
  const padded = String(sequenceNum).padStart(4, "0");
  return `ORD-PO-${year}-${padded}`;
}

/**
 * Generate a credit note number in format ORD-CN-YYYY-NNNN
 */
export function generateCreditNumber(sequenceNum: number): string {
  const year = new Date().getFullYear();
  const padded = String(sequenceNum).padStart(4, "0");
  return `ORD-CN-${year}-${padded}`;
}

/**
 * Add business days to a date (skips weekends)
 */
export function addBusinessDays(date: Date, days: number): Date {
  const result = new Date(date);
  let added = 0;
  while (added < days) {
    result.setDate(result.getDate() + 1);
    const dayOfWeek = result.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      added++;
    }
  }
  return result;
}

/**
 * Get the next follow-up date based on follow-up count.
 * Cadence: 1st → 5 days, 2nd → 3 days, 3rd → 2 days, 4th+ → 2 days
 */
export function getNextFollowupDate(
  fromDate: Date,
  followupCount: number
): Date {
  let businessDays: number;
  if (followupCount === 0) {
    businessDays = 5;
  } else if (followupCount === 1) {
    businessDays = 3;
  } else {
    businessDays = 2;
  }
  return addBusinessDays(fromDate, businessDays);
}

/**
 * Format currency
 */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

/**
 * Format a date for display
 */
export function formatDate(date: Date | string | null): string {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Calculate days between two dates. Returns null if either date is missing.
 */
export function daysBetween(
  start: Date | string | null | undefined,
  end: Date | string | null | undefined
): number | null {
  if (!start || !end) return null;
  const s = new Date(start);
  const e = new Date(end);
  return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Calculate estimated ship date from order placed date + manufacturer lead time.
 */
export function estimatedShipDate(
  orderPlacedDate: Date | string | null | undefined,
  leadTimeDays: number | null | undefined
): Date | null {
  if (!orderPlacedDate || !leadTimeDays) return null;
  // Parse as noon local for date-only strings ("2026-01-15") to avoid
  // timezone-shift-by-one-day; full ISO strings already carry a time.
  const isDateOnly =
    typeof orderPlacedDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(orderPlacedDate);
  const d = isDateOnly
    ? new Date(orderPlacedDate + "T12:00:00")
    : new Date(orderPlacedDate);
  if (isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + leadTimeDays);
  return d;
}

/**
 * Determine if a shipment is late based on estimated vs actual dates.
 * Returns: "on_time" | "late" | "early" | "unknown"
 * Also returns days difference.
 */
export function shipmentTimeliness(
  estimatedDate: Date | string | null | undefined,
  actualDate: Date | string | null | undefined
): { status: "on_time" | "late" | "early" | "unknown"; daysDiff: number | null } {
  if (!estimatedDate) return { status: "unknown", daysDiff: null };
  const est = new Date(estimatedDate);

  if (!actualDate) {
    // Not shipped yet — check if past estimated
    const now = new Date();
    if (now > est) {
      return { status: "late", daysDiff: Math.round((now.getTime() - est.getTime()) / (1000 * 60 * 60 * 24)) };
    }
    return { status: "on_time", daysDiff: Math.round((est.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) };
  }

  const actual = new Date(actualDate);
  const diff = Math.round((actual.getTime() - est.getTime()) / (1000 * 60 * 60 * 24));

  if (diff <= 0) return { status: "early", daysDiff: Math.abs(diff) };
  if (diff <= 3) return { status: "on_time", daysDiff: diff }; // 3 day grace period
  return { status: "late", daysDiff: diff };
}

/**
 * Check if a special deadline is approaching or passed.
 */
export function deadlineStatus(
  deadline: Date | string | null | undefined
): { status: "ok" | "approaching" | "passed" | "none"; daysUntil: number | null } {
  if (!deadline) return { status: "none", daysUntil: null };
  const d = new Date(deadline);
  const now = new Date();
  const diff = Math.round((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (diff < 0) return { status: "passed", daysUntil: diff };
  if (diff <= 14) return { status: "approaching", daysUntil: diff };
  return { status: "ok", daysUntil: diff };
}
