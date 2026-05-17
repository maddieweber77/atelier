import { describe, it, expect } from "vitest";

// ─── Email Cleaning (create route logic) ───────────────
// The create route cleans raw email input: splits on commas,
// trims whitespace, removes empty entries, re-joins without spaces.

describe("Email cleaning for QB BillEmail", () => {
  function cleanEmail(raw: string | null): string | null {
    if (!raw) return null;
    return raw.split(",").map((e) => e.trim()).filter(Boolean).join(",");
  }

  it("removes spaces around commas", () => {
    expect(cleanEmail("buyer@store.com , manager@store.com"))
      .toBe("buyer@store.com,manager@store.com");
  });

  it("trims leading/trailing whitespace", () => {
    expect(cleanEmail("  buyer@store.com  ")).toBe("buyer@store.com");
  });

  it("removes empty entries from double commas", () => {
    expect(cleanEmail("a@b.com,,c@d.com")).toBe("a@b.com,c@d.com");
  });

  it("handles single email", () => {
    expect(cleanEmail("buyer@store.com")).toBe("buyer@store.com");
  });

  it("returns null for null input", () => {
    expect(cleanEmail(null)).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(cleanEmail("")).toBeNull();
  });

  it("handles spaces-and-commas-only input", () => {
    expect(cleanEmail(" , , ")).toBe("");
  });
});

// ─── Email Validation (create route logic) ─────────────
// Every email in the comma-separated list must contain an @.
// QB rejects RFC 822 violations with a 400 error.

describe("Email validation before QB create", () => {
  function validateEmails(cleaned: string): string | null {
    const invalid = cleaned.split(",").find((e) => !e.includes("@"));
    return invalid ? `Invalid email address: ${invalid}` : null;
  }

  it("passes for a single valid email", () => {
    expect(validateEmails("buyer@store.com")).toBeNull();
  });

  it("passes for multiple valid emails", () => {
    expect(validateEmails("buyer@store.com,manager@store.com")).toBeNull();
  });

  it("fails for email missing @", () => {
    const err = validateEmails("madmad0789gmail.com");
    expect(err).toContain("madmad0789gmail.com");
  });

  it("fails when one of multiple emails is invalid", () => {
    const err = validateEmails("buyer@store.com,badformat.com");
    expect(err).toContain("badformat.com");
  });

  it("catches the exact bug from the screenshot", () => {
    const err = validateEmails("admin@atelier.example,madmad0789gmail.com");
    expect(err).toContain("madmad0789gmail.com");
  });

  it("passes for email with + alias", () => {
    expect(validateEmails("cara+invoices@brushcreekranch.com")).toBeNull();
  });

  it("passes for email with subdomain", () => {
    expect(validateEmails("buyer@shop.store.com")).toBeNull();
  });
});

// ─── Email Field as Single Source of Truth ──────────────
// The customer Email field in the preview is the ONLY place emails
// are defined. Whatever the user types there is what gets used for:
// 1. BillEmail during invoice creation
// 2. Pre-populated "Send to" field after creation
// 3. ?sendTo= when sending via QB

describe("Email field is single source of truth", () => {
  // Simulates how page.tsx merges parsed emails on load
  function mergeOnParse(primary: string | null, cc: string | null): string | null {
    if (!primary && !cc) return null;
    return [primary, cc].filter(Boolean).join(", ");
  }

  it("merges primary + CC into one field with space after comma", () => {
    expect(mergeOnParse("buyer@store.com", "manager@store.com"))
      .toBe("buyer@store.com, manager@store.com");
  });

  it("shows just primary when no CC", () => {
    expect(mergeOnParse("buyer@store.com", null)).toBe("buyer@store.com");
  });

  it("shows just CC when no primary (edge case)", () => {
    expect(mergeOnParse(null, "manager@store.com")).toBe("manager@store.com");
  });

  it("returns null when neither exists", () => {
    expect(mergeOnParse(null, null)).toBeNull();
  });

  // Simulates the full flow: parse → edit → create → send
  function simulateFlow(params: {
    parsedPrimary: string | null;
    parsedCc: string | null;
    userEditsTo: string | null; // null = no edit
  }) {
    // Step 1: Merge on parse
    let emailField = mergeOnParse(params.parsedPrimary, params.parsedCc);

    // Step 2: User edits (or doesn't)
    if (params.userEditsTo !== null) {
      emailField = params.userEditsTo;
    }

    // Step 3: Clean for create (what create/route.ts does)
    const cleanedForCreate = emailField
      ? emailField.split(",").map((e) => e.trim()).filter(Boolean).join(",")
      : null;

    // Step 4: Pre-populate send-to field
    const sendToField = emailField || "";

    // Step 5: Clean for send (what page.tsx does before sending)
    const cleanedForSend = sendToField.split(",").map((e) => e.trim()).filter(Boolean).join(",");

    return { emailField, cleanedForCreate, sendToField, cleanedForSend };
  }

  it("parsed emails flow through to create and send unchanged", () => {
    const flow = simulateFlow({
      parsedPrimary: "buyer@store.com",
      parsedCc: "manager@store.com",
      userEditsTo: null,
    });
    expect(flow.cleanedForCreate).toBe("buyer@store.com,manager@store.com");
    expect(flow.cleanedForSend).toBe("buyer@store.com,manager@store.com");
  });

  it("user can remove an email before creating", () => {
    const flow = simulateFlow({
      parsedPrimary: "buyer@store.com",
      parsedCc: "manager@store.com",
      userEditsTo: "buyer@store.com",
    });
    expect(flow.cleanedForCreate).toBe("buyer@store.com");
    expect(flow.cleanedForSend).toBe("buyer@store.com");
  });

  it("user can add an email before creating", () => {
    const flow = simulateFlow({
      parsedPrimary: "buyer@store.com",
      parsedCc: null,
      userEditsTo: "buyer@store.com, cfo@store.com",
    });
    expect(flow.cleanedForCreate).toBe("buyer@store.com,cfo@store.com");
    expect(flow.cleanedForSend).toBe("buyer@store.com,cfo@store.com");
  });

  it("user can replace the email entirely", () => {
    const flow = simulateFlow({
      parsedPrimary: "wrong@old.com",
      parsedCc: null,
      userEditsTo: "correct@new.com",
    });
    expect(flow.cleanedForCreate).toBe("correct@new.com");
  });

  it("create and send use the same cleaned value", () => {
    const flow = simulateFlow({
      parsedPrimary: "buyer@store.com",
      parsedCc: "manager@store.com",
      userEditsTo: null,
    });
    expect(flow.cleanedForCreate).toBe(flow.cleanedForSend);
  });
});
