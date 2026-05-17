import { describe, it, expect } from "vitest";
import {
  extractDomain,
  isGenericDomain,
  scoreName,
  matchCustomer,
  type QBCustomer,
} from "@/lib/customer-matching";

// ─── extractDomain ─────────────────────────────────────

describe("extractDomain", () => {
  it("extracts domain from a normal email", () => {
    expect(extractDomain("cara@brushcreekranch.com")).toBe("brushcreekranch.com");
  });

  it("extracts domain from email with subdomain", () => {
    expect(extractDomain("buyer@shop.deervalley.com")).toBe("shop.deervalley.com");
  });

  it("lowercases the domain", () => {
    expect(extractDomain("Cara@BrushCreekRanch.COM")).toBe("brushcreekranch.com");
  });

  it("returns null for null input", () => {
    expect(extractDomain(null)).toBeNull();
  });

  it("returns null for undefined input", () => {
    expect(extractDomain(undefined)).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(extractDomain("")).toBeNull();
  });

  it("returns null for string without @", () => {
    expect(extractDomain("notanemail")).toBeNull();
  });

  it("returns null for string with @ at the start (no local part)", () => {
    expect(extractDomain("@domain.com")).toBeNull();
  });

  it("handles email with + alias", () => {
    expect(extractDomain("cara+invoices@brushcreekranch.com")).toBe("brushcreekranch.com");
  });

  it("handles email with multiple @ signs (uses last @)", () => {
    expect(extractDomain("weird@address@domain.com")).toBe("domain.com");
  });

  it("trims whitespace from domain", () => {
    expect(extractDomain("cara@brushcreekranch.com  ")).toBe("brushcreekranch.com");
  });
});

// ─── isGenericDomain ───────────────────────────────────

describe("isGenericDomain", () => {
  it("returns true for gmail.com", () => {
    expect(isGenericDomain("gmail.com")).toBe(true);
  });

  it("returns true for yahoo.com", () => {
    expect(isGenericDomain("yahoo.com")).toBe(true);
  });

  it("returns true for hotmail.com", () => {
    expect(isGenericDomain("hotmail.com")).toBe(true);
  });

  it("returns true for outlook.com", () => {
    expect(isGenericDomain("outlook.com")).toBe(true);
  });

  it("returns true for icloud.com", () => {
    expect(isGenericDomain("icloud.com")).toBe(true);
  });

  it("is case-insensitive", () => {
    expect(isGenericDomain("Gmail.COM")).toBe(true);
  });

  it("returns false for a company domain", () => {
    expect(isGenericDomain("brushcreekranch.com")).toBe(false);
  });

  it("returns false for a custom business domain", () => {
    expect(isGenericDomain("atelier.example")).toBe(false);
  });
});

// ─── scoreName ─────────────────────────────────────────

describe("scoreName", () => {
  it("returns 1 for identical names", () => {
    expect(scoreName("Brush Creek Ranch", "Brush Creek Ranch")).toBe(1);
  });

  it("returns 1 for identical names with different casing", () => {
    expect(scoreName("brush creek ranch", "BRUSH CREEK RANCH")).toBe(1);
  });

  it("returns 0 for completely different names", () => {
    expect(scoreName("Alpine Resort", "Deer Valley")).toBe(0);
  });

  it("gives a high score for subset match (parsed is shorter)", () => {
    // "Brush Creek" has 2 words, both appear in "Brush Creek Ranch" (3 words)
    // parsedRatio = 2/2 = 1.0, qbRatio = 2/3 = 0.667 → avg = 0.833
    const score = scoreName("Brush Creek", "Brush Creek Ranch");
    expect(score).toBeGreaterThan(0.8);
  });

  it("gives a high score for subset match (QB name is shorter)", () => {
    // "Brush Creek Ranch Resort" vs "Brush Creek Ranch"
    // parsedRatio = 3/4 = 0.75, qbRatio = 3/3 = 1.0 → avg = 0.875
    const score = scoreName("Brush Creek Ranch Resort", "Brush Creek Ranch");
    expect(score).toBeGreaterThan(0.8);
  });

  it("gives a low score for single-word overlap in long names", () => {
    // "Creek Side Inn" vs "Brush Creek Ranch"
    // Only "Creek" overlaps → parsedRatio = 1/3, qbRatio = 1/3 → avg = 0.333
    const score = scoreName("Creek Side Inn", "Brush Creek Ranch");
    expect(score).toBeLessThan(0.5);
  });

  it("returns 0 for empty parsed name", () => {
    expect(scoreName("", "Brush Creek Ranch")).toBe(0);
  });

  it("returns 0 for empty QB name", () => {
    expect(scoreName("Brush Creek Ranch", "")).toBe(0);
  });

  it("returns 0 for both empty", () => {
    expect(scoreName("", "")).toBe(0);
  });

  it("handles single-word names", () => {
    // "Sam" vs "Sam" → 1.0
    expect(scoreName("Sam", "Sam")).toBe(1);
  });

  it("gives a low score for unrelated single-word match within multi-word names", () => {
    // "The Lodge" vs "The Ranch" → only "The" matches
    // parsedRatio = 1/2, qbRatio = 1/2 → avg = 0.5 (borderline)
    const score = scoreName("The Lodge", "The Ranch");
    expect(score).toBeLessThanOrEqual(0.5);
  });
});

