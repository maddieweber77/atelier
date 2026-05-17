import { describe, it, expect } from "vitest";
import {
  isReminderDue,
  daysUntil,
  buildReminderEmail,
  buildDigestEmail,
  REMINDER_WINDOW_DAYS,
  REMINDER_COOLDOWN_DAYS,
  type ReminderCheckInput,
  type OrderForEmail,
} from "@/lib/deadline-reminders";

const NOW = new Date(2026, 4, 17, 9, 0, 0); // May 17, 2026 09:00 local

function daysFromNow(d: number): Date {
  return new Date(NOW.getTime() + d * 24 * 60 * 60 * 1000);
}

function check(partial: Partial<ReminderCheckInput>): ReminderCheckInput {
  return {
    deliveryDeadline: null,
    lastDeadlineReminderSent: null,
    productionStatus: "IN_PRODUCTION",
    asOf: NOW,
    ...partial,
  };
}

describe("isReminderDue", () => {
  // ─── Negative cases ─────────────────────────────────────────
  it("returns false when there's no deliveryDeadline", () => {
    expect(isReminderDue(check({}))).toBe(false);
  });

  it("returns false when deadline is more than 21 days away", () => {
    expect(
      isReminderDue(check({ deliveryDeadline: daysFromNow(22) })),
    ).toBe(false);
  });

  it("returns false when deadline is in the past", () => {
    expect(
      isReminderDue(check({ deliveryDeadline: daysFromNow(-1) })),
    ).toBe(false);
  });

  it("returns false for DELIVERED orders", () => {
    expect(
      isReminderDue(
        check({
          deliveryDeadline: daysFromNow(5),
          productionStatus: "DELIVERED",
        }),
      ),
    ).toBe(false);
  });

  it("returns false for CANCELLED orders", () => {
    expect(
      isReminderDue(
        check({
          deliveryDeadline: daysFromNow(5),
          productionStatus: "CANCELLED",
        }),
      ),
    ).toBe(false);
  });

  it("returns false for ON_HOLD orders", () => {
    expect(
      isReminderDue(
        check({
          deliveryDeadline: daysFromNow(5),
          productionStatus: "ON_HOLD",
        }),
      ),
    ).toBe(false);
  });

  // ─── Positive cases ─────────────────────────────────────────
  it("returns true when deadline is within window and no reminder ever sent", () => {
    expect(
      isReminderDue(check({ deliveryDeadline: daysFromNow(10) })),
    ).toBe(true);
  });

  it("returns true at the exact edge of the window (21 days)", () => {
    expect(
      isReminderDue(
        check({ deliveryDeadline: daysFromNow(REMINDER_WINDOW_DAYS) }),
      ),
    ).toBe(true);
  });

  it("returns true for IN_PRODUCTION, SAMPLING, DESIGN_IN_PROGRESS, etc.", () => {
    for (const status of [
      "IN_PRODUCTION",
      "SAMPLING",
      "DESIGN_IN_PROGRESS",
      "DESIGN_APPROVED",
      "SHIPPED", // shipped but not yet delivered → still relevant
    ]) {
      expect(
        isReminderDue(
          check({
            deliveryDeadline: daysFromNow(5),
            productionStatus: status,
          }),
        ),
      ).toBe(true);
    }
  });

  // ─── Cooldown ───────────────────────────────────────────────
  it("returns false when last reminder was within cooldown", () => {
    expect(
      isReminderDue(
        check({
          deliveryDeadline: daysFromNow(10),
          lastDeadlineReminderSent: daysFromNow(-2), // 2 days ago
        }),
      ),
    ).toBe(false);
  });

  it("returns true when last reminder was beyond cooldown", () => {
    expect(
      isReminderDue(
        check({
          deliveryDeadline: daysFromNow(10),
          lastDeadlineReminderSent: daysFromNow(-(REMINDER_COOLDOWN_DAYS + 1)),
        }),
      ),
    ).toBe(true);
  });

  it("returns true at the exact cooldown boundary", () => {
    expect(
      isReminderDue(
        check({
          deliveryDeadline: daysFromNow(10),
          lastDeadlineReminderSent: daysFromNow(-REMINDER_COOLDOWN_DAYS),
        }),
      ),
    ).toBe(true);
  });
});

describe("daysUntil", () => {
  it("returns positive integer for future date", () => {
    expect(daysUntil(daysFromNow(10), NOW)).toBe(10);
  });

  it("returns 0 for today", () => {
    expect(daysUntil(NOW, NOW)).toBe(0);
  });

  it("rounds toward zero (1.7 days → 1)", () => {
    const partial = new Date(NOW.getTime() + 1.7 * 24 * 60 * 60 * 1000);
    expect(daysUntil(partial, NOW)).toBe(1);
  });

  it("returns negative for past deadlines", () => {
    expect(daysUntil(daysFromNow(-3), NOW)).toBe(-3);
  });
});

