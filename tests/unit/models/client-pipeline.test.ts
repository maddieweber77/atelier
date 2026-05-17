import { describe, it, expect } from "vitest";

const PIPELINE_STAGES = ["PROSPECT", "SAMPLING", "ACTIVE", "INACTIVE", "CHURNED"];

describe("Client pipeline stages", () => {
  it("has 5 stages", () => {
    expect(PIPELINE_STAGES).toHaveLength(5);
  });

  it("PROSPECT is the default/first stage", () => {
    expect(PIPELINE_STAGES[0]).toBe("PROSPECT");
  });

  it("ACTIVE represents clients with completed orders", () => {
    expect(PIPELINE_STAGES).toContain("ACTIVE");
  });

  it("CHURNED is the terminal stage", () => {
    expect(PIPELINE_STAGES[PIPELINE_STAGES.length - 1]).toBe("CHURNED");
  });
});

describe("Pipeline stage inference from HubSpot lifecycle", () => {
  function inferStage(lifecycleStage: string, hasCompletedDeal: boolean): string {
    if (hasCompletedDeal) return "ACTIVE";
    if (lifecycleStage === "Customer") return "ACTIVE";
    if (lifecycleStage === "Opportunity") return "SAMPLING";
    return "PROSPECT";
  }

  it("Customer lifecycle → ACTIVE", () => {
    expect(inferStage("Customer", false)).toBe("ACTIVE");
  });

  it("Opportunity lifecycle → SAMPLING", () => {
    expect(inferStage("Opportunity", false)).toBe("SAMPLING");
  });

  it("Lead lifecycle → PROSPECT", () => {
    expect(inferStage("Lead", false)).toBe("PROSPECT");
  });

  it("any lifecycle with completed deal → ACTIVE", () => {
    expect(inferStage("Lead", true)).toBe("ACTIVE");
    expect(inferStage("Opportunity", true)).toBe("ACTIVE");
  });

  it("empty lifecycle → PROSPECT", () => {
    expect(inferStage("", false)).toBe("PROSPECT");
  });
});
