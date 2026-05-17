/**
 * Seed Chinese public-holiday entries into the content calendar so users
 * can see expected manufacturing disruption windows.
 *
 * Dates sourced from China's official public holiday calendar for 2026 +
 * 2027. For Chinese New Year specifically, the date range is EXTENDED
 * beyond the official 9-day holiday: factories typically scale down ~2
 * weeks before (workers travel home) and take 2-3 weeks to fully recover
 * after. The CNY entries reflect that practical window. Other holidays
 * use their official dates since impact is much shorter.
 *
 * Idempotent: refuses to seed if any "China" entries already exist.
 *
 * Run: npx tsx --env-file .env scripts/seed-chinese-holidays.ts
 */

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

interface HolidayEntry {
  title: string;
  description: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

// Each entry uses OUT_OF_OFFICE content type so they render in red on the
// calendar (visually distinct from marketing entries).
const HOLIDAYS: HolidayEntry[] = [
  // ─── 2026 ─────────────────────────────────────────────────────
  {
    title: "🇨🇳 Chinese New Year (factory closure)",
    description:
      "Official PRC holiday Feb 15–23 (9 days). Manufacturing impact extends ~2 weeks before (workers travel home) and 2–3 weeks after. Place final pre-CNY orders by early Dec 2025; expect lead-time slip on anything in production through early March.",
    startDate: "2026-02-09",
    endDate: "2026-02-28",
  },
  {
    title: "🇨🇳 Qingming Tomb-Sweeping",
    description:
      "Public holiday April 4–6. Minor manufacturing impact (3 days).",
    startDate: "2026-04-04",
    endDate: "2026-04-06",
  },
  {
    title: "🇨🇳 Labour Day Holiday",
    description: "Public holiday May 1–5. 5-day disruption to manufacturing.",
    startDate: "2026-05-01",
    endDate: "2026-05-05",
  },
  {
    title: "🇨🇳 Dragon Boat Festival",
    description:
      "Public holiday June 19–21. Minor manufacturing impact (3 days).",
    startDate: "2026-06-19",
    endDate: "2026-06-21",
  },
  {
    title: "🇨🇳 Mid-Autumn Festival",
    description:
      "Public holiday Sep 25–27. Minor manufacturing impact (3 days).",
    startDate: "2026-09-25",
    endDate: "2026-09-27",
  },
  {
    title: "🇨🇳 National Day Golden Week",
    description:
      "Public holiday Oct 1–7. Full-week factory shutdown — second-biggest disruption after CNY. Plan production timelines accordingly.",
    startDate: "2026-10-01",
    endDate: "2026-10-07",
  },

  // ─── 2027 ─────────────────────────────────────────────────────
  {
    title: "🇨🇳 Chinese New Year (factory closure)",
    description:
      "Official PRC holiday Feb 6–12. Manufacturing impact extends ~1–2 weeks before and 1–2 weeks after. Place final pre-CNY orders by late Nov 2026.",
    startDate: "2027-01-30",
    endDate: "2027-02-20",
  },
  {
    title: "🇨🇳 Qingming Tomb-Sweeping",
    description: "Public holiday. Minor manufacturing impact.",
    startDate: "2027-04-03",
    endDate: "2027-04-05",
  },
  {
    title: "🇨🇳 Labour Day Holiday",
    description: "Public holiday May 1–5. 5-day disruption.",
    startDate: "2027-05-01",
    endDate: "2027-05-05",
  },
  {
    title: "🇨🇳 Dragon Boat Festival",
    description: "Public holiday. Minor manufacturing impact.",
    startDate: "2027-06-09",
    endDate: "2027-06-11",
  },
  {
    title: "🇨🇳 Mid-Autumn Festival",
    description: "Public holiday. Minor manufacturing impact.",
    startDate: "2027-09-15",
    endDate: "2027-09-17",
  },
  {
    title: "🇨🇳 National Day Golden Week",
    description:
      "Public holiday Oct 1–7. Full-week factory shutdown — second-biggest disruption after CNY.",
    startDate: "2027-10-01",
    endDate: "2027-10-07",
  },
];

async function main() {
  // Idempotency check: refuse if any 🇨🇳 entries already exist.
  const existing = await prisma.contentCalendarEntry.count({
    where: { title: { startsWith: "🇨🇳" } },
  });

  if (existing > 0) {
    console.log(
      `❌ ${existing} Chinese-holiday entries already exist. Refusing to double-seed.`,
    );
    console.log(
      "   To re-seed: delete existing entries first (search for 🇨🇳 on the calendar).",
    );
    process.exit(1);
  }

  console.log(`Seeding ${HOLIDAYS.length} Chinese manufacturing holidays...`);
  for (const h of HOLIDAYS) {
    await prisma.contentCalendarEntry.create({
      data: {
        title: h.title,
        description: h.description,
        startDate: new Date(`${h.startDate}T12:00:00Z`),
        endDate: new Date(`${h.endDate}T12:00:00Z`),
        contentType: "OUT_OF_OFFICE",
        status: "PUBLISHED",
        active: true,
      },
    });
    console.log(`  ✓ ${h.startDate} → ${h.endDate}  ${h.title}`);
  }

  const count = await prisma.contentCalendarEntry.count({
    where: { title: { startsWith: "🇨🇳" } },
  });
  console.log(`\n✅ Done. ${count} Chinese-holiday entries on the calendar.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
