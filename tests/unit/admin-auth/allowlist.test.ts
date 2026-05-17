import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  getAllowedEmails,
  isEmailAllowed,
  isPublicAdminPath,
} from "@/lib/admin-auth";

const ORIGINAL = process.env.ALLOWED_EMAILS;

beforeEach(() => {
  delete process.env.ALLOWED_EMAILS;
});

afterEach(() => {
  if (ORIGINAL === undefined) {
    delete process.env.ALLOWED_EMAILS;
  } else {
    process.env.ALLOWED_EMAILS = ORIGINAL;
  }
});

describe("getAllowedEmails", () => {
  it("returns an empty set when ALLOWED_EMAILS is unset", () => {
    expect(getAllowedEmails().size).toBe(0);
  });

  it("returns an empty set when ALLOWED_EMAILS is empty string", () => {
    process.env.ALLOWED_EMAILS = "";
    expect(getAllowedEmails().size).toBe(0);
  });

  it("parses a single email", () => {
    process.env.ALLOWED_EMAILS = "admin@atelier.example";
    expect(getAllowedEmails()).toEqual(new Set(["admin@atelier.example"]));
  });

  it("parses multiple comma-separated emails", () => {
    process.env.ALLOWED_EMAILS = "a@x.com,b@x.com,c@x.com";
    expect(getAllowedEmails()).toEqual(
      new Set(["a@x.com", "b@x.com", "c@x.com"]),
    );
  });

  it("trims whitespace around emails", () => {
    process.env.ALLOWED_EMAILS = "  a@x.com  ,  b@x.com  ";
    expect(getAllowedEmails()).toEqual(new Set(["a@x.com", "b@x.com"]));
  });

  it("lowercases emails for case-insensitive comparison", () => {
    process.env.ALLOWED_EMAILS = "Admin@Atelier.Example";
    expect(getAllowedEmails()).toEqual(new Set(["admin@atelier.example"]));
  });

  it("ignores empty entries from trailing or doubled commas", () => {
    process.env.ALLOWED_EMAILS = "a@x.com,,b@x.com,";
    expect(getAllowedEmails()).toEqual(new Set(["a@x.com", "b@x.com"]));
  });
});

describe("isEmailAllowed", () => {
  it("returns false for null", () => {
    process.env.ALLOWED_EMAILS = "a@x.com";
    expect(isEmailAllowed(null)).toBe(false);
  });

  it("returns false for undefined", () => {
    process.env.ALLOWED_EMAILS = "a@x.com";
    expect(isEmailAllowed(undefined)).toBe(false);
  });

  it("returns false for empty string", () => {
    process.env.ALLOWED_EMAILS = "a@x.com";
    expect(isEmailAllowed("")).toBe(false);
  });

  it("returns false when allowlist is empty (fail closed)", () => {
    expect(isEmailAllowed("anyone@anywhere.com")).toBe(false);
  });

  it("returns true for an exact match", () => {
    process.env.ALLOWED_EMAILS = "admin@atelier.example";
    expect(isEmailAllowed("admin@atelier.example")).toBe(true);
  });

  it("returns true for case-different match (input uppercase)", () => {
    process.env.ALLOWED_EMAILS = "admin@atelier.example";
    expect(isEmailAllowed("ADMIN@ATELIER.EXAMPLE")).toBe(true);
  });

  it("returns true for case-different match (env uppercase)", () => {
    process.env.ALLOWED_EMAILS = "ADMIN@ATELIER.EXAMPLE";
    expect(isEmailAllowed("admin@atelier.example")).toBe(true);
  });

  it("returns false for an email not on the list", () => {
    process.env.ALLOWED_EMAILS = "allowed@x.com";
    expect(isEmailAllowed("intruder@x.com")).toBe(false);
  });

  it("returns false for a near-match (extra char)", () => {
    process.env.ALLOWED_EMAILS = "admin@atelier.example";
    expect(isEmailAllowed("admin@atelier.exampleo")).toBe(false);
  });

  it("returns true when matching one of many allowed", () => {
    process.env.ALLOWED_EMAILS = "a@x.com,b@x.com,c@x.com";
    expect(isEmailAllowed("b@x.com")).toBe(true);
  });
});

describe("isPublicAdminPath", () => {
  it("treats /login as public", () => {
    expect(isPublicAdminPath("/login")).toBe(true);
  });

  it("treats /api/auth/callback/google as public (OAuth callback)", () => {
    expect(isPublicAdminPath("/api/auth/callback/google")).toBe(true);
  });

  it("treats /api/auth/session as public", () => {
    expect(isPublicAdminPath("/api/auth/session")).toBe(true);
  });

  it("treats /api/auth/signin as public", () => {
    expect(isPublicAdminPath("/api/auth/signin")).toBe(true);
  });

  it("does NOT treat /orders as public", () => {
    expect(isPublicAdminPath("/orders")).toBe(false);
  });

  it("does NOT treat / as public", () => {
    expect(isPublicAdminPath("/")).toBe(false);
  });

  it("does NOT treat /api/orders as public", () => {
    expect(isPublicAdminPath("/api/orders")).toBe(false);
  });

  it("does NOT treat /clients as public", () => {
    expect(isPublicAdminPath("/clients")).toBe(false);
  });

  it("does NOT treat /api/authsomething (lookalike) as public", () => {
    // /api/auth/ requires trailing slash; /api/authentication should NOT match
    expect(isPublicAdminPath("/api/authentication")).toBe(false);
  });
});
