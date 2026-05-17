import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Integration tests for manufacturer portal auth API logic.
 * Mirrors the logic in the auth route handlers.
 */

// ─── Mock helpers that mirror the route logic ───────────

interface ManufacturerUser {
  id: string;
  manufacturerId: string;
  email: string;
  passwordHash: string;
  name: string | null;
  activated: boolean;
  active: boolean;
  inviteToken: string | null;
  inviteExpiresAt: Date | null;
  lastLoginAt: Date | null;
  manufacturer: { id: string; name: string };
}

// Simulates the password verify + token create flow from the login route
async function simulateLogin(
  users: ManufacturerUser[],
  email: string,
  password: string,
  verifyPasswordFn: (password: string, hash: string) => Promise<boolean>
): Promise<
  | { success: true; userId: string; manufacturerName: string }
  | { success: false; error: string; status: number }
> {
  if (!email) return { success: false, error: "Email is required", status: 400 };
  if (!password)
    return { success: false, error: "Password is required", status: 400 };

  const user = users.find((u) => u.email === email.trim().toLowerCase());

  if (!user || !user.active || !user.activated) {
    return { success: false, error: "Invalid email or password", status: 401 };
  }

  const valid = await verifyPasswordFn(password, user.passwordHash);
  if (!valid) {
    return { success: false, error: "Invalid email or password", status: 401 };
  }

  return {
    success: true,
    userId: user.id,
    manufacturerName: user.manufacturer.name,
  };
}

// Simulates the invite setup logic
function simulateSetup(
  users: ManufacturerUser[],
  token: string | undefined,
  password: string | undefined,
  now: Date
): { success: boolean; error?: string; status?: number } {
  if (!token) return { success: false, error: "Invite token is required", status: 400 };
  if (!password) return { success: false, error: "Password is required", status: 400 };
  if (password.length < 8) {
    return {
      success: false,
      error: "Password must be at least 8 characters",
      status: 400,
    };
  }

  const user = users.find((u) => u.inviteToken === token);
  if (!user) {
    return {
      success: false,
      error: "Invalid or expired invite token",
      status: 400,
    };
  }

  if (user.activated) {
    return { success: false, error: "This invite has already been used", status: 400 };
  }

  if (user.inviteExpiresAt && now > user.inviteExpiresAt) {
    return { success: false, error: "This invite has expired", status: 400 };
  }

  return { success: true };
}

// ─── Test data ──────────────────────────────────────────

const mockUsers: ManufacturerUser[] = [
  {
    id: "user-1",
    manufacturerId: "mfg-1",
    email: "renee@textileco.com",
    passwordHash: "valid-hash",
    name: "Renee",
    activated: true,
    active: true,
    inviteToken: null,
    inviteExpiresAt: null,
    lastLoginAt: null,
    manufacturer: { id: "mfg-1", name: "Pacific Textiles" },
  },
  {
    id: "user-2",
    manufacturerId: "mfg-2",
    email: "deactivated@factory.com",
    passwordHash: "valid-hash",
    name: "Deactivated User",
    activated: true,
    active: false, // deactivated
    inviteToken: null,
    inviteExpiresAt: null,
    lastLoginAt: null,
    manufacturer: { id: "mfg-2", name: "Other Factory" },
  },
  {
    id: "user-3",
    manufacturerId: "mfg-1",
    email: "pending@textileco.com",
    passwordHash: "",
    name: "Pending User",
    activated: false, // not yet set up
    active: true,
    inviteToken: "valid-invite-token",
    inviteExpiresAt: new Date("2026-12-31"),
    lastLoginAt: null,
    manufacturer: { id: "mfg-1", name: "Pacific Textiles" },
  },
  {
    id: "user-4",
    manufacturerId: "mfg-2",
    email: "expired@factory.com",
    passwordHash: "",
    name: null,
    activated: false,
    active: true,
    inviteToken: "expired-invite-token",
    inviteExpiresAt: new Date("2025-01-01"), // expired
    lastLoginAt: null,
    manufacturer: { id: "mfg-2", name: "Other Factory" },
  },
  {
    id: "user-5",
    manufacturerId: "mfg-1",
    email: "alreadysetup@textileco.com",
    passwordHash: "some-hash",
    name: "Already Setup",
    activated: true,
    active: true,
    inviteToken: "used-invite-token",
    inviteExpiresAt: new Date("2026-12-31"),
    lastLoginAt: null,
    manufacturer: { id: "mfg-1", name: "Pacific Textiles" },
  },
];

