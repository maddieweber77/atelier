import { describe, it, expect } from "vitest";

describe("Orders table column sorting", () => {
  interface OrderRow {
    orderNumber: string;
    clientName: string;
    manufacturer: string | null;
    orderPlacedDate: string | null;
    estimatedShipDate: string | null;
    actualShipDate: string | null;
    deliveredDate: string | null;
    specialDeadline: string | null;
    total: number;
  }

  const orders: OrderRow[] = [
    { orderNumber: "ORD-2026-0001", clientName: "Deer Valley", manufacturer: "Qingdao", orderPlacedDate: "2026-01-15", estimatedShipDate: "2026-04-15", actualShipDate: null, deliveredDate: null, specialDeadline: "2026-05-01", total: 3500 },
    { orderNumber: "ORD-2026-0002", clientName: "Hotel Wailea", manufacturer: "Qingdao", orderPlacedDate: "2026-02-01", estimatedShipDate: "2026-05-01", actualShipDate: "2026-04-20", deliveredDate: "2026-04-25", specialDeadline: null, total: 7000 },
    { orderNumber: "ORD-2026-0003", clientName: "Bandon Dunes", manufacturer: null, orderPlacedDate: null, estimatedShipDate: null, actualShipDate: null, deliveredDate: null, specialDeadline: null, total: 4000 },
  ];

  it("sorts by manufacturer ascending (nulls last)", () => {
    const sorted = [...orders].sort((a, b) => {
      if (!a.manufacturer && !b.manufacturer) return 0;
      if (!a.manufacturer) return 1;
      if (!b.manufacturer) return -1;
      return a.manufacturer.localeCompare(b.manufacturer);
    });
    // Non-null manufacturers come first, null last
    expect(sorted[0].manufacturer).not.toBeNull();
    expect(sorted[1].manufacturer).not.toBeNull();
    expect(sorted[2].manufacturer).toBeNull();
  });

  it("sorts by orderPlacedDate ascending (nulls last)", () => {
    const sorted = [...orders].sort((a, b) => {
      if (!a.orderPlacedDate && !b.orderPlacedDate) return 0;
      if (!a.orderPlacedDate) return 1;
      if (!b.orderPlacedDate) return -1;
      return a.orderPlacedDate.localeCompare(b.orderPlacedDate);
    });
    expect(sorted[0].clientName).toBe("Deer Valley");
    expect(sorted[2].orderPlacedDate).toBeNull();
  });

  it("sorts by total descending", () => {
    const sorted = [...orders].sort((a, b) => b.total - a.total);
    expect(sorted[0].total).toBe(7000);
    expect(sorted[2].total).toBe(3500);
  });

  it("sorts by deliveredDate with delivered orders first", () => {
    const sorted = [...orders].sort((a, b) => {
      if (!a.deliveredDate && !b.deliveredDate) return 0;
      if (!a.deliveredDate) return 1;
      if (!b.deliveredDate) return -1;
      return b.deliveredDate.localeCompare(a.deliveredDate);
    });
    expect(sorted[0].clientName).toBe("Hotel Wailea"); // only one delivered
  });
});

describe("Orders table filtering", () => {
  const orders = [
    { manufacturer: "Qingdao", status: "IN_PRODUCTION" },
    { manufacturer: "Qingdao", status: "DELIVERED" },
    { manufacturer: "Zhongshan", status: "IN_PRODUCTION" },
    { manufacturer: null, status: "DESIGN_IN_PROGRESS" },
  ];

  it("filters by manufacturer", () => {
    const qingdao = orders.filter((o) => o.manufacturer === "Qingdao");
    expect(qingdao).toHaveLength(2);
  });

  it("filters by no manufacturer", () => {
    const noMfr = orders.filter((o) => !o.manufacturer);
    expect(noMfr).toHaveLength(1);
  });

  it("combined: manufacturer + status", () => {
    const result = orders.filter(
      (o) => o.manufacturer === "Qingdao" && o.status === "IN_PRODUCTION"
    );
    expect(result).toHaveLength(1);
  });
});

describe("Manufacturer assignment by product type", () => {
  function assignManufacturer(
    lineItemTypes: string[]
  ): "qingdao" | "zhongshan" | null {
    const hasPajamas = lineItemTypes.some((t) =>
      ["PAJAMAS"].includes(t)
    );
    const hasSweaters = lineItemTypes.some((t) =>
      ["SWEATER"].includes(t)
    );

    if (hasPajamas) return "qingdao";
    if (hasSweaters) return "zhongshan";
    return null;
  }

  it("assigns Qingdao for pajama orders", () => {
    expect(assignManufacturer(["PAJAMAS"])).toBe("qingdao");
  });

  it("assigns Zhongshan for sweater orders", () => {
    expect(assignManufacturer(["SWEATER"])).toBe("zhongshan");
  });

  it("assigns Qingdao when mixed (PJs take priority)", () => {
    expect(assignManufacturer(["PAJAMAS", "SWEATER"])).toBe("qingdao");
  });

  it("returns null for OTHER product type", () => {
    expect(assignManufacturer(["OTHER"])).toBeNull();
  });

  it("returns null for empty line items", () => {
    expect(assignManufacturer([])).toBeNull();
  });

  it("handles ROBE as no assignment", () => {
    expect(assignManufacturer(["ROBE"])).toBeNull();
  });

  it("only assigns if manufacturer is currently null", () => {
    const orders = [
      { id: "1", manufacturerId: null },
      { id: "2", manufacturerId: "existing-id" },
      { id: "3", manufacturerId: null },
    ];
    const toAssign = orders.filter((o) => !o.manufacturerId);
    expect(toAssign).toHaveLength(2);
  });
});