describe("buildReminderEmail", () => {
  const order: OrderForEmail = {
    orderNumber: "ORD-2026-0042",
    dealName: "Spring Sweaters",
    clientName: "Deer Valley",
    productionStatus: "IN_PRODUCTION",
    deliveryDeadline: daysFromNow(10),
    manufacturerName: "Yidi Garments",
  };

  it("includes the deal name + order number in subject", () => {
    const { subject } = buildReminderEmail(order, NOW);
    expect(subject).toContain("Spring Sweaters");
    expect(subject).toContain("ORD-2026-0042");
    expect(subject).toContain("10 days");
  });

  it("uses singular 'day' for 1 day away", () => {
    const o = { ...order, deliveryDeadline: daysFromNow(1) };
    const { subject } = buildReminderEmail(o, NOW);
    expect(subject).toMatch(/1 day until/);
    expect(subject).not.toContain("1 days");
  });

  it("adds the ⚠️ flag when ≤7 days out", () => {
    const o = { ...order, deliveryDeadline: daysFromNow(3) };
    const { subject } = buildReminderEmail(o, NOW);
    expect(subject.startsWith("⚠️")).toBe(true);
  });

  it("body includes client, deadline, manufacturer, and humanized status", () => {
    const { body } = buildReminderEmail(order, NOW);
    expect(body).toContain("Deer Valley");
    expect(body).toContain("Yidi Garments");
    expect(body).toContain("In Production"); // humanized
    expect(body).toContain("10 days away");
  });

  it("falls back to just orderNumber when no deal name", () => {
    const o = { ...order, dealName: null };
    const { subject, body } = buildReminderEmail(o, NOW);
    expect(subject).toContain("ORD-2026-0042");
    expect(body).toContain("ORD-2026-0042");
  });

  it("omits manufacturer line when null", () => {
    const o = { ...order, manufacturerName: null };
    const { body } = buildReminderEmail(o, NOW);
    expect(body).not.toContain("Manufacturer:");
  });
});

describe("buildDigestEmail", () => {
  const baseOrder: OrderForEmail = {
    orderNumber: "ORD-2026-0001",
    dealName: null,
    clientName: "C1",
    productionStatus: "IN_PRODUCTION",
    deliveryDeadline: daysFromNow(15),
    manufacturerName: null,
  };

  it("returns empty digest for empty input", () => {
    expect(buildDigestEmail([], NOW)).toEqual({ subject: "", body: "" });
  });

  it("falls back to single-order email when only 1 order", () => {
    const result = buildDigestEmail([baseOrder], NOW);
    expect(result.subject).toContain("ORD-2026-0001");
  });

  it("digest subject mentions count and soonest", () => {
    const orders = [
      { ...baseOrder, orderNumber: "ORD-A", deliveryDeadline: daysFromNow(15) },
      { ...baseOrder, orderNumber: "ORD-B", deliveryDeadline: daysFromNow(3) },
      { ...baseOrder, orderNumber: "ORD-C", deliveryDeadline: daysFromNow(10) },
    ];
    const { subject } = buildDigestEmail(orders, NOW);
    expect(subject).toContain("3 orders");
    expect(subject).toMatch(/soonest: 3d/);
  });

  it("sorts orders by soonest deadline first in body", () => {
    const orders = [
      { ...baseOrder, orderNumber: "ORD-LATE", deliveryDeadline: daysFromNow(20) },
      { ...baseOrder, orderNumber: "ORD-EARLY", deliveryDeadline: daysFromNow(2) },
    ];
    const { body } = buildDigestEmail(orders, NOW);
    expect(body.indexOf("ORD-EARLY")).toBeLessThan(body.indexOf("ORD-LATE"));
  });

  it("flags items ≤7 days with ⚠️", () => {
    const orders = [
      { ...baseOrder, deliveryDeadline: daysFromNow(3) },
      { ...baseOrder, orderNumber: "FAR", deliveryDeadline: daysFromNow(15) },
    ];
    const { body } = buildDigestEmail(orders, NOW);
    const lines = body.split("\n");
    const urgentLine = lines.find((l) => l.includes("ORD-2026-0001"));
    const farLine = lines.find((l) => l.includes("FAR"));
    expect(urgentLine).toContain("⚠️");
    expect(farLine).not.toContain("⚠️");
  });
});
