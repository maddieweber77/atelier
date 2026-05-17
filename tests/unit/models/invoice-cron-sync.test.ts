import { describe, it, expect } from "vitest";

/**
 * Tests for the cron invoice sync logic.
 * Verifies batch detection of payment changes, amount changes,
 * error handling, and filtering behavior.
 */

interface LinkedInvoice {
  id: string;
  orderId: string;
  qbInvoiceId: string;
  invoiceTotal: number;
  invoicePaid: boolean;
  orderActive: boolean;
}

interface QBStatus {
  balance: number;
  totalAmt: number;
  isPaid: boolean;
}

type SyncResult = {
  orderId: string;
  qbInvoiceId: string;
  status: "updated" | "unchanged" | "error";
  changes?: string[];
  error?: string;
};

/** Simulates the core sync logic from the cron endpoint */
function syncInvoice(invoice: LinkedInvoice, qbStatus: QBStatus): SyncResult {
  const changes: string[] = [];

  if (qbStatus.isPaid && !invoice.invoicePaid) {
    changes.push("paid");
  }

  if (Math.abs(qbStatus.totalAmt - invoice.invoiceTotal) >= 0.01) {
    changes.push(`amount: $${invoice.invoiceTotal} → $${qbStatus.totalAmt}`);
  }

  return {
    orderId: invoice.orderId,
    qbInvoiceId: invoice.qbInvoiceId,
    status: changes.length > 0 ? "updated" : "unchanged",
    changes: changes.length > 0 ? changes : undefined,
  };
}

/** Simulates filtering: only check unpaid, active orders */
function filterForSync(invoices: LinkedInvoice[]): LinkedInvoice[] {
  return invoices.filter((inv) => !inv.invoicePaid && inv.orderActive);
}

/** Simulates a full batch sync run */
function runBatchSync(
  invoices: LinkedInvoice[],
  qbStatuses: Record<string, QBStatus | "error">
): { checked: number; updated: number; errors: number; results: SyncResult[] } {
  const toCheck = filterForSync(invoices);
  const results: SyncResult[] = [];

  for (const inv of toCheck) {
    const qbStatus = qbStatuses[inv.qbInvoiceId];
    if (qbStatus === "error") {
      results.push({ orderId: inv.orderId, qbInvoiceId: inv.qbInvoiceId, status: "error", error: "QB API failed" });
    } else if (qbStatus) {
      results.push(syncInvoice(inv, qbStatus));
    }
  }

  return {
    checked: results.length,
    updated: results.filter((r) => r.status === "updated").length,
    errors: results.filter((r) => r.status === "error").length,
    results,
  };
}

describe("Invoice cron sync — filtering", () => {
  it("only checks unpaid invoices", () => {
    const invoices: LinkedInvoice[] = [
      { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: false, orderActive: true },
      { id: "f2", orderId: "o2", qbInvoiceId: "qb-2", invoiceTotal: 3000, invoicePaid: true, orderActive: true },
      { id: "f3", orderId: "o3", qbInvoiceId: "qb-3", invoiceTotal: 7000, invoicePaid: false, orderActive: true },
    ];
    const filtered = filterForSync(invoices);
    expect(filtered).toHaveLength(2);
    expect(filtered.map((f) => f.qbInvoiceId)).toEqual(["qb-1", "qb-3"]);
  });

  it("skips soft-deleted (inactive) orders", () => {
    const invoices: LinkedInvoice[] = [
      { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: false, orderActive: true },
      { id: "f2", orderId: "o2", qbInvoiceId: "qb-2", invoiceTotal: 3000, invoicePaid: false, orderActive: false },
    ];
    const filtered = filterForSync(invoices);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].qbInvoiceId).toBe("qb-1");
  });

  it("returns empty when all invoices are paid", () => {
    const invoices: LinkedInvoice[] = [
      { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: true, orderActive: true },
      { id: "f2", orderId: "o2", qbInvoiceId: "qb-2", invoiceTotal: 3000, invoicePaid: true, orderActive: true },
    ];
    expect(filterForSync(invoices)).toHaveLength(0);
  });

  it("returns empty when no invoices exist", () => {
    expect(filterForSync([])).toHaveLength(0);
  });
});

