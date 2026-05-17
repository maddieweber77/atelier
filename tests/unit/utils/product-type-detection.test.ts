import { describe, it, expect } from "vitest";

function detectProductType(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("pajama") || lower.includes("pjs") || lower.includes("matchbox")) return "PAJAMAS";
  if (lower.includes("sweater") || lower.includes("crewneck")) return "SWEATER";
  if (lower.includes("polo")) return "POLO";
  if (lower.includes("robe")) return "ROBE";
  if (lower.includes("dress") || lower.includes("swimsuit")) return "DRESS";
  return "OTHER";
}

describe("detectProductType", () => {
  it("detects pajamas", () => {
    expect(detectProductType("Deer Valley Pajamas")).toBe("PAJAMAS");
    expect(detectProductType("Ocean Reef Club PJS")).toBe("PAJAMAS");
    expect(detectProductType("Cotton Island - Pink Matchboxes")).toBe("PAJAMAS");
  });

  it("detects sweaters", () => {
    expect(detectProductType("Congressional Eagle Sweaters")).toBe("SWEATER");
    expect(detectProductType("Deer Valley Skiing Deer Sweater")).toBe("SWEATER");
    expect(detectProductType("Bandon Dunes Crewneck")).toBe("SWEATER");
  });

  it("detects polo", () => {
    expect(detectProductType("Golf Club Polo")).toBe("POLO");
  });

  it("detects dress/swimsuit as DRESS", () => {
    expect(detectProductType("Hotel Wailea Beaded Swimsuit")).toBe("DRESS");
  });

  it("detects robe", () => {
    expect(detectProductType("Spa Robe Collection")).toBe("ROBE");
  });

  it("returns OTHER for unrecognized", () => {
    expect(detectProductType("The Wooly")).toBe("OTHER");
    expect(detectProductType("Blue Sky (Auberge)")).toBe("OTHER");
    expect(detectProductType("Zibby")).toBe("OTHER");
  });

  it("is case insensitive", () => {
    expect(detectProductType("DEER VALLEY PAJAMAS")).toBe("PAJAMAS");
    expect(detectProductType("ocean reef SWEATER")).toBe("SWEATER");
  });
});
