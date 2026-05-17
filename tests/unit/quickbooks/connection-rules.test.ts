import { describe, it, expect } from "vitest";
import { computeNextFlags } from "@/lib/qb-connection-rules";

describe("computeNextFlags", () => {
  const base = { isPrimary: false, readOnly: false, active: true };

  // ─── No-op + simple cases ────────────────────────────────────
  it("returns existing state when patch is empty", () => {
    expect(computeNextFlags(base, {})).toEqual(base);
  });

  it("sets isPrimary when patched", () => {
    expect(computeNextFlags(base, { isPrimary: true })).toEqual({
      isPrimary: true,
      readOnly: false,
      active: true,
    });
  });

  it("sets readOnly when patched", () => {
    expect(computeNextFlags(base, { readOnly: true })).toEqual({
      isPrimary: false,
      readOnly: true,
      active: true,
    });
  });

  it("clears active when patched", () => {
    expect(computeNextFlags(base, { active: false })).toEqual({
      isPrimary: false,
      readOnly: false,
      active: false,
    });
  });

  // ─── Invariant: isPrimary + readOnly is impossible ──────────
  it("when readOnly=true explicit, primary is cleared", () => {
    const existing = { isPrimary: true, readOnly: false, active: true };
    expect(computeNextFlags(existing, { readOnly: true })).toEqual({
      isPrimary: false,
      readOnly: true,
      active: true,
    });
  });

  it("when isPrimary=true explicit (and existing was readOnly), readOnly is cleared", () => {
    const existing = { isPrimary: false, readOnly: true, active: true };
    expect(computeNextFlags(existing, { isPrimary: true })).toEqual({
      isPrimary: true,
      readOnly: false,
      active: true,
    });
  });

  it("when patch sets both isPrimary=true AND readOnly=true, readOnly wins (defensive)", () => {
    // Ambiguous input — we err on the side of NOT writing.
    expect(
      computeNextFlags(base, { isPrimary: true, readOnly: true }),
    ).toEqual({ isPrimary: false, readOnly: true, active: true });
  });

  // ─── Invariant: inactive can't be primary ────────────────────
  it("deactivating a primary clears the primary flag", () => {
    const existing = { isPrimary: true, readOnly: false, active: true };
    expect(computeNextFlags(existing, { active: false })).toEqual({
      isPrimary: false,
      readOnly: false,
      active: false,
    });
  });

  it("trying to promote an inactive connection to primary fails (active wins, primary cleared)", () => {
    const existing = { isPrimary: false, readOnly: false, active: false };
    expect(computeNextFlags(existing, { isPrimary: true })).toEqual({
      isPrimary: false,
      readOnly: false,
      active: false,
    });
  });

  it("re-activating an old connection does NOT automatically restore primary", () => {
    const existing = { isPrimary: false, readOnly: true, active: false };
    expect(computeNextFlags(existing, { active: true })).toEqual({
      isPrimary: false,
      readOnly: true,
      active: true,
    });
  });

  // ─── Edge cases ──────────────────────────────────────────────
  it("preserves state fields not mentioned in patch", () => {
    const existing = { isPrimary: true, readOnly: false, active: true };
    expect(computeNextFlags(existing, { active: true })).toEqual(existing);
  });

  it("simultaneous active=false and isPrimary=true → active=false, primary cleared", () => {
    const existing = { isPrimary: false, readOnly: false, active: true };
    expect(
      computeNextFlags(existing, { isPrimary: true, active: false }),
    ).toEqual({ isPrimary: false, readOnly: false, active: false });
  });
});
