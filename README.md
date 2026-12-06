# Helpdesk Lab

An experimental service desk for clinical microbiology instruments: tickets, CRM, complaint and
reportability handling, field dispatch, and SLA/KPI reports. All data is synthetic.

- **CRM:** accounts (labs, with tier and CLIA number), contacts, and installed instruments (serial, UDI-DI, warranty, status).
- **Complaints & reportability:** complaint decision, patient impact, FDA MDR and EU IVDR decisions with deadline clocks from awareness, and recorded submissions. Every decision and its rationale is an event.
- **Regulatory reference popups (ⓘ)** next to fields, from an editable library (paraphrased summaries with links to the official texts; a reading aid, not regulatory advice).
- **Field service:** technicians with product-line skills, work orders from tickets, a status path, scheduling with double-booking checks, an on-site SLA, and a day-view dispatch board.
- **Reports:** SLA attainment by milestone, volume, response and resolution times, complaint and reporting KPIs, field service KPIs (on-site SLA, first-time fix, utilization), instruments and accounts.
- Tickets with types, priorities, states and an append-only history.
- SLA clocks set in Settings: what starts each clock, what stops it, the target, business or wall-clock time, pause states and warning levels.
- Business calendar with time zone, working hours and holidays (DST-safe).
- **Clocks are computed from the ticket's history on every read.** Change a policy and every ticket re-times at once. There are no stored clock rows and no background jobs.

## Stack

Turbo monorepo · `apps/web` Next.js 15 (App Router, server components and Server Actions) · `apps/api` Express 5 · `packages/shared` types, calendar and clock logic · Prisma 6 on Postgres 16 (Docker).

## Run it

Needs Node 22 and Docker Desktop.

```sh
npm install
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
npm run db:up             # Postgres on localhost:5433
npm run db:migrate -- --name init
npm run db:seed           # sample tickets (synthetic)
npm run dev               # web http://localhost:3100 · api http://localhost:4100
```

`npm run check` runs the type check and tests.

## Sign-in and the API token

Both are off locally unless you set them, and both are required when hosted.

- `APP_PASSWORD` + `SESSION_SECRET` turn on a sign-in page for the web app (one shared password; the cookie lasts 30 days). Changing either signs everyone out. In production sign-in is always on, so a missing password locks the site rather than opening it.
- `API_TOKEN` makes the API reject every call except `/health` that doesn't send `Authorization: Bearer <token>`. The web app sends it from the server, so the browser never sees it. In production the API refuses to start without it.

## Deploy to Railway

Railway no longer accepts config files for new services, so everything below is set in each service's **Settings** and **Variables** tabs. Leave each service's Root Directory empty so npm workspaces resolve.

Make secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

1. **Project:** railway.com → New Project → Deploy from GitHub repo → `helpdesk-lab`. Railway detects the monorepo and stages two services. Rename them `api` and `web` (click the name in the service panel's header).
2. **Database:** + Add → Database → PostgreSQL.
3. **api service**

   | Setting | Value |
   |---|---|
   | Build command | `npm run build:api` |
   | Pre-deploy command | `npm run db:deploy` |
   | Start command | `npm run start -w @helpdesk-lab/api` |
   | Healthcheck path | `/health` |
   | Variables | `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `PORT=4100`, `API_TOKEN=<secret>` |
   | Public networking | none: only the web app calls it, over Railway's private network |

4. **web service**

   | Setting | Value |
   |---|---|
   | Build command | `npm run build:web` |
   | Start command | `npm run start -w @helpdesk-lab/web` |
   | Healthcheck path | `/healthz` |
   | Variables | `API_URL=http://${{api.RAILWAY_PRIVATE_DOMAIN}}:${{api.PORT}}`, `API_TOKEN=${{api.API_TOKEN}}`, `PORT=3000`, `APP_PASSWORD=<your password>`, `SESSION_SECRET=<secret>` |
   | Public networking | Generate Domain. That's the URL you open. |

5. Deploy. Pushes to `main` redeploy both services.

The hosted database starts empty and uses the default SLA settings. `npm run db:seed` refuses to run against a non-local database (it deletes all tickets) unless you add `-- --force`.

## Layout

```
apps/api/src       index.ts (routes) · tickets.ts (the one place clocks are attached) · settings.ts
apps/web/src       app/ pages and actions.ts · components/clock.tsx · lib/api.ts (all API calls)
packages/shared    types.ts · calendar.ts · clocks.ts · defaults.ts · settings-schema.ts (+ tests)
prisma             schema.prisma · seed.ts
```

## Ideas to try

- Per-state pauses vs per-kind pauses; a clock that starts at awareness instead of creation.
- Escalation rules and timed automations (follow-up reminders, auto-close).
- Email intake, a customer portal, a proper settings form instead of raw JSON.
- An "SOP vs config" checker that compares a written procedure's time points with these settings.
