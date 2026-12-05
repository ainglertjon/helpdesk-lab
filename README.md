# Helpdesk Lab

A small help desk for experimenting with ticket workflows and SLA clocks.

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