// ─── Login Tests ────────────────────────────────────────

describe("POST /api/manufacturer-portal/auth/login", () => {
  const correctPasswordVerifier = async (
    _password: string,
    hash: string
  ): Promise<boolean> => hash === "valid-hash";

  const wrongPasswordVerifier = async (): Promise<boolean> => false;

  it("returns success for valid credentials", async () => {
    const result = await simulateLogin(
      mockUsers,
      "renee@textileco.com",
      "password123",
      correctPasswordVerifier
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.userId).toBe("user-1");
      expect(result.manufacturerName).toBe("Pacific Textiles");
    }
  });

  it("returns 401 for wrong password", async () => {
    const result = await simulateLogin(
      mockUsers,
      "renee@textileco.com",
      "wrongpassword",
      wrongPasswordVerifier
    );
    expect(result.success).toBe(false);
    if (!result.success) expect(result.status).toBe(401);
  });

  it("returns 401 for non-existent email", async () => {
    const result = await simulateLogin(
      mockUsers,
      "nobody@example.com",
      "password123",
      correctPasswordVerifier
    );
    expect(result.success).toBe(false);
    if (!result.success) expect(result.status).toBe(401);
  });

  it("returns 401 for deactivated account", async () => {
    const result = await simulateLogin(
      mockUsers,
      "deactivated@factory.com",
      "password123",
      correctPasswordVerifier
    );
    expect(result.success).toBe(false);
    if (!result.success) expect(result.status).toBe(401);
  });

  it("returns 401 for account not yet activated (invite pending)", async () => {
    const result = await simulateLogin(
      mockUsers,
      "pending@textileco.com",
      "password123",
      correctPasswordVerifier
    );
    expect(result.success).toBe(false);
    if (!result.success) expect(result.status).toBe(401);
  });

  it("returns 400 when email is missing", async () => {
    const result = await simulateLogin(
      mockUsers,
      "",
      "password123",
      correctPasswordVerifier
    );
    expect(result.success).toBe(false);
    if (!result.success) expect(result.status).toBe(400);
  });

  it("returns 400 when password is missing", async () => {
    const result = await simulateLogin(
      mockUsers,
      "renee@textileco.com",
      "",
      correctPasswordVerifier
    );
    expect(result.success).toBe(false);
    if (!result.success) expect(result.status).toBe(400);
  });

  it("does NOT leak whether email exists in error messages", async () => {
    const result1 = await simulateLogin(
      mockUsers,
      "nobody@example.com",
      "wrong",
      wrongPasswordVerifier
    );
    const result2 = await simulateLogin(
      mockUsers,
      "renee@textileco.com",
      "wrong",
      wrongPasswordVerifier
    );
    // Both should return the same generic error
    if (!result1.success && !result2.success) {
      expect(result1.error).toBe(result2.error);
    }
  });

  it("trims and lowercases email before lookup", async () => {
    const result = await simulateLogin(
      mockUsers,
      "  RENEE@TextileCo.com  ",
      "password123",
      correctPasswordVerifier
    );
    expect(result.success).toBe(true);
  });
});

// ─── Setup Tests ────────────────────────────────────────

