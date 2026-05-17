import { describe, it, expect } from "vitest";
import {
  getDealOwnerBadge,
  DEAL_OWNER_OPTIONS,
  type BoardOrder,
} from "@/components/orders/board-utils";

/**
 * Integration tests for the Deal Owner feature.
 *
 * These tests simulate the end-to-end flow:
 *   (1) PUT /api/orders/:id with { dealOwner }
 *   (2) DB stores string | null  (Other = null)
 *   (3) GET /api/orders returns the order with dealOwner on the row
 *   (4) Board card + table cell render the correct badge via getDealOwnerBadge
 */

function makeOrder(overrides: Partial<BoardOrder> = {}): BoardOrder {
  return {
    id: "ord-1",
    orderNumber: "ORD-2026-0100",
    dealName: "Spring Sweaters",
    dealOwner: null,
    isSample: false,
    orderType: "NEW",
    productionStatus: "IN_PRODUCTION",
    invoiceStatus: "INVOICE_SENT",
    createdAt: "2026-03-01T00:00:00Z",
    inProductionDate: null,
    deliveredDate: null,
    invoicedDate: null,
    estimatedShipDate: null,
    specialDeadline: null,
    specialDeadlineNote: null,
    client: { id: "c1", name: "Brush Creek Ranch" },
    manufacturer: { id: "m1", name: "Qingdao" },
    financials: { invoiceTotal: 3500, manufacturerCostTotal: 1400, manufacturerAmountPaid: 0, manufacturerPaid: false },
    clientActionRequired: false,
    clientActionType: null,
    clientFollowupCount: 0,
    clientNextFollowup: null,
    _count: { lineItems: 5 },
    ...overrides,
  };
}

/**
 * Mirrors the PUT handler in src/app/api/orders/[id]/route.ts:
 *   dealOwner: body.dealOwner !== undefined
 *     ? (body.dealOwner as string)?.trim() || null
 *     : undefined,
 */
function simulateApiPut(
  existing: BoardOrder,
  body: { dealOwner?: string | null }
): BoardOrder {
  if (body.dealOwner === undefined) return existing;
  const trimmed =
    typeof body.dealOwner === "string" ? body.dealOwner.trim() : "";
  return { ...existing, dealOwner: trimmed || null };
}

describe("Deal owner — API storage flow", () => {
  it("PUT with 'Sam' stores 'Sam' on the order", () => {
    const order = makeOrder();
    const updated = simulateApiPut(order, { dealOwner: "Sam" });
    expect(updated.dealOwner).toBe("Sam");
  });

  it("PUT with 'Jordan' stores 'Jordan'", () => {
    const order = makeOrder();
    const updated = simulateApiPut(order, { dealOwner: "Jordan" });
    expect(updated.dealOwner).toBe("Jordan");
  });

  it("PUT with 'Alex' stores 'Alex'", () => {
    const order = makeOrder();
    const updated = simulateApiPut(order, { dealOwner: "Alex" });
    expect(updated.dealOwner).toBe("Alex");
  });

  it("PUT with empty string stores null (Other bucket)", () => {
    const order = makeOrder({ dealOwner: "Sam" });
    const updated = simulateApiPut(order, { dealOwner: "" });
    expect(updated.dealOwner).toBeNull();
  });

  it("PUT with whitespace-only string stores null", () => {
    const order = makeOrder({ dealOwner: "Sam" });
    const updated = simulateApiPut(order, { dealOwner: "   " });
    expect(updated.dealOwner).toBeNull();
  });

  it("PUT with explicit null stores null", () => {
    const order = makeOrder({ dealOwner: "Sam" });
    const updated = simulateApiPut(order, { dealOwner: null });
    expect(updated.dealOwner).toBeNull();
  });

  it("PUT without dealOwner in body leaves the field untouched", () => {
    const order = makeOrder({ dealOwner: "Jordan" });
    const updated = simulateApiPut(order, {});
    expect(updated.dealOwner).toBe("Jordan");
  });

  it("PUT trims surrounding whitespace before saving", () => {
    const order = makeOrder();
    const updated = simulateApiPut(order, { dealOwner: "  Alex  " });
    expect(updated.dealOwner).toBe("Alex");
  });

  it("PUT can reassign across owners", () => {
    let o = makeOrder();
    o = simulateApiPut(o, { dealOwner: "Sam" });
    expect(o.dealOwner).toBe("Sam");
    o = simulateApiPut(o, { dealOwner: "Jordan" });
    expect(o.dealOwner).toBe("Jordan");
    o = simulateApiPut(o, { dealOwner: "" });
    expect(o.dealOwner).toBeNull();
  });
});

