import { describe, it, expect } from "vitest";
import { NAV_ITEMS, filterNavItemsByRole } from "@/components/nav-config";

describe("NAV_ITEMS", () => {
  it("contains the expected primary destinations", () => {
    const hrefs = NAV_ITEMS.map((i) => i.href);
    expect(hrefs).toContain("/");
    expect(hrefs).toContain("/orders");
    expect(hrefs).toContain("/clients");
    expect(hrefs).toContain("/manufacturers");
    expect(hrefs).toContain("/settings");
    expect(hrefs).toContain("/invoices/create");
  });

  it("marks admin-only items with visibility:'admin'", () => {
    const adminOnly = NAV_ITEMS.filter((i) => i.visibility === "admin");
    const adminHrefs = adminOnly.map((i) => i.href);
    expect(adminHrefs).toContain("/settings");
    expect(adminHrefs).toContain("/invoices/create");
  });

  it("every item has a working isActive predicate", () => {
    // Spot-check: dashboard active for "/", orders active for "/orders/abc"
    const dashboard = NAV_ITEMS.find((i) => i.href === "/")!;
    const orders = NAV_ITEMS.find((i) => i.href === "/orders")!;
    expect(dashboard.isActive("/")).toBe(true);
    expect(dashboard.isActive("/orders")).toBe(false);
    expect(orders.isActive("/orders")).toBe(true);
    expect(orders.isActive("/orders/abc-123")).toBe(true);
    expect(orders.isActive("/clients")).toBe(false);
  });
});

describe("filterNavItemsByRole", () => {
  it("returns empty array for null role (not signed in / loading)", () => {
    expect(filterNavItemsByRole(NAV_ITEMS, null)).toEqual([]);
  });

  it("returns ALL items for admin role", () => {
    const result = filterNavItemsByRole(NAV_ITEMS, "admin");
    expect(result.length).toBe(NAV_ITEMS.length);
  });

  it("excludes admin-only items for viewer role", () => {
    const result = filterNavItemsByRole(NAV_ITEMS, "viewer");
    const hrefs = result.map((i) => i.href);
    expect(hrefs).not.toContain("/settings");
    expect(hrefs).not.toContain("/invoices/create");
  });

  it("includes general items for viewer role", () => {
    const result = filterNavItemsByRole(NAV_ITEMS, "viewer");
    const hrefs = result.map((i) => i.href);
    expect(hrefs).toContain("/");
    expect(hrefs).toContain("/orders");
    expect(hrefs).toContain("/clients");
    expect(hrefs).toContain("/manufacturers");
  });

  it("does not mutate the input array", () => {
    const original = [...NAV_ITEMS];
    filterNavItemsByRole(NAV_ITEMS, "viewer");
    expect(NAV_ITEMS).toEqual(original);
  });

  it("returns more items for admin than viewer", () => {
    const admin = filterNavItemsByRole(NAV_ITEMS, "admin");
    const viewer = filterNavItemsByRole(NAV_ITEMS, "viewer");
    expect(admin.length).toBeGreaterThan(viewer.length);
  });

  it("handles an empty items list (regression guard)", () => {
    expect(filterNavItemsByRole([], "admin")).toEqual([]);
    expect(filterNavItemsByRole([], "viewer")).toEqual([]);
    expect(filterNavItemsByRole([], null)).toEqual([]);
  });
});
