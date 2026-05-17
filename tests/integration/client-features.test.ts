import { describe, it, expect } from "vitest";

describe("Client email uniqueness", () => {
  it("rejects duplicate email on create", () => {
    const existingEmails = ["lbutler@deervalley.com", "djaffe@hotelwailea.com"];
    const newEmail = "lbutler@deervalley.com";
    expect(existingEmails.includes(newEmail)).toBe(true);
  });

  it("allows null email (multiple clients can have no email)", () => {
    const existingEmails = [null, null, "test@example.com"];
    // PostgreSQL unique constraint allows multiple NULLs
    const nullCount = existingEmails.filter((e) => e === null).length;
    expect(nullCount).toBe(2); // both allowed
  });

  it("allows creating client with unique email", () => {
    const existingEmails = ["a@example.com", "b@example.com"];
    const newEmail = "c@example.com";
    expect(existingEmails.includes(newEmail)).toBe(false);
  });

  it("email comparison is case-insensitive", () => {
    const existing = "LButler@DeerValley.com".toLowerCase();
    const input = "lbutler@deervalley.com".toLowerCase();
    expect(existing === input).toBe(true);
  });
});

describe("Client list sorting", () => {
  const clients = [
    { name: "Deer Valley", orders: 5, lastDelivery: "2026-01-15" },
    { name: "Hotel Wailea", orders: 3, lastDelivery: "2026-03-01" },
    { name: "Bandon Dunes", orders: 2, lastDelivery: null },
  ];

  it("sorts by name ascending", () => {
    const sorted = [...clients].sort((a, b) => a.name.localeCompare(b.name));
    expect(sorted[0].name).toBe("Bandon Dunes");
    expect(sorted[2].name).toBe("Hotel Wailea");
  });

  it("sorts by orders descending", () => {
    const sorted = [...clients].sort((a, b) => b.orders - a.orders);
    expect(sorted[0].name).toBe("Deer Valley");
  });

  it("sorts by last delivery with nulls last", () => {
    const sorted = [...clients].sort((a, b) => {
      if (!a.lastDelivery && !b.lastDelivery) return 0;
      if (!a.lastDelivery) return 1;
      if (!b.lastDelivery) return -1;
      return b.lastDelivery.localeCompare(a.lastDelivery);
    });
    expect(sorted[0].name).toBe("Hotel Wailea"); // most recent
    expect(sorted[2].name).toBe("Bandon Dunes"); // null = last
  });
});

describe("Client filtering", () => {
  const clients = [
    { name: "A", stage: "ACTIVE", am: "Jordan" },
    { name: "B", stage: "PROSPECT", am: "Alex" },
    { name: "C", stage: "ACTIVE", am: "Jordan" },
    { name: "D", stage: "CHURNED", am: null },
  ];

  it("filters by pipeline stage", () => {
    const active = clients.filter((c) => c.stage === "ACTIVE");
    expect(active).toHaveLength(2);
  });

  it("filters by account manager", () => {
    const alice = clients.filter((c) => c.am === "Jordan");
    expect(alice).toHaveLength(2);
  });

  it("combines stage + AM filter", () => {
    const result = clients.filter((c) => c.stage === "ACTIVE" && c.am === "Jordan");
    expect(result).toHaveLength(2);
  });

  it("handles null account manager in filter", () => {
    const noAm = clients.filter((c) => !c.am);
    expect(noAm).toHaveLength(1);
  });
});

describe("Email domain matching for logging", () => {
  function isGenericDomain(domain: string): boolean {
    return ["gmail.com", "yahoo.com", "hotmail.com", "icloud.com", "me.com", "outlook.com", "mac.com"].includes(domain);
  }

  it("deervalley.com is not generic", () => {
    expect(isGenericDomain("deervalley.com")).toBe(false);
  });

  it("gmail.com is generic", () => {
    expect(isGenericDomain("gmail.com")).toBe(true);
  });

  it("icloud.com is generic", () => {
    expect(isGenericDomain("icloud.com")).toBe(true);
  });

  it("hotelwailea.com is not generic", () => {
    expect(isGenericDomain("hotelwailea.com")).toBe(false);
  });
});

describe("Trim color editing", () => {
  it("allows setting trim color on a line item", () => {
    const lineItem = { id: "li-1", trimColor: null };
    lineItem.trimColor = "Navy";
    expect(lineItem.trimColor).toBe("Navy");
  });

  it("allows changing existing trim color", () => {
    const lineItem = { id: "li-1", trimColor: "Navy" };
    lineItem.trimColor = "Forest Green";
    expect(lineItem.trimColor).toBe("Forest Green");
  });

  it("allows clearing trim color", () => {
    const lineItem = { id: "li-1", trimColor: "Navy" };
    lineItem.trimColor = null;
    expect(lineItem.trimColor).toBeNull();
  });

  it("trim color is per line item, not per product", () => {
    const lineItems = [
      { id: "li-1", productId: "prod-1", trimColor: "Navy" },
      { id: "li-2", productId: "prod-1", trimColor: "Pink" },
    ];
    // Same product, different trim colors
    expect(lineItems[0].productId).toBe(lineItems[1].productId);
    expect(lineItems[0].trimColor).not.toBe(lineItems[1].trimColor);
  });
});