describe("Deal owner — display flow (board card + table cell)", () => {
  it("renders a badge for every order (even without a deal owner)", () => {
    const orders = [
      makeOrder({ id: "a", dealOwner: "Sam" }),
      makeOrder({ id: "b", dealOwner: "Jordan" }),
      makeOrder({ id: "c", dealOwner: "Alex" }),
      makeOrder({ id: "d", dealOwner: null }),
      makeOrder({ id: "e", dealOwner: "Someone else" }),
    ];
    const labels = orders.map((o) => getDealOwnerBadge(o.dealOwner).label);
    expect(labels).toEqual(["Sam", "Jordan", "Alex", "Other", "Other"]);
  });

  it("renders each of the three named owners with a distinct color class", () => {
    const orders = [
      makeOrder({ dealOwner: "Sam" }),
      makeOrder({ dealOwner: "Jordan" }),
      makeOrder({ dealOwner: "Alex" }),
    ];
    const classes = orders.map((o) => getDealOwnerBadge(o.dealOwner).className);
    expect(new Set(classes).size).toBe(3);
  });

  it("unknown / legacy owner values bucket into Other", () => {
    const legacy = makeOrder({ dealOwner: "Alex" });
    expect(getDealOwnerBadge(legacy.dealOwner).label).toBe("Other");
  });

  it("case-insensitive matching means 'heidi' and 'HEIDI' both display as Sam", () => {
    expect(getDealOwnerBadge("heidi").label).toBe("Sam");
    expect(getDealOwnerBadge("HEIDI").label).toBe("Sam");
  });
});

describe("Deal owner — end-to-end: save → fetch → display", () => {
  it("selecting Sam in the dropdown shows a Sam badge after the server round-trip", () => {
    let order = makeOrder({ dealOwner: null });
    expect(getDealOwnerBadge(order.dealOwner).label).toBe("Other");

    const selected = DEAL_OWNER_OPTIONS.find((o) => o.label === "Sam")!;
    order = simulateApiPut(order, { dealOwner: selected.value });

    expect(order.dealOwner).toBe("Sam");
    expect(getDealOwnerBadge(order.dealOwner).label).toBe("Sam");
  });

  it("selecting Other clears the field and still renders an Other badge", () => {
    let order = makeOrder({ dealOwner: "Alex" });
    const other = DEAL_OWNER_OPTIONS.find((o) => o.label === "Other")!;
    order = simulateApiPut(order, { dealOwner: other.value });

    expect(order.dealOwner).toBeNull();
    expect(getDealOwnerBadge(order.dealOwner).label).toBe("Other");
  });

  it("all four dropdown options round-trip correctly to their displayed badge", () => {
    for (const opt of DEAL_OWNER_OPTIONS) {
      const order = simulateApiPut(makeOrder(), { dealOwner: opt.value });
      expect(getDealOwnerBadge(order.dealOwner).label).toBe(opt.label);
    }
  });
});

describe("Deal owner — independence from client.accountManager", () => {
  it("dealOwner is stored on the order, independent of the client", () => {
    const o1 = makeOrder({ id: "o1", dealOwner: "Sam" });
    const o2 = makeOrder({ id: "o2", dealOwner: "Alex" });
    expect(o1.client.id).toBe(o2.client.id); // same client
    expect(o1.dealOwner).not.toBe(o2.dealOwner); // but different owners
  });

  it("two deals for the same client can have different owners", () => {
    const client = { id: "c-shared", name: "Shared Client" };
    const o1 = makeOrder({ id: "o1", client, dealOwner: "Jordan" });
    const o2 = makeOrder({ id: "o2", client, dealOwner: "Sam" });
    expect(getDealOwnerBadge(o1.dealOwner).label).toBe("Jordan");
    expect(getDealOwnerBadge(o2.dealOwner).label).toBe("Sam");
  });
});

/**
 * Simulates the optimistic-override layer in OrderBoardView:
 * server data is layered with an in-memory "optimisticOwners" map so the
 * badge flips instantly on click; the map entry is cleared once the PUT
 * resolves (success or failure) so the server becomes the source of truth.
 */