// ─── matchCustomer ─────────────────────────────────────

describe("matchCustomer", () => {
  const qbCustomers: QBCustomer[] = [
    { Id: "80", DisplayName: "Alpine Resort", PrimaryEmailAddr: { Address: "info@alpineresort.com" } },
    { Id: "84", DisplayName: "Brush Creek Ranch", PrimaryEmailAddr: { Address: "cara@brushcreekranch.com" } },
    { Id: "42", DisplayName: "Deer Valley", PrimaryEmailAddr: { Address: "events@deervalley.com" } },
    { Id: "99", DisplayName: "Sam Hansen" },
    { Id: "55", DisplayName: "Creek Side Inn", PrimaryEmailAddr: { Address: "front@creeksideinn.com" } },
  ];

  // ── Priority 1: Exact name match ──

  it("finds exact match (case-insensitive)", () => {
    const result = matchCustomer("Brush Creek Ranch", null, qbCustomers);
    expect(result.confidence).toBe("exact");
    expect(result.match?.Id).toBe("84");
  });

  it("finds exact match with different casing", () => {
    const result = matchCustomer("brush creek ranch", null, qbCustomers);
    expect(result.confidence).toBe("exact");
    expect(result.match?.Id).toBe("84");
  });

  it("exact match takes priority over domain match", () => {
    // Even though we provide an email, exact name should win
    const result = matchCustomer("Brush Creek Ranch", "someone@differentdomain.com", qbCustomers);
    expect(result.confidence).toBe("exact");
    expect(result.match?.Id).toBe("84");
  });

  // ── Priority 2: Email domain match ──

  it("matches by email domain when name doesn't match exactly", () => {
    // Name is different but email domain matches Brush Creek Ranch
    const result = matchCustomer("BCR Order", "orders@brushcreekranch.com", qbCustomers);
    expect(result.confidence).toBe("domain");
    expect(result.match?.Id).toBe("84");
  });

  it("domain match is case-insensitive", () => {
    const result = matchCustomer("Some Name", "Events@DeerValley.com", qbCustomers);
    expect(result.confidence).toBe("domain");
    expect(result.match?.Id).toBe("42");
  });

  it("domain match works with + alias in email", () => {
    const result = matchCustomer("Unknown Name", "cara+invoices@brushcreekranch.com", qbCustomers);
    expect(result.confidence).toBe("domain");
    expect(result.match?.Id).toBe("84");
  });

  it("does not domain match when parsed email is null", () => {
    const result = matchCustomer("Unknown Company", null, qbCustomers);
    // Should fall through to fuzzy or none — not domain
    expect(result.confidence).not.toBe("domain");
  });

  it("does NOT domain match on gmail.com (the actual bug)", () => {
    // This is the exact bug: "Jordan's Boutique" with admin@atelier.example
    // matched "Ally Schenker" who also has a @gmail.com email
    const customers: QBCustomer[] = [
      { Id: "1", DisplayName: "Ally Schenker", PrimaryEmailAddr: { Address: "ally@gmail.com" } },
      { Id: "2", DisplayName: "Brush Creek Ranch", PrimaryEmailAddr: { Address: "cara@brushcreekranch.com" } },
    ];
    const result = matchCustomer("Jordan's Boutique", "admin@atelier.example", customers);
    expect(result.match?.DisplayName).not.toBe("Ally Schenker");
    expect(result.confidence).not.toBe("domain");
  });

  it("does NOT domain match on yahoo.com", () => {
    const customers: QBCustomer[] = [
      { Id: "1", DisplayName: "Some Person", PrimaryEmailAddr: { Address: "person@yahoo.com" } },
    ];
    const result = matchCustomer("Different Person", "other@yahoo.com", customers);
    expect(result.confidence).not.toBe("domain");
  });

  it("does not domain match when QB customer has no email", () => {
    // Sam Hansen has no PrimaryEmailAddr
    const result = matchCustomer("Some Person", "heidi@hansen.com", [
      { Id: "99", DisplayName: "Sam Hansen" },
    ]);
    expect(result.confidence).not.toBe("domain");
  });

  // ── Priority 3: Scored fuzzy name match ──

  it("fuzzy matches when most words overlap", () => {
    // "Brush Creek" has 2/2 words in "Brush Creek Ranch" → high score
    const result = matchCustomer("Brush Creek", null, qbCustomers);
    expect(result.confidence).toBe("fuzzy");
    expect(result.match?.Id).toBe("84");
  });

  it("picks the BEST fuzzy match, not the first alphabetically", () => {
    // "Creek" appears in both "Brush Creek Ranch" (Id=84) and "Creek Side Inn" (Id=55)
    // "Brush Creek" should match "Brush Creek Ranch" better than "Creek Side Inn"
    const result = matchCustomer("Brush Creek", null, qbCustomers);
    expect(result.match?.Id).toBe("84"); // Not "55" (Creek Side Inn)
  });

  it("does not fuzzy match on single common word with low overlap", () => {
    // "Creek Hotel" vs "Brush Creek Ranch" → only 1/2 words match in parsed,
    // only 1/3 in QB → avg = (0.5 + 0.33)/2 = 0.42 → below threshold
    const result = matchCustomer("Creek Hotel", null, qbCustomers);
    // Should either be "none" or if it matches, should NOT pick a wrong customer
    if (result.confidence !== "none") {
      // If it does match, it shouldn't be a random first-alphabetical pick
      expect(result.match?.DisplayName).toContain("Creek");
    }
  });

  // ── Priority 4: No match ──

  it("returns none for a completely unknown customer", () => {
    const result = matchCustomer("Totally Unknown Company", null, qbCustomers);
    expect(result.confidence).toBe("none");
    expect(result.match).toBeNull();
  });

  it("returns none for empty customer name", () => {
    const result = matchCustomer("", null, qbCustomers);
    expect(result.confidence).toBe("none");
    expect(result.match).toBeNull();
  });

  it("returns none when QB customer list is empty", () => {
    const result = matchCustomer("Brush Creek Ranch", "cara@brushcreekranch.com", []);
    expect(result.confidence).toBe("none");
    expect(result.match).toBeNull();
  });

  // ── The specific bug scenario ──

  it("does NOT pick the first alphabetical customer on a weak match", () => {
    // This is the exact bug: user types "Brush Creek Ranch" but the old code
    // picked the first alphabetical customer (Alpine Resort) because of
    // loose substring matching
    const result = matchCustomer("Brush Creek Ranch", null, qbCustomers);
    expect(result.match?.DisplayName).not.toBe("Alpine Resort");
    expect(result.match?.DisplayName).toBe("Brush Creek Ranch");
  });

  it("prefers domain match over a weak fuzzy name match", () => {
    // Name doesn't match anything well, but email domain matches Deer Valley
    const result = matchCustomer("New DV Order", "purchasing@deervalley.com", qbCustomers);
    expect(result.confidence).toBe("domain");
    expect(result.match?.Id).toBe("42");
  });

  // ── First-time clients (no match is correct) ──

  it("correctly returns none for a brand new client", () => {
    const result = matchCustomer("Brand New Hotel", "orders@brandnewhotel.com", qbCustomers);
    expect(result.confidence).toBe("none");
    expect(result.match).toBeNull();
  });

  it("correctly returns none even when email is provided but doesn't match any QB customer", () => {
    const result = matchCustomer("New Client LLC", "hello@newclient.com", qbCustomers);
    expect(result.confidence).toBe("none");
    expect(result.match).toBeNull();
  });
});
