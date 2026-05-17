import { describe, it, expect } from "vitest";

/**
 * Tests for deal name field logic — validation, display, and form behavior.
 */

interface OrderInput {
  clientId: string;
  dealName?: string;
}

/** Simulates the form validation: dealName is required for new orders */
function validateNewOrder(input: OrderInput): { valid: boolean; error?: string } {
  if (!input.clientId) return { valid: false, error: "Client is required" };
  if (!input.dealName?.trim()) return { valid: false, error: "Deal name is required" };
  return { valid: true };
}

/** Simulates the submit button disabled state */
function isSubmitDisabled(clientId: string, dealName: string, saving: boolean): boolean {
  return saving || !clientId || !dealName.trim();
}

/** Simulates the board card display name */
function getDisplayName(clientName: string, dealName: string | null): string {
  return clientName + (dealName ? ` — ${dealName}` : "");
}

describe("Deal name — form validation", () => {
  it("rejects order without deal name", () => {
    const result = validateNewOrder({ clientId: "c1" });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Deal name");
  });

  it("rejects order with empty deal name", () => {
    const result = validateNewOrder({ clientId: "c1", dealName: "" });
    expect(result.valid).toBe(false);
  });

  it("rejects order with whitespace-only deal name", () => {
    const result = validateNewOrder({ clientId: "c1", dealName: "   " });
    expect(result.valid).toBe(false);
  });

  it("accepts order with valid deal name", () => {
    const result = validateNewOrder({ clientId: "c1", dealName: "Spring Sweaters" });
    expect(result.valid).toBe(true);
  });

  it("still requires clientId", () => {
    const result = validateNewOrder({ clientId: "", dealName: "Spring Sweaters" });
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Client");
  });
});

describe("Deal name — submit button state", () => {
  it("disabled when deal name is empty", () => {
    expect(isSubmitDisabled("c1", "", false)).toBe(true);
  });

  it("disabled when deal name is whitespace", () => {
    expect(isSubmitDisabled("c1", "   ", false)).toBe(true);
  });

  it("disabled when client is empty", () => {
    expect(isSubmitDisabled("", "Spring Sweaters", false)).toBe(true);
  });

  it("disabled when saving", () => {
    expect(isSubmitDisabled("c1", "Spring Sweaters", true)).toBe(true);
  });

  it("enabled when all fields are filled", () => {
    expect(isSubmitDisabled("c1", "Spring Sweaters", false)).toBe(false);
  });

  it("disabled when both client and deal name are empty", () => {
    expect(isSubmitDisabled("", "", false)).toBe(true);
  });
});

describe("Deal name — board card display", () => {
  it("shows client name with deal name", () => {
    expect(getDisplayName("Brush Creek Ranch", "Spring Sweaters")).toBe("Brush Creek Ranch — Spring Sweaters");
  });

  it("shows only client name when deal name is null", () => {
    expect(getDisplayName("Brush Creek Ranch", null)).toBe("Brush Creek Ranch");
  });

  it("shows only client name when deal name is empty string", () => {
    // Empty string is falsy, treated like null
    expect(getDisplayName("Brush Creek Ranch", "")).toBe("Brush Creek Ranch");
  });

  it("handles long deal names", () => {
    const long = "Custom Embroidered Holiday Pajamas for Executive Team";
    expect(getDisplayName("Deer Valley", long)).toBe(`Deer Valley — ${long}`);
  });
});
