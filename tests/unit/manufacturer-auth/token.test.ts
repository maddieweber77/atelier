import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  createManufacturerToken,
  verifyManufacturerToken,
} from "@/lib/manufacturer-auth";

// Set AUTH_SECRET for tests
beforeEach(() => {
  process.env.AUTH_SECRET = "test-secret-that-is-long-enough-for-signing";
});

describe("createManufacturerToken", () => {
  it("returns a non-empty string", async () => {
    const token = await createManufacturerToken("user-123", "mfg-456");
    expect(typeof token).toBe("string");
    expect(token.length).toBeGreaterThan(0);
  });

  it("produces a JWT with three dot-separated parts", async () => {
    const token = await createManufacturerToken("user-123", "mfg-456");
    const parts = token.split(".");
    expect(parts).toHaveLength(3);
  });

  it("produces different tokens for different users", async () => {
    const token1 = await createManufacturerToken("user-1", "mfg-1");
    const token2 = await createManufacturerToken("user-2", "mfg-2");
    expect(token1).not.toBe(token2);
  });
});

describe("verifyManufacturerToken", () => {
  it("decodes a valid token and returns { userId, manufacturerId }", async () => {
    const token = await createManufacturerToken("user-123", "mfg-456");
    const payload = await verifyManufacturerToken(token);
    expect(payload).toEqual({
      userId: "user-123",
      manufacturerId: "mfg-456",
    });
  });

  it("returns null for an expired token", async () => {
    vi.useFakeTimers();

    const token = await createManufacturerToken("user-123", "mfg-456");

    // Advance time past the 24-hour expiry
    vi.advanceTimersByTime(25 * 60 * 60 * 1000);

    const payload = await verifyManufacturerToken(token);
    expect(payload).toBeNull();

    vi.useRealTimers();
  });

  it("returns null for a token signed with a different secret", async () => {
    // Create token with one secret
    const token = await createManufacturerToken("user-123", "mfg-456");

    // Change the secret
    process.env.AUTH_SECRET = "completely-different-secret-for-testing";

    const payload = await verifyManufacturerToken(token);
    expect(payload).toBeNull();
  });

  it("returns null for a completely invalid/garbage string", async () => {
    const payload = await verifyManufacturerToken("not.a.real.jwt");
    expect(payload).toBeNull();
  });

  it("returns null for an empty string", async () => {
    const payload = await verifyManufacturerToken("");
    expect(payload).toBeNull();
  });

  it("returns null for a token with tampered payload", async () => {
    const token = await createManufacturerToken("user-123", "mfg-456");
    const parts = token.split(".");

    // Tamper with the payload (middle part)
    const tamperedPayload = Buffer.from(
      JSON.stringify({ userId: "hacker", manufacturerId: "evil" })
    ).toString("base64url");
    const tamperedToken = `${parts[0]}.${tamperedPayload}.${parts[2]}`;

    const payload = await verifyManufacturerToken(tamperedToken);
    expect(payload).toBeNull();
  });

  it("returns a valid payload right before expiry", async () => {
    vi.useFakeTimers();

    const token = await createManufacturerToken("user-123", "mfg-456");

    // Advance to just under 24 hours (23h 59m)
    vi.advanceTimersByTime(23 * 60 * 60 * 1000 + 59 * 60 * 1000);

    const payload = await verifyManufacturerToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.userId).toBe("user-123");

    vi.useRealTimers();
  });
});
