import { describe, it, expect } from "vitest";
import {
  computeDefaultDeliveryDeadline,
  shouldAutoSetDeliveryDeadline,
} from "@/lib/delivery-deadline-defaults";

/**
 * Helper: construct a local-time date so getDay() is deterministic
 * regardless of TZ offset.
 */
function d(year: number, month: number, day: number): Date {
  return new Date(year, month - 1, day, 12, 0, 0);
}

describe("computeDefaultDeliveryDeadline", () => {
  // 60 days from these reference dates lands on different weekdays —
  // exercise each weekend-snapping branch.

  it("returns 60 days later when the target is a weekday", () => {
    // Mon May 18, 2026 + 60 days = Fri Jul 17, 2026 (Friday — no snap)
    const start = d(2026, 5, 18);
    const result = computeDefaultDeliveryDeadline(start);
    expect(result.getFullYear()).toBe(2026);
    expect(result.getMonth()).toBe(6); // July
    expect(result.getDate()).toBe(17);
    expect(result.getDay()).toBe(5); // Friday
  });

  it("snaps Saturday forward to Monday (+2 days)", () => {
    // Wed Mar 18, 2026 + 60 = Sat May 16, 2026 → snap to Mon May 18
    const start = d(2026, 3, 18);
    const result = computeDefaultDeliveryDeadline(start);
    expect(result.getDay()).toBe(1); // Monday
    expect(result.getMonth()).toBe(4); // May
    expect(result.getDate()).toBe(18);
  });

  it("snaps Sunday forward to Monday (+1 day)", () => {
    // Thu Mar 19, 2026 + 60 = Sun May 17, 2026 → snap to Mon May 18
    const start = d(2026, 3, 19);
    const result = computeDefaultDeliveryDeadline(start);
    expect(result.getDay()).toBe(1); // Monday
    expect(result.getMonth()).toBe(4); // May
    expect(result.getDate()).toBe(18);
  });

  it("does not mutate the input date", () => {
    const start = d(2026, 5, 18);
    const startTime = start.getTime();
    computeDefaultDeliveryDeadline(start);
    expect(start.getTime()).toBe(startTime);
  });

  it("crosses year boundary correctly", () => {
    // Nov 17, 2026 + 60 = Jan 16, 2027 (Saturday) → snap to Jan 18
    const start = d(2026, 11, 17);
    const result = computeDefaultDeliveryDeadline(start);
    expect(result.getFullYear()).toBe(2027);
    expect(result.getDay()).toBe(1); // Monday
  });

  it("handles leap year February correctly", () => {
    // Dec 30, 2027 + 60 = Feb 28, 2028 (leap year) — should be Mon
    const start = d(2027, 12, 30);
    const result = computeDefaultDeliveryDeadline(start);
    expect(result.getFullYear()).toBe(2028);
    expect(result.getMonth()).toBe(1); // Feb
    expect(result.getDate()).toBe(28);
    expect(result.getDay()).toBe(1); // Monday — no snap needed
  });
});

describe("shouldAutoSetDeliveryDeadline", () => {
  // ─── Should auto-set ────────────────────────────────────────
  it("fires when transitioning into IN_PRODUCTION with no existing deadline", () => {
    expect(
      shouldAutoSetDeliveryDeadline({
        newStatus: "IN_PRODUCTION",
        previousStatus: "DESIGN_APPROVED",
        existingDeliveryDeadline: null,
      }),
    ).toBe(true);
  });

  it("fires from any earlier stage into IN_PRODUCTION", () => {
    for (const prev of [
      "CONFIRMED_INTEREST",
      "MEETING_SET",
      "DESIGN_IN_PROGRESS",
      "DESIGN_APPROVED",
      "SAMPLING",
    ]) {
      expect(
        shouldAutoSetDeliveryDeadline({
          newStatus: "IN_PRODUCTION",
          previousStatus: prev,
          existingDeliveryDeadline: null,
        }),
      ).toBe(true);
    }
  });

  // ─── Should NOT auto-set ────────────────────────────────────
  it("does NOT fire when newStatus isn't IN_PRODUCTION", () => {
    expect(
      shouldAutoSetDeliveryDeadline({
        newStatus: "SHIPPED",
        previousStatus: "IN_PRODUCTION",
        existingDeliveryDeadline: null,
      }),
    ).toBe(false);
  });

  it("does NOT fire when already in IN_PRODUCTION (idempotency)", () => {
    expect(
      shouldAutoSetDeliveryDeadline({
        newStatus: "IN_PRODUCTION",
        previousStatus: "IN_PRODUCTION",
        existingDeliveryDeadline: null,
      }),
    ).toBe(false);
  });

  it("does NOT overwrite a user-set deadline", () => {
    expect(
      shouldAutoSetDeliveryDeadline({
        newStatus: "IN_PRODUCTION",
        previousStatus: "DESIGN_APPROVED",
        existingDeliveryDeadline: new Date(),
      }),
    ).toBe(false);
  });

  it("does NOT fire when newStatus is undefined (no patch)", () => {
    expect(
      shouldAutoSetDeliveryDeadline({
        newStatus: undefined,
        previousStatus: "DESIGN_APPROVED",
        existingDeliveryDeadline: null,
      }),
    ).toBe(false);
  });
});
