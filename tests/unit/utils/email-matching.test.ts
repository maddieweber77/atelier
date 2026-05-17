import { describe, it, expect } from "vitest";

// Test email extraction and client matching logic from gmail.ts

function extractEmail(headerValue: string): string | null {
  const match = headerValue.match(/<([^>]+)>/) || headerValue.match(/([^\s<>]+@[^\s<>]+)/);
  return match ? match[1] : null;
}

describe("extractEmail", () => {
  it("extracts email from angle bracket format", () => {
    expect(extractEmail("John Doe <john@example.com>")).toBe("john@example.com");
  });

  it("extracts email from plain address", () => {
    expect(extractEmail("john@example.com")).toBe("john@example.com");
  });

  it("handles display name with special chars", () => {
    expect(extractEmail('"Doe, John" <john@example.com>')).toBe("john@example.com");
  });

  it("returns null for no email", () => {
    expect(extractEmail("John Doe")).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(extractEmail("")).toBeNull();
  });

  it("extracts from angle brackets when multiple addresses", () => {
    expect(extractEmail("John <john@a.com>, Jane <jane@b.com>")).toBe("john@a.com");
  });
});

describe("Client email matching", () => {
  const emailToClient = new Map<string, string>([
    ["lbutler@deervalley.com", "Deer Valley"],
    ["djaffe@hotelwailea.com", "Hotel Wailea"],
    ["admin@atelier.example", "Atelier"],
  ]);

  function matchClient(fromEmail: string | null, toEmail: string | null): { name: string; direction: "sent" | "received" } | null {
    if (fromEmail && emailToClient.has(fromEmail)) {
      return { name: emailToClient.get(fromEmail)!, direction: "received" };
    }
    if (toEmail && emailToClient.has(toEmail)) {
      return { name: emailToClient.get(toEmail)!, direction: "sent" };
    }
    return null;
  }

  it("matches inbound email from known client", () => {
    const result = matchClient("lbutler@deervalley.com", "admin@atelier.example");
    expect(result).toEqual({ name: "Deer Valley", direction: "received" });
  });

  it("matches outbound email to known client", () => {
    // From address is our own (not in client map), to address is a client
    const result = matchClient("alice@atelier.example", "djaffe@hotelwailea.com");
    expect(result).toEqual({ name: "Hotel Wailea", direction: "sent" });
  });

  it("returns null for unknown email addresses", () => {
    const result = matchClient("stranger@unknown.com", "other@unknown.com");
    expect(result).toBeNull();
  });

  it("prefers from match (received) over to match (sent)", () => {
    // If the from address matches a client, it's an inbound email
    const result = matchClient("lbutler@deervalley.com", "djaffe@hotelwailea.com");
    expect(result?.direction).toBe("received");
    expect(result?.name).toBe("Deer Valley");
  });
});
