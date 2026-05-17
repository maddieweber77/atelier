/**
 * Pure logic for choosing a default delivery deadline when an order moves
 * into production.
 *
 * Rule (per Jordan): 60 calendar days after production start, snapped
 * forward to the next weekday if it lands on a weekend.
 *
 * This is a hard-coded business default. The user can always override
 * via the Edit Dates form — the auto-set logic only fires when there's
 * NO existing deliveryDeadline.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Compute the default delivery deadline given a production-start date.
 *
 *   - Add 60 days
 *   - If the result is a Saturday, push to Monday (+2 days)
 *   - If the result is a Sunday, push to Monday (+1 day)
 *
 * Returns a new Date — does not mutate the input.
 */
export function computeDefaultDeliveryDeadline(productionStart: Date): Date {
  const result = new Date(productionStart.getTime() + 60 * MS_PER_DAY);
  const day = result.getDay(); // 0 = Sun, 6 = Sat
  if (day === 6) {
    result.setDate(result.getDate() + 2); // Sat → Mon
  } else if (day === 0) {
    result.setDate(result.getDate() + 1); // Sun → Mon
  }
  return result;
}

/**
 * Should we auto-set the delivery deadline right now?
 *
 * Conditions:
 *   - The order is transitioning INTO production (wasn't before, is now)
 *   - The deliveryDeadline isn't already set (we never overwrite user input)
 */
export function shouldAutoSetDeliveryDeadline(args: {
  newStatus: string | undefined;
  previousStatus: string;
  existingDeliveryDeadline: Date | null;
}): boolean {
  if (args.newStatus !== "IN_PRODUCTION") return false;
  if (args.previousStatus === "IN_PRODUCTION") return false;
  if (args.existingDeliveryDeadline) return false;
  return true;
}
