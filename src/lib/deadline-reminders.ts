/**
 * Pure logic for deadline-approaching reminder emails.
 *
 * Separate from DB / Gmail so it's trivially unit-testable. The cron route
 * loads orders, then asks isReminderDue() per-order, then asks
 * buildReminderEmail() for the message body, then calls Gmail.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Window in which we want to be reminded weekly (days before deadline). */
export const REMINDER_WINDOW_DAYS = 21;

/** Minimum days between consecutive reminders for the same order. */
export const REMINDER_COOLDOWN_DAYS = 6;

export interface ReminderCheckInput {
  deliveryDeadline: Date | null;
  lastDeadlineReminderSent: Date | null;
  productionStatus: string;
  asOf?: Date;
}

/**
 * Decide whether an order should get a deadline-reminder email right now.
 *
 * Rules:
 *   1. Order must have a deliveryDeadline set
 *   2. Order must NOT already be DELIVERED (or CANCELLED / ON_HOLD)
 *   3. Deadline must be within REMINDER_WINDOW_DAYS in the future
 *      (we don't bug past the deadline — that's a separate "overdue"
 *      surface, not a "heads up" surface)
 *   4. Either no reminder has been sent yet, OR the last reminder was
 *      more than REMINDER_COOLDOWN_DAYS ago
 */
export function isReminderDue(input: ReminderCheckInput): boolean {
  const now = input.asOf ?? new Date();

  if (!input.deliveryDeadline) return false;

  // Skip terminal states — no need to remind about a delivered order.
  const DEAD_STATES = new Set(["DELIVERED", "CANCELLED", "ON_HOLD"]);
  if (DEAD_STATES.has(input.productionStatus)) return false;

  const daysUntilDeadline =
    (input.deliveryDeadline.getTime() - now.getTime()) / MS_PER_DAY;

  // Out of the warning window — too far away, or already past.
  if (daysUntilDeadline > REMINDER_WINDOW_DAYS) return false;
  if (daysUntilDeadline < 0) return false; // post-deadline → not a "heads up"

  if (!input.lastDeadlineReminderSent) return true;

  const daysSinceLast =
    (now.getTime() - input.lastDeadlineReminderSent.getTime()) / MS_PER_DAY;
  return daysSinceLast >= REMINDER_COOLDOWN_DAYS;
}

/**
 * Compute days remaining until deadline, rounded toward zero (so "1.7 days"
 * displays as 1 day remaining — conservative).
 */
export function daysUntil(deadline: Date, asOf: Date = new Date()): number {
  return Math.floor((deadline.getTime() - asOf.getTime()) / MS_PER_DAY);
}

export interface OrderForEmail {
  orderNumber: string;
  dealName: string | null;
  clientName: string;
  productionStatus: string;
  deliveryDeadline: Date;
  manufacturerName: string | null;
}

export interface ReminderEmail {
  subject: string;
  body: string;
}

/**
 * Generate the email subject + body for a single order's reminder.
 *
 * Pure function. Caller hands the result to Gmail.
 */
export function buildReminderEmail(
  order: OrderForEmail,
  asOf: Date = new Date(),
): ReminderEmail {
  const days = daysUntil(order.deliveryDeadline, asOf);
  const deadlineDate = order.deliveryDeadline.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const dealLabel = order.dealName
    ? `${order.dealName} (${order.orderNumber})`
    : order.orderNumber;

  const urgency =
    days <= 7 ? "⚠️ " : days <= 14 ? "" : "";

  const subject = `${urgency}${days} day${days === 1 ? "" : "s"} until ${dealLabel} is due`;

  const body = [
    `Heads up — this order's delivery deadline is coming up.`,
    ``,
    `Deal:        ${dealLabel}`,
    `Client:      ${order.clientName}`,
    order.manufacturerName ? `Manufacturer: ${order.manufacturerName}` : null,
    `Deadline:    ${deadlineDate}  (${days} day${days === 1 ? "" : "s"} away)`,
    `Status:      ${humanizeStatus(order.productionStatus)}`,
    ``,
    `View order: https://atelier-demo.up.railway.app/orders`,
    ``,
    `— Atelier reminder`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  return { subject, body };
}

/**
 * Build a combined digest email when multiple orders need reminders at once.
 * Saves cluttering the inbox with N separate emails on cron runs.
 */
export function buildDigestEmail(
  orders: OrderForEmail[],
  asOf: Date = new Date(),
): ReminderEmail {
  if (orders.length === 0) {
    return { subject: "", body: "" };
  }
  if (orders.length === 1) {
    return buildReminderEmail(orders[0], asOf);
  }

  const sorted = [...orders].sort(
    (a, b) =>
      a.deliveryDeadline.getTime() - b.deliveryDeadline.getTime(),
  );
  const soonest = daysUntil(sorted[0].deliveryDeadline, asOf);
  const subject = `${orders.length} orders with delivery deadlines coming up (soonest: ${soonest}d)`;

  const lines: string[] = [
    `${orders.length} orders have delivery deadlines within ${REMINDER_WINDOW_DAYS} days.`,
    ``,
  ];
  for (const o of sorted) {
    const days = daysUntil(o.deliveryDeadline, asOf);
    const dealLabel = o.dealName ? `${o.dealName} (${o.orderNumber})` : o.orderNumber;
    const flag = days <= 7 ? " ⚠️" : "";
    lines.push(`• ${days}d — ${dealLabel} → ${o.clientName} (${humanizeStatus(o.productionStatus)})${flag}`);
  }
  lines.push(``);
  lines.push(`View orders: https://atelier-demo.up.railway.app/orders`);
  lines.push(``);
  lines.push(`— Atelier reminder`);

  return { subject, body: lines.join("\n") };
}

function humanizeStatus(status: string): string {
  return status
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
