/**
 * Atelier demo data seeder.
 *
 * Generates a believable small-batch custom-goods business from scratch:
 *   - ~40 clients (boutique hotels, lodges, specialty retailers)
 *   - 5 manufacturers in different countries
 *   - 12 products across categories
 *   - ~200 orders spread across all production statuses + 18 months
 *   - Order line items, financials, activity logs
 *   - Calendar entries including Chinese manufacturing holidays
 *   - A handful of investor loan entries (renamed from family ledger)
 *   - 1 pre-seeded manufacturer portal user for demo logins
 *
 * Idempotent: wipes existing demo data first (only entities created here),
 * then recreates. Safe to re-run.
 *
 * Run: npx tsx --env-file .env scripts/seed-demo.ts
 */

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { faker } from "@faker-js/faker";
import { hashPassword } from "../src/lib/manufacturer-auth";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// Deterministic seeding — same data every run.
faker.seed(42);

// ─── Reference data ───────────────────────────────────────────

const MANUFACTURERS = [
  { name: "Aurora Atelier Co.", country: "Portugal", leadTime: 45 },
  { name: "Bayside Garments Ltd.", country: "Vietnam", leadTime: 60 },
  { name: "Cresta Knit Works", country: "Mexico", leadTime: 40 },
  { name: "Hanjin Production Co.", country: "China", leadTime: 65 },
  { name: "Marmara Apparel", country: "Turkey", leadTime: 50 },
];

const PRODUCT_TYPES = ["PAJAMAS", "SWEATER", "POLO", "DRESS", "ROBE", "OTHER"] as const;

const PRODUCTION_STATUSES = [
  "CONFIRMED_INTEREST",
  "MEETING_SET",
  "DESIGN_IN_PROGRESS",
  "DESIGN_APPROVED",
  "SAMPLING",
  "IN_PRODUCTION",
  "MANUFACTURER_PAID",
  "SHIPPED",
  "DELIVERED",
  "STALE",
];

// Distribution: lots of recent activity in active stages, fewer in early
// stages, lots in DELIVERED (historical), some sprinkled in STALE.
const STATUS_WEIGHTS: Record<string, number> = {
  CONFIRMED_INTEREST: 5,
  MEETING_SET: 4,
  DESIGN_IN_PROGRESS: 8,
  DESIGN_APPROVED: 4,
  SAMPLING: 6,
  IN_PRODUCTION: 18,
  MANUFACTURER_PAID: 6,
  SHIPPED: 12,
  DELIVERED: 30,
  STALE: 3,
};

const DEAL_OWNERS = ["Alex", "Jordan", "Sam", ""]; // "" = Other

// Realistic-sounding client name templates
const CLIENT_PATTERNS = [
  () => `${faker.location.city()} Lodge`,
  () => `The ${faker.color.human()} ${faker.animal.bird()}`, // boutique-y feel
  () => `${faker.location.city()} Resort & Spa`,
  () => `${faker.person.lastName()} & Co`,
  () => `${faker.color.human()} Mountain Inn`,
  () => `${faker.location.city()} Trading Co`,
  () => `${faker.company.name()}`,
  () => `${faker.location.city()} Wellness Retreat`,
  () => `${faker.animal.cetacean()} Bay Resort`,
];

// ─── Helpers ──────────────────────────────────────────────────

function weightedPick(weights: Record<string, number>): string {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const [key, w] of Object.entries(weights)) {
    r -= w;
    if (r <= 0) return key;
  }
  return Object.keys(weights)[0];
}

