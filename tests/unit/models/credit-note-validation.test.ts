import { describe, it, expect } from "vitest";

describe("Credit note validation", () => {
  function validateCreditNote(params: {
    amount: number;
    reason: string;
    clientId: string;
  }): string | null {
    if (!params.clientId) return "Client is required";
    if (!params.amount || params.amount <= 0) return "Amount must be positive";
    if (!params.reason?.trim()) return "Reason is required";
    return null;
  }

  it("accepts valid credit note", () => {
    expect(validateCreditNote({ amount: 500, reason: "Defective units", clientId: "abc" })).toBeNull();
  });

  it("rejects zero amount", () => {
    expect(validateCreditNote({ amount: 0, reason: "Test", clientId: "abc" })).toBe("Amount must be positive");
  });

  it("rejects negative amount", () => {
    expect(validateCreditNote({ amount: -100, reason: "Test", clientId: "abc" })).toBe("Amount must be positive");
  });

  it("rejects empty reason", () => {
    expect(validateCreditNote({ amount: 500, reason: "", clientId: "abc" })).toBe("Reason is required");
  });

  it("rejects whitespace-only reason", () => {
    expect(validateCreditNote({ amount: 500, reason: "   ", clientId: "abc" })).toBe("Reason is required");
  });

  it("rejects missing client", () => {
    expect(validateCreditNote({ amount: 500, reason: "Test", clientId: "" })).toBe("Client is required");
  });
});

describe("Credit note status transitions", () => {
  const VALID_TRANSITIONS: Record<string, string[]> = {
    DRAFT: ["ISSUED"],
    ISSUED: ["APPLIED"],
    APPLIED: [], // terminal
  };

  function canTransition(from: string, to: string): boolean {
    return VALID_TRANSITIONS[from]?.includes(to) || false;
  }

  it("DRAFT can move to ISSUED", () => {
    expect(canTransition("DRAFT", "ISSUED")).toBe(true);
  });

  it("ISSUED can move to APPLIED", () => {
    expect(canTransition("ISSUED", "APPLIED")).toBe(true);
  });

  it("APPLIED cannot transition further", () => {
    expect(canTransition("APPLIED", "DRAFT")).toBe(false);
    expect(canTransition("APPLIED", "ISSUED")).toBe(false);
  });

  it("cannot skip from DRAFT to APPLIED", () => {
    expect(canTransition("DRAFT", "APPLIED")).toBe(false);
  });

  it("issuing sets the issued date", () => {
    function onIssue(cn: { status: string; issuedDate: Date | null }): { status: string; issuedDate: Date } {
      return { status: "ISSUED", issuedDate: cn.issuedDate || new Date() };
    }

    const result = onIssue({ status: "DRAFT", issuedDate: null });
    expect(result.status).toBe("ISSUED");
    expect(result.issuedDate).toBeInstanceOf(Date);
  });
});
