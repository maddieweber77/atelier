import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/manufacturer-auth";

describe("hashPassword", () => {
  it("returns a string containing salt and hash separated by colon", async () => {
    const hash = await hashPassword("testpassword");
    const parts = hash.split(":");
    expect(parts).toHaveLength(2);
    expect(parts[0].length).toBeGreaterThan(0); // salt
    expect(parts[1].length).toBeGreaterThan(0); // hash
  });

  it("produces different hashes for the same password (random salt)", async () => {
    const hash1 = await hashPassword("samepassword");
    const hash2 = await hashPassword("samepassword");
    expect(hash1).not.toBe(hash2);
  });

  it("produces different hashes for different passwords", async () => {
    const hash1 = await hashPassword("password1");
    const hash2 = await hashPassword("password2");
    // Different passwords should produce different hash portions
    const hashPart1 = hash1.split(":")[1];
    const hashPart2 = hash2.split(":")[1];
    expect(hashPart1).not.toBe(hashPart2);
  });

  it("rejects empty string password", async () => {
    await expect(hashPassword("")).rejects.toThrow("Password cannot be empty");
  });

  it("handles very long passwords (256+ chars)", async () => {
    const longPassword = "a".repeat(300);
    const hash = await hashPassword(longPassword);
    expect(hash.split(":")).toHaveLength(2);
    const verified = await verifyPassword(longPassword, hash);
    expect(verified).toBe(true);
  });

  it("handles passwords with special characters", async () => {
    const specialPassword = "p@$$w0rd!#%^&*()_+-=[]{}|;':\",./<>?";
    const hash = await hashPassword(specialPassword);
    const verified = await verifyPassword(specialPassword, hash);
    expect(verified).toBe(true);
  });

  it("handles passwords with unicode characters", async () => {
    const unicodePassword = "contraseña_密码_пароль";
    const hash = await hashPassword(unicodePassword);
    const verified = await verifyPassword(unicodePassword, hash);
    expect(verified).toBe(true);
  });
});

describe("verifyPassword", () => {
  it("returns true for correct password", async () => {
    const hash = await hashPassword("correcthorse");
    const result = await verifyPassword("correcthorse", hash);
    expect(result).toBe(true);
  });

  it("returns false for wrong password", async () => {
    const hash = await hashPassword("correcthorse");
    const result = await verifyPassword("wronghorse", hash);
    expect(result).toBe(false);
  });

  it("returns false for empty password against a valid hash", async () => {
    const hash = await hashPassword("realpassword");
    const result = await verifyPassword("", hash);
    expect(result).toBe(false);
  });

  it("returns false for tampered hash string", async () => {
    const hash = await hashPassword("mypassword");
    const tampered = hash.replace(/[a-f]/g, "0"); // corrupt the hash
    const result = await verifyPassword("mypassword", tampered);
    expect(result).toBe(false);
  });

  it("returns false when stored hash is empty", async () => {
    const result = await verifyPassword("password", "");
    expect(result).toBe(false);
  });

  it("returns false when stored hash has no colon separator", async () => {
    const result = await verifyPassword("password", "nocolonhere");
    expect(result).toBe(false);
  });
});