function applyOptimistic(
  serverOrders: BoardOrder[],
  optimisticOwners: Record<string, string | null>
): BoardOrder[] {
  return serverOrders.map((o) =>
    Object.prototype.hasOwnProperty.call(optimisticOwners, o.id)
      ? { ...o, dealOwner: optimisticOwners[o.id] }
      : o
  );
}

describe("Deal owner — optimistic UI overlay", () => {
  it("displays the picked owner before the server responds", () => {
    const server = [makeOrder({ id: "o1", dealOwner: null })];
    const optimistic = { o1: "Sam" };
    const rendered = applyOptimistic(server, optimistic);
    expect(rendered[0].dealOwner).toBe("Sam");
    expect(getDealOwnerBadge(rendered[0].dealOwner).label).toBe("Sam");
  });

  it("distinguishes 'pick Other' (null override) from 'no override'", () => {
    const server = [makeOrder({ id: "o1", dealOwner: "Sam" })];
    const withOverride = applyOptimistic(server, { o1: null });
    const withoutOverride = applyOptimistic(server, {});
    expect(withOverride[0].dealOwner).toBeNull();
    expect(withoutOverride[0].dealOwner).toBe("Sam");
  });

  it("after PUT success + override cleared + server re-fetched, final state matches server", () => {
    let server = [makeOrder({ id: "o1", dealOwner: null })];
    // 1. user picks Alex → optimistic applied
    let optimistic: Record<string, string | null> = { o1: "Alex" };
    expect(applyOptimistic(server, optimistic)[0].dealOwner).toBe("Alex");

    // 2. server PUT succeeds → re-fetched list has Alex
    server = [makeOrder({ id: "o1", dealOwner: "Alex" })];
    // 3. override cleared
    optimistic = {};
    expect(applyOptimistic(server, optimistic)[0].dealOwner).toBe("Alex");
  });

  it("after PUT failure + override cleared, UI reverts to server's original value", () => {
    const server = [makeOrder({ id: "o1", dealOwner: "Jordan" })];
    // user picked Alex (optimistic), PUT failed, override cleared
    let optimistic: Record<string, string | null> = { o1: "Alex" };
    expect(applyOptimistic(server, optimistic)[0].dealOwner).toBe("Alex");
    optimistic = {};
    expect(applyOptimistic(server, optimistic)[0].dealOwner).toBe("Jordan");
  });

  it("only the chosen card is overridden; siblings stay untouched", () => {
    const server = [
      makeOrder({ id: "a", dealOwner: "Sam" }),
      makeOrder({ id: "b", dealOwner: "Jordan" }),
      makeOrder({ id: "c", dealOwner: null }),
    ];
    const optimistic = { b: "Alex" };
    const rendered = applyOptimistic(server, optimistic);
    expect(rendered.find((o) => o.id === "a")!.dealOwner).toBe("Sam");
    expect(rendered.find((o) => o.id === "b")!.dealOwner).toBe("Alex");
    expect(rendered.find((o) => o.id === "c")!.dealOwner).toBeNull();
  });
});

describe("Deal owner — filter / count use cases", () => {
  it("can count orders per owner bucket", () => {
    const orders = [
      makeOrder({ id: "1", dealOwner: "Sam" }),
      makeOrder({ id: "2", dealOwner: "Sam" }),
      makeOrder({ id: "3", dealOwner: "Jordan" }),
      makeOrder({ id: "4", dealOwner: null }),
      makeOrder({ id: "5", dealOwner: "Unknown person" }),
    ];
    const counts: Record<string, number> = { Sam: 0, Jordan: 0, Alex: 0, Other: 0 };
    for (const o of orders) counts[getDealOwnerBadge(o.dealOwner).label]++;
    expect(counts).toEqual({ Sam: 2, Jordan: 1, Alex: 0, Other: 2 });
  });

  it("filters orders by owner label", () => {
    const orders = [
      makeOrder({ id: "1", dealOwner: "Sam" }),
      makeOrder({ id: "2", dealOwner: "Alex" }),
      makeOrder({ id: "3", dealOwner: null }),
    ];
    const onlyOther = orders.filter(
      (o) => getDealOwnerBadge(o.dealOwner).label === "Other"
    );
    expect(onlyOther).toHaveLength(1);
    expect(onlyOther[0].id).toBe("3");
  });
});
