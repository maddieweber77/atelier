# Atelier

**Open-source order management for small-batch custom-goods manufacturers.**

Atelier is a self-hosted operations platform built for small businesses that design custom goods and have them manufactured overseas — think boutique apparel, accessories, soft goods, anything where you take an order, send specs to a factory, wait 60–90 days, ship, invoice, and follow up. It's the kind of tool you'd build for yourself if you had time, then realize someone else should use too.

## What's in it

- **Pipeline board** — kanban view of every deal from "confirmed interest" through "delivered," drag-and-drop status changes
- **Order detail** — line items, financials, deadlines, activity log, manufacturer info, invoice link
- **Manufacturer portal** — separate login for your factories to see THEIR orders only, update tracking, mark as shipped
- **Analytics** — revenue over time, top clients, reorder cadence, retention, receivables aging, payment timing
- **Email reminders** — automated weekly digest of orders with delivery deadlines approaching
- **QuickBooks integration** — sync invoices, fetch payment status, supports multiple QB companies if you switch
- **Investor loans tracker** — bootstrap-friendly: track money lent to the business by friends/family/angel investors
- **Manufacturing holiday calendar** — pre-seeded with Chinese factory closures (CNY, Golden Week, etc.)

## Who it's for

Small businesses where one person runs operations and needs:

- Visibility into every active order without spreadsheet sprawl
- A clean way to invoice clients and reconcile with QuickBooks
- A safe way to let factories see only their orders
- Real metrics to understand the business (not just "how much did we make")
- A few stakeholders who want read-only access

Built originally for a custom pajama business. The data model is generic enough to handle any made-to-order goods.

## Quick start

```bash
# 1. Clone
git clone https://github.com/<your-username>/atelier
cd atelier

# 2. Install
npm install

# 3. Set up env
cp .env.example .env
# edit .env — at minimum, set DATABASE_URL and AUTH_SECRET

# 4. Create the database tables
npm run db:push

# 5. Seed demo data
npm run db:seed

# 6. Run
npm run dev
```

Then visit http://localhost:3000.

## Logins after seeding

- **Admin side:** Google OAuth — see "Setting up authentication" below for how to configure
- **Manufacturer portal:** Demo credentials work out of the box:
  - URL: http://localhost:3000/manufacturer-portal/login
  - Email: `demo-mfg@example.com`
  - Password: `demo-password`

## Environment variables

All required vars are documented in `.env.example`. The essentials:

| Variable | What |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `AUTH_SECRET` | Random string for signing JWTs. Generate with `openssl rand -base64 32` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | For admin sign-in (see below) |
| `ALLOWED_EMAILS` | Comma-separated emails permitted to sign in to the admin |
| `VIEWER_EMAILS` | Subset of `ALLOWED_EMAILS` that get read-only access |
| `AUTH_URL` | Where the app is deployed, e.g. `https://atelier-demo.up.railway.app` |

Optional (only if you want the corresponding features):

| Variable | Feature |
|---|---|
| `QB_CLIENT_ID` / `QB_CLIENT_SECRET` / `QB_REDIRECT_URI` | QuickBooks Online integration |
| `CRON_SECRET` | Bearer token for `/api/cron/*` endpoints |
| `ANTHROPIC_API_KEY` | AI-powered order intake (parse invoice screenshots into orders) |
| `R2_*` | Cloudflare R2 for file uploads (optional, falls back gracefully) |

## Setting up authentication

The admin side uses **Google OAuth** via NextAuth. To configure:

1. Create a project at https://console.cloud.google.com
2. Enable the "Google+ API" and "Gmail API" (Gmail is used for sending invoice emails)
3. Create OAuth 2.0 credentials → Authorized redirect URI: `https://your-domain.com/api/auth/callback/google`
4. Copy the Client ID and Secret into your `.env`
5. Set `ALLOWED_EMAILS` to a comma-separated list of Google emails that should be able to sign in (e.g., `you@gmail.com,coworker@gmail.com`)

The **manufacturer portal** is email + password (separate auth flow) — invite manufacturer users from the admin manufacturer detail page.

## Deploying

Atelier is a standard Next.js app. Deploy on:

- **Railway** (what we use) — point at your GitHub repo, add a Postgres service, set env vars, deploy
- **Vercel** — same idea; pair with Supabase or Neon for Postgres
- **Render**, **Fly**, **Heroku** — all work fine
- **Self-host** — Docker file is included

### Cron jobs

Atelier has two scheduled jobs:
- `/api/cron/sync-invoices` (every 15 min — keeps invoice payment status fresh from QB)
- `/api/cron/deadline-reminders` (weekly — emails deadline reminders)

Set them up via [cron-job.org](https://cron-job.org) (free, easiest), GitHub Actions, or your platform's native cron. Both endpoints check `Authorization: Bearer $CRON_SECRET` if `CRON_SECRET` is set.

## Customizing for your business

A few things you'll likely want to tweak:

- **Brand name** — `Atelier` appears in `src/app/layout.tsx`, `src/components/Sidebar.tsx`, the login pages, and the email templates. Find/replace.
- **Order number prefix** — `ORD-` in `src/lib/utils.ts`
- **Product types** — the `ProductType` enum in `prisma/schema.prisma` lists PAJAMAS, SWEATER, POLO, etc. Change to fit your goods.
- **Deal owners** — the seeded names `Alex`, `Jordan`, `Sam` come from the dropdown in `src/components/orders/board-utils.ts` (and a few page files). Replace with your team's names.
- **Theme colors** — Tailwind palette in `src/app/globals.css` (navy/lavender/periwinkle)
- **Investor Loans page** — `/investor-loans`. If you don't track bootstrap loans, delete `src/app/investor-loans/` and remove from `src/components/nav-config.tsx`.

## Project structure

```
atelier/
├── prisma/
│   ├── schema.prisma          # data model
│   └── prisma.config.ts
├── public/                    # static assets
├── scripts/
│   ├── seed-demo.ts           # generate fake data (use this to start)
│   └── seed-chinese-holidays.ts
├── src/
│   ├── app/
│   │   ├── (admin pages)/     # dashboard, orders, clients, manufacturers, analytics, ...
│   │   ├── manufacturer-portal/  # the factory-facing portal
│   │   └── api/               # all backend routes
│   ├── components/            # React components
│   ├── lib/                   # shared logic (auth, prisma, business rules)
│   └── types/                 # TypeScript declarations
├── tests/                     # vitest unit + integration
└── README.md
```

## Tests

```bash
npm test                # all tests
npm run test:unit       # unit only
npm run test:integration  # integration (needs Docker for db)
npm run typecheck       # type-check the whole project
```

## Contributing

This started as a real-world tool for a real business. If you're using it and want to add something useful — or fix something broken — PRs welcome. Please:

- Keep changes scoped (one feature/fix per PR)
- Include tests for new logic
- Run `npm run typecheck` before pushing
- Don't commit secrets

## License

MIT. See `LICENSE`.
