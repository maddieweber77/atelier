import { describe, it, expect } from "vitest";
import {
  getDealOwnerBadge,
  DEAL_OWNER_OPTIONS,
} from "@/components/orders/board-utils";

describe("getDealOwnerBadge", () => {
  it("returns Sam badge with periwinkle/blue classes", () => {
    const b = getDealOwnerBadge("Sam");
    expect(b.label).toBe("Sam");
    expect(b.className).toContain("bg-periwinkle-50");
    expect(b.className).toContain("text-blue");
  });

  it("returns Jordan badge with lavender/navy classes", () => {
    const b = getDealOwnerBadge("Jordan");
    expect(b.label).toBe("Jordan");
    expect(b.className).toContain("bg-lavender-50");
    expect(b.className).toContain("text-navy");
  });

  it("returns Alex badge with amber/warning classes", () => {
    const b = getDealOwnerBadge("Alex");
    expect(b.label).toBe("Alex");
    expect(b.className).toContain("bg-amber-50");
    expect(b.className).toContain("text-status-warning");
  });

  it("returns Other badge for null", () => {
    const b = getDealOwnerBadge(null);
    expect(b.label).toBe("Other");
    expect(b.className).toContain("bg-neutral-100");
  });

  it("returns Other badge for undefined", () => {
    const b = getDealOwnerBadge(undefined);
    expect(b.label).toBe("Other");
  });

  it("returns Other badge for empty string", () => {
    const b = getDealOwnerBadge("");
    expect(b.label).toBe("Other");
  });

  it("returns Other badge for whitespace-only string", () => {
    const b = getDealOwnerBadge("   ");
    expect(b.label).toBe("Other");
  });

  it("returns Other badge for an unknown name", () => {
    const b = getDealOwnerBadge("Charlotte");
    expect(b.label).toBe("Other");
    expect(b.className).toContain("bg-neutral-100");
  });

  it("matches names case-insensitively", () => {
    expect(getDealOwnerBadge("sam").label).toBe("Sam");
    expect(getDealOwnerBadge("JORDAN").label).toBe("Jordan");
    expect(getDealOwnerBadge("aLeX").label).toBe("Alex");
  });

  it("trims surrounding whitespace before matching", () => {
    expect(getDealOwnerBadge("  Sam  ").label).toBe("Sam");
    expect(getDealOwnerBadge("\tJordan\n").label).toBe("Jordan");
  });

  it("returns four distinct color classNames across the four labels", () => {
    const classNames = [
      getDealOwnerBadge("Sam").className,
      getDealOwnerBadge("Jordan").className,
      getDealOwnerBadge("Alex").className,
      getDealOwnerBadge(null).className,
    ];
    expect(new Set(classNames).size).toBe(4);
  });
});

describe("DEAL_OWNER_OPTIONS", () => {
  it("exposes exactly four options", () => {
    expect(DEAL_OWNER_OPTIONS).toHaveLength(4);
  });

  it("maps Sam / Jordan / Alex to their own names and Other to empty string", () => {
    const byLabel = Object.fromEntries(DEAL_OWNER_OPTIONS.map((o) => [o.label, o.value]));
    expect(byLabel.Sam).toBe("Sam");
    expect(byLabel.Jordan).toBe("Jordan");
    expect(byLabel.Alex).toBe("Alex");
    expect(byLabel.Other).toBe("");
  });

  it("every option label round-trips through getDealOwnerBadge", () => {
    for (const opt of DEAL_OWNER_OPTIONS) {
      const badge = getDealOwnerBadge(opt.value || null);
      expect(badge.label).toBe(opt.label);
    }
  });
});
