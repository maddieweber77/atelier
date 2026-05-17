import { describe, it, expect } from "vitest";
import type { UserRole } from "@/lib/admin-auth";

/**
 * Tests for the pure decision logic inside the React role-gating components.
 *
 * The components themselves are thin wrappers around useUserRole() + a
 * simple "should I render?" check. We test the check here as a pure
 * function so we don't need a DOM. Manual verification covers actual
 * rendering — see the verification checklist in the commit message.
 *
 * The functions below mirror exactly what the components do internally.
 * If you change a component's gating logic, change the matching helper
 * here too.
 */

function shouldRenderAdminOnly(role: UserRole | null): boolean {
  return role === "admin";
}

function shouldRenderForRoles(
  allow: ReadonlyArray<UserRole>,
  role: UserRole | null,
): boolean {
  if (!role) return false;
  return allow.includes(role);
}

function shouldShowViewerBanner(role: UserRole | null): boolean {
  return role === "viewer";
}

describe("AdminOnly gating logic", () => {
  it("renders for admin", () => {
    expect(shouldRenderAdminOnly("admin")).toBe(true);
  });

  it("does NOT render for viewer", () => {
    expect(shouldRenderAdminOnly("viewer")).toBe(false);
  });

  it("does NOT render when role is null (loading or unauthenticated)", () => {
    expect(shouldRenderAdminOnly(null)).toBe(false);
  });
});

describe("RoleGate gating logic", () => {
  it("renders when role is in the allow list", () => {
    expect(shouldRenderForRoles(["admin"], "admin")).toBe(true);
    expect(shouldRenderForRoles(["viewer"], "viewer")).toBe(true);
    expect(shouldRenderForRoles(["admin", "viewer"], "viewer")).toBe(true);
    expect(shouldRenderForRoles(["admin", "viewer"], "admin")).toBe(true);
  });

  it("does NOT render when role is missing from allow list", () => {
    expect(shouldRenderForRoles(["admin"], "viewer")).toBe(false);
    expect(shouldRenderForRoles(["viewer"], "admin")).toBe(false);
  });

  it("does NOT render when role is null", () => {
    expect(shouldRenderForRoles(["admin"], null)).toBe(false);
    expect(shouldRenderForRoles(["admin", "viewer"], null)).toBe(false);
  });

  it("does NOT render for empty allow list (regression guard)", () => {
    // If someone accidentally passes [], no role should pass.
    expect(shouldRenderForRoles([], "admin")).toBe(false);
    expect(shouldRenderForRoles([], "viewer")).toBe(false);
    expect(shouldRenderForRoles([], null)).toBe(false);
  });
});

describe("ViewerBanner display logic", () => {
  it("shows for viewer", () => {
    expect(shouldShowViewerBanner("viewer")).toBe(true);
  });

  it("does NOT show for admin", () => {
    expect(shouldShowViewerBanner("admin")).toBe(false);
  });

  it("does NOT show when role is null (loading)", () => {
    // Specifically: don't flash the banner during initial load. The user
    // either is or isn't a viewer; we wait until we know.
    expect(shouldShowViewerBanner(null)).toBe(false);
  });
});