describe("Invoice cron sync — single invoice checks", () => {
  it("detects payment: unpaid → paid", () => {
    const result = syncInvoice(
      { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: false, orderActive: true },
      { balance: 0, totalAmt: 5000, isPaid: true }
    );
    expect(result.status).toBe("updated");
    expect(result.changes).toContain("paid");
  });

  it("no change when still unpaid", () => {
    const result = syncInvoice(
      { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: false, orderActive: true },
      { balance: 5000, totalAmt: 5000, isPaid: false }
    );
    expect(result.status).toBe("unchanged");
    expect(result.changes).toBeUndefined();
  });

  it("detects amount change", () => {
    const result = syncInvoice(
      { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: false, orderActive: true },
      { balance: 6000, totalAmt: 6000, isPaid: false }
    );
    expect(result.status).toBe("updated");
    expect(result.changes).toContain("amount: $5000 → $6000");
  });

  it("detects both payment and amount change", () => {
    const result = syncInvoice(
      { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: false, orderActive: true },
      { balance: 0, totalAmt: 5500, isPaid: true }
    );
    expect(result.status).toBe("updated");
    expect(result.changes).toHaveLength(2);
    expect(result.changes).toContain("paid");
  });

  it("ignores sub-cent amount differences", () => {
    const result = syncInvoice(
      { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: false, orderActive: true },
      { balance: 5000, totalAmt: 5000.005, isPaid: false }
    );
    expect(result.status).toBe("unchanged");
  });

  it("detects amount decrease (credit applied)", () => {
    const result = syncInvoice(
      { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: false, orderActive: true },
      { balance: 4500, totalAmt: 4500, isPaid: false }
    );
    expect(result.status).toBe("updated");
    expect(result.changes).toContain("amount: $5000 → $4500");
  });
});

describe("Invoice cron sync — batch run", () => {
  const invoices: LinkedInvoice[] = [
    { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: false, orderActive: true },
    { id: "f2", orderId: "o2", qbInvoiceId: "qb-2", invoiceTotal: 3000, invoicePaid: false, orderActive: true },
    { id: "f3", orderId: "o3", qbInvoiceId: "qb-3", invoiceTotal: 7000, invoicePaid: true, orderActive: true }, // already paid, skipped
    { id: "f4", orderId: "o4", qbInvoiceId: "qb-4", invoiceTotal: 2000, invoicePaid: false, orderActive: false }, // inactive, skipped
  ];

  it("only checks unpaid active invoices", () => {
    const result = runBatchSync(invoices, {
      "qb-1": { balance: 5000, totalAmt: 5000, isPaid: false },
      "qb-2": { balance: 3000, totalAmt: 3000, isPaid: false },
    });
    expect(result.checked).toBe(2); // Only qb-1 and qb-2
  });

  it("counts updates correctly", () => {
    const result = runBatchSync(invoices, {
      "qb-1": { balance: 0, totalAmt: 5000, isPaid: true }, // paid!
      "qb-2": { balance: 3000, totalAmt: 3000, isPaid: false }, // unchanged
    });
    expect(result.updated).toBe(1);
    expect(result.checked).toBe(2);
  });

  it("handles mixed results (updates + errors)", () => {
    const result = runBatchSync(invoices, {
      "qb-1": { balance: 0, totalAmt: 5000, isPaid: true },
      "qb-2": "error",
    });
    expect(result.updated).toBe(1);
    expect(result.errors).toBe(1);
    expect(result.checked).toBe(2);
  });

  it("handles all invoices paid (nothing to check)", () => {
    const allPaid: LinkedInvoice[] = [
      { id: "f1", orderId: "o1", qbInvoiceId: "qb-1", invoiceTotal: 5000, invoicePaid: true, orderActive: true },
    ];
    const result = runBatchSync(allPaid, {});
    expect(result.checked).toBe(0);
    expect(result.updated).toBe(0);
    expect(result.errors).toBe(0);
  });

  it("handles all QB calls failing", () => {
    const result = runBatchSync(invoices, {
      "qb-1": "error",
      "qb-2": "error",
    });
    expect(result.errors).toBe(2);
    expect(result.updated).toBe(0);
  });

  it("is idempotent — running twice with same QB state produces same result", () => {
    const qbStatuses: Record<string, QBStatus> = {
      "qb-1": { balance: 0, totalAmt: 5000, isPaid: true },
      "qb-2": { balance: 3000, totalAmt: 3000, isPaid: false },
    };
    const run1 = runBatchSync(invoices, qbStatuses);
    const run2 = runBatchSync(invoices, qbStatuses);
    expect(run1.updated).toBe(run2.updated);
    expect(run1.checked).toBe(run2.checked);
  });
});

describe("Invoice cron sync — authorization", () => {
  function verifyAuth(authHeader: string | null, cronSecret: string | null): boolean {
    if (!cronSecret) return true; // No secret configured = allow (dev mode)
    return authHeader === `Bearer ${cronSecret}`;
  }

  it("allows request with valid Bearer token", () => {
    expect(verifyAuth("Bearer my-secret-123", "my-secret-123")).toBe(true);
  });

  it("rejects request with wrong token", () => {
    expect(verifyAuth("Bearer wrong-token", "my-secret-123")).toBe(false);
  });

  it("rejects request with no auth header", () => {
    expect(verifyAuth(null, "my-secret-123")).toBe(false);
  });

  it("allows request when no CRON_SECRET is configured (dev mode)", () => {
    expect(verifyAuth(null, null)).toBe(true);
  });

  it("rejects request with malformed auth header", () => {
    expect(verifyAuth("my-secret-123", "my-secret-123")).toBe(false); // Missing "Bearer " prefix
  });
});