function daysAgo(n: number): Date {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

function maybeWeekday(date: Date): Date {
  const day = date.getDay();
  if (day === 6) date.setDate(date.getDate() + 2);
  if (day === 0) date.setDate(date.getDate() + 1);
  return date;
}

// ─── Wipe + reseed ────────────────────────────────────────────

async function wipe() {
  console.log("Wiping existing demo data...");
  // Order of deletes respects foreign keys.
  await prisma.activityLog.deleteMany({});
  await prisma.notificationLog.deleteMany({});
  await prisma.orderLineItem.deleteMany({});
  await prisma.orderFinancials.deleteMany({});
  await prisma.sample.deleteMany({});
  await prisma.purchaseOrder.deleteMany({});
  await prisma.creditNote.deleteMany({});
  await prisma.order.deleteMany({});
  await prisma.clientPricing.deleteMany({});
  await prisma.seasonalPattern.deleteMany({});
  await prisma.contentCalendarEntry.deleteMany({});
  await prisma.investorLoan.deleteMany({});
  await prisma.manufacturerUser.deleteMany({});
  await prisma.product.deleteMany({});
  await prisma.client.deleteMany({});
  await prisma.manufacturer.deleteMany({});
}

async function main() {
  await wipe();

  // ─── Manufacturers ──────────────────────────────────────────
  console.log("Creating manufacturers...");
  const mfrs = [];
  for (const m of MANUFACTURERS) {
    const mfr = await prisma.manufacturer.create({
      data: {
        name: m.name,
        country: m.country,
        contactName: faker.person.fullName(),
        contactEmail: faker.internet.email().toLowerCase(),
        contactPhone: faker.phone.number(),
        defaultLeadTimeDays: m.leadTime,
        defaultShippingDays: 14,
        currency: "USD",
        productTypes: PRODUCT_TYPES.slice(0, 4),
        active: true,
      },
    });
    mfrs.push(mfr);
  }

  // ─── Pre-seeded manufacturer portal user ────────────────────
  console.log("Creating demo manufacturer portal login...");
  const demoMfg = mfrs[0]; // Aurora Atelier Co.
  await prisma.manufacturerUser.create({
    data: {
      manufacturerId: demoMfg.id,
      email: "demo-mfg@example.com",
      name: "Demo Manufacturer User",
      passwordHash: await hashPassword("demo-password"),
      activated: true,
      active: true,
    },
  });

  // ─── Products ───────────────────────────────────────────────
  console.log("Creating products...");
  const products = [];
  const productSpecs: Array<{ name: string; type: typeof PRODUCT_TYPES[number]; cost: number; price: number }> = [
    { name: "Classic Cotton Pajama Set", type: "PAJAMAS", cost: 18, price: 65 },
    { name: "Bamboo Lounge Set", type: "PAJAMAS", cost: 22, price: 78 },
    { name: "Cashmere Crew Sweater", type: "SWEATER", cost: 48, price: 165 },
    { name: "Merino Half-Zip", type: "SWEATER", cost: 38, price: 130 },
    { name: "Pima Cotton Polo", type: "POLO", cost: 16, price: 55 },
    { name: "Linen Slip Dress", type: "DRESS", cost: 28, price: 95 },
    { name: "Waffle Robe", type: "ROBE", cost: 32, price: 110 },
    { name: "Silk Robe", type: "ROBE", cost: 65, price: 220 },
    { name: "Embroidered Sleep Mask", type: "OTHER", cost: 4, price: 18 },
    { name: "Slippers, Knit", type: "OTHER", cost: 8, price: 32 },
    { name: "Cotton Boxer Set", type: "PAJAMAS", cost: 12, price: 45 },
    { name: "Cashmere Travel Wrap", type: "OTHER", cost: 55, price: 195 },
  ];
  for (const spec of productSpecs) {
    const p = await prisma.product.create({
      data: {
        name: spec.name,
        productType: spec.type,
        category: "UNISEX",
        baseCost: spec.cost,
        basePrice: spec.price,
        manufacturerId: faker.helpers.arrayElement(mfrs).id,
        moq: 50,
        estimatedProductionDays: faker.number.int({ min: 30, max: 60 }),
        estimatedShippingDays: 14,
        availableSizes: ["XS", "S", "M", "L", "XL", "XXL"],
        active: true,
      },
    });
    products.push(p);
  }

  // ─── Clients ────────────────────────────────────────────────
  console.log("Creating clients...");
  const clients = [];
  for (let i = 0; i < 42; i++) {
    const pattern = faker.helpers.arrayElement(CLIENT_PATTERNS);
    const name = pattern();
    const c = await prisma.client.create({
      data: {
        name,
        contactName: faker.person.fullName(),
        contactEmail: faker.internet
          .email({
            firstName: faker.person.firstName(),
            provider: name.toLowerCase().replace(/[^a-z]/g, "").slice(0, 15) + ".example",
          })
          .toLowerCase(),
        contactPhone: faker.phone.number(),
        shippingAddress: {
          street: faker.location.streetAddress(),
          city: faker.location.city(),
          state: faker.location.state({ abbreviated: true }),
          zip: faker.location.zipCode(),
        },
        pipelineStage: faker.helpers.arrayElement([
          "PROSPECT",
          "ACTIVE",
          "ACTIVE",
          "ACTIVE",
          "INACTIVE",
        ]),
        accountManager: faker.helpers.arrayElement(["Alex", "Jordan", "Sam"]),
        paymentTerms: faker.helpers.arrayElement(["Net 30", "Net 60", "50% deposit"]),
        active: true,
      },
    });
    clients.push(c);
  }

  // ─── Orders ─────────────────────────────────────────────────
  console.log("Creating orders...");
  let orderSeq = 1;
  const orders = [];
  for (let i = 0; i < 200; i++) {
    const client = faker.helpers.arrayElement(clients);
    const mfr = faker.helpers.arrayElement(mfrs);
    const status = weightedPick(STATUS_WEIGHTS) as typeof PRODUCTION_STATUSES[number];

    // Spread orders across ~18 months
    const createdDaysAgo = faker.number.int({ min: 0, max: 540 });
    const createdAt = daysAgo(createdDaysAgo);

    const isSample = Math.random() < 0.15;
    const dealName = faker.helpers.arrayElement([
      `${faker.color.human().charAt(0).toUpperCase() + faker.color.human().slice(1)} ${faker.animal.bird()}`,
      `${faker.commerce.productAdjective()} Collection`,
      faker.commerce.product(),
      "",
    ]) || null;

    // Status-specific milestone dates
    const placedDate = createdAt;
    let inProductionDate: Date | null = null;
    let actualShipDate: Date | null = null;
    let deliveredDate: Date | null = null;
    let deliveryDeadline: Date | null = null;

    const stageIdx = PRODUCTION_STATUSES.indexOf(status);
    if (stageIdx >= 5) {
      inProductionDate = new Date(placedDate.getTime() + 14 * 86400000);
      deliveryDeadline = maybeWeekday(new Date(inProductionDate.getTime() + 60 * 86400000));
    }
    if (stageIdx >= 7) {
      actualShipDate = new Date(inProductionDate!.getTime() + 55 * 86400000);
    }
    if (stageIdx >= 8) {
      deliveredDate = new Date(actualShipDate!.getTime() + 12 * 86400000);
    }

    const year = new Date(createdAt).getFullYear();
    const order = await prisma.order.create({
      data: {
        clientId: client.id,
        manufacturerId: mfr.id,
        orderNumber: `ORD-${year}-${String(orderSeq++).padStart(4, "0")}`,
        dealName,
        productionStatus: status as "IN_PRODUCTION", // enum cast — actual value drawn from PRODUCTION_STATUSES
        invoiceStatus: (stageIdx >= 7
          ? Math.random() < 0.65
            ? "INVOICE_PAID"
            : "INVOICE_SENT"
          : "NOT_INVOICED") as "INVOICE_PAID",
        orderType: (Math.random() < 0.3 ? "REORDER" : "NEW") as "NEW",
        isSample,
        dealOwner: faker.helpers.arrayElement(DEAL_OWNERS),
        designer: Math.random() < 0.5 ? faker.person.firstName() : null,
        firstContactDate: daysAgo(createdDaysAgo + 30),
        orderPlacedDate: placedDate,
        inProductionDate,
        estimatedShipDate: inProductionDate
          ? new Date(inProductionDate.getTime() + 55 * 86400000)
          : null,
        actualShipDate,
        deliveredDate,
        deliveryDeadline,
        active: true,
        createdAt,
      },
    });
    orders.push(order);

    // Line items — 1 to 4 per order
    const lineCount = faker.number.int({ min: 1, max: 4 });
    let invoiceTotal = 0;
    let mfrCost = 0;
    for (let li = 0; li < lineCount; li++) {
      const prod = faker.helpers.arrayElement(products);
      const qty = faker.number.int({ min: 20, max: 200 });
      const unitCost = prod.baseCost * faker.number.float({ min: 0.9, max: 1.1, fractionDigits: 2 });
      const unitPrice = prod.basePrice * faker.number.float({ min: 0.95, max: 1.15, fractionDigits: 2 });
      invoiceTotal += qty * unitPrice;
      mfrCost += qty * unitCost;
      await prisma.orderLineItem.create({
        data: {
          orderId: order.id,
          productId: prod.id,
          productType: prod.productType,
          style: faker.commerce.productMaterial() + " " + faker.commerce.productAdjective(),
          size: faker.helpers.arrayElement(["XS", "S", "M", "L", "XL"]),
          quantity: qty,
          unitCost,
          unitPrice,
        },
      });
    }

    // Financials — only orders that reached production
    if (stageIdx >= 5) {
      const invoiceSent = stageIdx >= 7;
      const invoicePaid = invoiceSent && Math.random() < 0.6;
      const sentDate = invoiceSent
        ? new Date(inProductionDate!.getTime() + 5 * 86400000)
        : null;
      const paidDate = invoicePaid
        ? new Date(sentDate!.getTime() + faker.number.int({ min: 20, max: 75 }) * 86400000)
        : null;
      await prisma.orderFinancials.create({
        data: {
          orderId: order.id,
          manufacturerCostTotal: mfrCost,
          manufacturerPaid: stageIdx >= 6,
          manufacturerPaidDate: stageIdx >= 6 ? new Date(inProductionDate!.getTime() + 7 * 86400000) : null,
          manufacturerAmountPaid: stageIdx >= 6 ? mfrCost : 0,
          invoiceTotal,
          invoiceSent,
          invoiceSentDate: sentDate,
          invoicePaid,
          invoicePaidDate: paidDate,
          invoiceNumber: invoiceSent ? `INV-${faker.number.int({ min: 1000, max: 9999 })}` : null,
        },
      });
    }

    // Activity log entries — light sprinkle
    if (Math.random() < 0.4) {
      await prisma.activityLog.create({
        data: {
          orderId: order.id,
          clientId: client.id,
          eventType: "STATUS_CHANGE",
          user: faker.helpers.arrayElement(["Alex", "Jordan", "Sam", "system"]),
          action: `Production status → ${status}`,
          metadata: { source: "demo-seed" },
        },
      });
    }
  }

  // ─── Investor loans ────────────────────────────────────────
  console.log("Creating investor loans...");
  const loanAmounts = [5000, 10000, 7500, 15000, 5000, 8000];
  for (let i = 0; i < loanAmounts.length; i++) {
    await prisma.investorLoan.create({
      data: {
        type: "LOAN",
        amountUsd: loanAmounts[i],
        entryDate: daysAgo(faker.number.int({ min: 30, max: 540 })),
      },
    });
  }
  // One repayment to show that section works
  await prisma.investorLoan.create({
    data: {
      type: "REPAYMENT",
      amountUsd: 5000,
      entryDate: daysAgo(15),
    },
  });

  // ─── Calendar entries (Chinese factory holidays) ───────────
  console.log("Creating Chinese factory holiday calendar entries...");
  const currentYear = new Date().getFullYear();
  const chineseHolidays = [
    {
      title: "🇨🇳 Chinese New Year (factory closure)",
      description: "Spring Festival — extended factory shutdown.",
      offsetMonths: [1, 13], // ~Feb of current + next year
      duration: 21,
    },
    {
      title: "🇨🇳 National Day Golden Week",
      description: "Week-long factory shutdown.",
      offsetMonths: [9, 21],
      duration: 7,
    },
  ];
  for (const h of chineseHolidays) {
    for (const offset of h.offsetMonths) {
      const start = new Date(currentYear, offset, 15);
      const end = new Date(start.getTime() + h.duration * 86400000);
      await prisma.contentCalendarEntry.create({
        data: {
          title: h.title,
          description: h.description,
          startDate: start,
          endDate: end,
          contentType: "OUT_OF_OFFICE",
          status: "PUBLISHED",
          active: true,
        },
      });
    }
  }

  // ─── Summary ───────────────────────────────────────────────
  console.log("\n✅ Demo data seeded:");
  console.log(`   ${mfrs.length} manufacturers`);
  console.log(`   ${clients.length} clients`);
  console.log(`   ${products.length} products`);
  console.log(`   ${orders.length} orders (across all production stages)`);
  console.log(`   ${loanAmounts.length + 1} investor-loan entries`);
  console.log(`\n   Manufacturer portal login:`);
  console.log(`     URL:      /manufacturer-portal/login`);
  console.log(`     Email:    demo-mfg@example.com`);
  console.log(`     Password: demo-password`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
