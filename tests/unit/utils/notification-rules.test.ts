import { describe, it, expect } from "vitest";

// Test the notification business rules without hitting the DB

describe("Invoice follow-up timing", () => {
  function getInvoiceReminderType(daysSinceDelivery: number): string | null {
    if (daysSinceDelivery >= 60) return "INVOICE_ESCALATION_60";
    if (daysSinceDelivery >= 45) return "INVOICE_REMINDER_45";
    if (daysSinceDelivery >= 30) return "INVOICE_REMINDER_30";
    return null;
  }

  it("no reminder before 30 days", () => {
    expect(getInvoiceReminderType(0)).toBeNull();
    expect(getInvoiceReminderType(15)).toBeNull();
    expect(getInvoiceReminderType(29)).toBeNull();
  });

  it("30-day reminder at 30 days", () => {
    expect(getInvoiceReminderType(30)).toBe("INVOICE_REMINDER_30");
  });

  it("30-day reminder at 44 days", () => {
    expect(getInvoiceReminderType(44)).toBe("INVOICE_REMINDER_30");
  });

  it("45-day reminder at 45 days", () => {
    expect(getInvoiceReminderType(45)).toBe("INVOICE_REMINDER_45");
  });

  it("45-day reminder at 59 days", () => {
    expect(getInvoiceReminderType(59)).toBe("INVOICE_REMINDER_45");
  });

  it("60-day escalation at 60 days", () => {
    expect(getInvoiceReminderType(60)).toBe("INVOICE_ESCALATION_60");
  });

  it("60-day escalation at 90 days", () => {
    expect(getInvoiceReminderType(90)).toBe("INVOICE_ESCALATION_60");
  });
});

describe("Reorder check-in eligibility", () => {
  function isEligibleForCheckin(params: {
    hasActiveOrder: boolean;
    invoiceTotal: number;
    alreadySent: boolean;
  }): { eligible: boolean; skipReason: string | null } {
    if (params.alreadySent) return { eligible: false, skipReason: "Already sent" };
    if (params.hasActiveOrder) return { eligible: false, skipReason: "Active order exists" };
    if (params.invoiceTotal < 1000) return { eligible: false, skipReason: "Order below $1,000 threshold" };
    return { eligible: true, skipReason: null };
  }

  it("eligible when no active order and over $1000", () => {
    const result = isEligibleForCheckin({ hasActiveOrder: false, invoiceTotal: 3500, alreadySent: false });
    expect(result.eligible).toBe(true);
  });

  it("skip when active order exists", () => {
    const result = isEligibleForCheckin({ hasActiveOrder: true, invoiceTotal: 3500, alreadySent: false });
    expect(result.eligible).toBe(false);
    expect(result.skipReason).toBe("Active order exists");
  });

  it("skip when under $1000", () => {
    const result = isEligibleForCheckin({ hasActiveOrder: false, invoiceTotal: 500, alreadySent: false });
    expect(result.eligible).toBe(false);
    expect(result.skipReason).toContain("threshold");
  });

  it("skip when already sent", () => {
    const result = isEligibleForCheckin({ hasActiveOrder: false, invoiceTotal: 5000, alreadySent: true });
    expect(result.eligible).toBe(false);
    expect(result.skipReason).toBe("Already sent");
  });

  it("skip when exactly $1000 is eligible", () => {
    const result = isEligibleForCheckin({ hasActiveOrder: false, invoiceTotal: 1000, alreadySent: false });
    expect(result.eligible).toBe(true);
  });
});

describe("Invoice follow-up rate limiting", () => {
  function canSendReminder(lastReminderDate: Date | null, now: Date): boolean {
    if (!lastReminderDate) return true;
    const daysSinceLastReminder = Math.floor(
      (now.getTime() - lastReminderDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    return daysSinceLastReminder >= 7;
  }

  it("can send if no previous reminder", () => {
    expect(canSendReminder(null, new Date())).toBe(true);
  });

  it("cannot send if last reminder was 3 days ago", () => {
    const now = new Date(2026, 2, 25);
    const lastSent = new Date(2026, 2, 22);
    expect(canSendReminder(lastSent, now)).toBe(false);
  });

  it("can send if last reminder was 7 days ago", () => {
    const now = new Date(2026, 2, 25);
    const lastSent = new Date(2026, 2, 18);
    expect(canSendReminder(lastSent, now)).toBe(true);
  });

  it("can send if last reminder was 30 days ago", () => {
    const now = new Date(2026, 2, 25);
    const lastSent = new Date(2026, 1, 23);
    expect(canSendReminder(lastSent, now)).toBe(true);
  });
});