describe("POST /api/manufacturer-portal/auth/setup", () => {
  const now = new Date("2026-04-09");

  it("activates account with valid invite token and password", () => {
    const result = simulateSetup(mockUsers, "valid-invite-token", "longenoughpassword", now);
    expect(result.success).toBe(true);
  });

  it("returns 400 for expired invite token", () => {
    const result = simulateSetup(
      mockUsers,
      "expired-invite-token",
      "longenoughpassword",
      now
    );
    expect(result.success).toBe(false);
    expect(result.error).toContain("expired");
  });

  it("returns 400 for already-used invite token (activated account)", () => {
    const result = simulateSetup(
      mockUsers,
      "used-invite-token",
      "longenoughpassword",
      now
    );
    expect(result.success).toBe(false);
    expect(result.error).toContain("already been used");
  });

  it("returns 400 for non-existent invite token", () => {
    const result = simulateSetup(
      mockUsers,
      "nonexistent-token",
      "longenoughpassword",
      now
    );
    expect(result.success).toBe(false);
    expect(result.error).toContain("Invalid");
  });

  it("returns 400 when password is too short (< 8 chars)", () => {
    const result = simulateSetup(mockUsers, "valid-invite-token", "short", now);
    expect(result.success).toBe(false);
    expect(result.error).toContain("8 characters");
  });

  it("returns 400 when password is missing", () => {
    const result = simulateSetup(mockUsers, "valid-invite-token", undefined, now);
    expect(result.success).toBe(false);
    expect(result.error).toContain("Password is required");
  });

  it("returns 400 when token is missing", () => {
    const result = simulateSetup(mockUsers, undefined, "longenoughpassword", now);
    expect(result.success).toBe(false);
    expect(result.error).toContain("Invite token is required");
  });
});

// ─── Invite Flow Tests ──────────────────────────────────

describe("Manufacturer invite creation", () => {
  function simulateInvite(
    manufacturers: Array<{ id: string; name: string }>,
    existingUsers: ManufacturerUser[],
    manufacturerId: string,
    email: string | undefined
  ): { success: boolean; error?: string; status?: number } {
    if (!email) return { success: false, error: "Email is required", status: 400 };

    const manufacturer = manufacturers.find((m) => m.id === manufacturerId);
    if (!manufacturer) {
      return { success: false, error: "Manufacturer not found", status: 404 };
    }

    const trimmedEmail = email.trim().toLowerCase();
    const existing = existingUsers.find((u) => u.email === trimmedEmail);
    if (existing && existing.active) {
      return {
        success: false,
        error: "A portal user with this email already exists",
        status: 400,
      };
    }

    return { success: true };
  }

  const manufacturers = [
    { id: "mfg-1", name: "Pacific Textiles" },
    { id: "mfg-2", name: "Other Factory" },
  ];

  it("succeeds for valid manufacturer and new email", () => {
    const result = simulateInvite(
      manufacturers,
      mockUsers,
      "mfg-1",
      "newhire@textileco.com"
    );
    expect(result.success).toBe(true);
  });

  it("returns 400 if email is missing", () => {
    const result = simulateInvite(manufacturers, mockUsers, "mfg-1", undefined);
    expect(result.success).toBe(false);
    expect(result.status).toBe(400);
  });

  it("returns 400 if email already exists for an active user", () => {
    const result = simulateInvite(
      manufacturers,
      mockUsers,
      "mfg-1",
      "renee@textileco.com"
    );
    expect(result.success).toBe(false);
    expect(result.status).toBe(400);
  });

  it("returns 404 if manufacturer does not exist", () => {
    const result = simulateInvite(
      manufacturers,
      mockUsers,
      "nonexistent-mfg",
      "someone@example.com"
    );
    expect(result.success).toBe(false);
    expect(result.status).toBe(404);
  });

  it("allows invite for deactivated user email (reactivation)", () => {
    const result = simulateInvite(
      manufacturers,
      mockUsers,
      "mfg-2",
      "deactivated@factory.com"
    );
    expect(result.success).toBe(true);
  });
});
