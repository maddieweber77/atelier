import { describe, it, expect } from "vitest";
import { pickPrimary, pickReadable } from "@/lib/quickbooks";

type Auth = { isPrimary: boolean; readOnly: boolean; active: boolean; realmId: string };

function a(partial: Partial<Auth>): Auth {
  return {
    isPrimary: false,
    readOnly: false,
    active: true,
    realmId: "R",
    ...partial,
  };
}

describe("pickPrimary", () => {
  it("returns null for empty list", () => {
    expect(pickPrimary([])).toBeNull();
  });

  it("returns null when no row is marked primary", () => {
    expect(pickPrimary([a({ realmId: "A" }), a({ realmId: "B" })])).toBeNull();
  });

  it("returns the row marked primary", () => {
    const primary = a({ isPrimary: true, realmId: "B" });
    expect(pickPrimary([a({ realmId: "A" }), primary])).toBe(primary);
  });

  it("returns null if the primary row is readOnly (defense in depth)", () => {
    const primary = a({ isPrimary: true, readOnly: true, realmId: "B" });
    expect(pickPrimary([primary])).toBeNull();
  });

  it("returns null if the primary row is inactive", () => {
    const primary = a({ isPrimary: true, active: false, realmId: "B" });
    expect(pickPrimary([primary])).toBeNull();
  });

  it("when multiple rows are primary (data corruption), picks the first valid one", () => {
    const first = a({ isPrimary: true, realmId: "A" });
    const second = a({ isPrimary: true, realmId: "B" });
    expect(pickPrimary([first, second])).toBe(first);
  });
});

describe("pickReadable", () => {
  it("includes all active rows regardless of primary/readOnly", () => {
    const rows = [
      a({ isPrimary: true, realmId: "primary" }),
      a({ readOnly: true, realmId: "old-readonly" }),
      a({ realmId: "neither" }),
    ];
    expect(pickReadable(rows).map((r) => r.realmId)).toEqual([
      "primary",
      "old-readonly",
      "neither",
    ]);
  });

  it("excludes inactive rows", () => {
    const rows = [
      a({ isPrimary: true, realmId: "primary" }),
      a({ active: false, realmId: "gone" }),
    ];
    expect(pickReadable(rows).map((r) => r.realmId)).toEqual(["primary"]);
  });

  it("returns empty when all rows are inactive", () => {
    const rows = [a({ active: false }), a({ active: false })];
    expect(pickReadable(rows)).toEqual([]);
  });
});
